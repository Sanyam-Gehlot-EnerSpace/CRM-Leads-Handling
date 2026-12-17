/**
 * FILE: server/src/services/notificationService.js
 * PURPOSE (plain English): Creates persistent user alerts and pushes live bell updates whenever leads are assigned, reassigned, merged, updated, imported, or due for follow-up.
 * TECHNICAL NOTES: Subscribes to `leadEventBus`, persists rows via `notificationRepository`, and emits `notification.created` SSE frames via `sendUserSseEvent`.
 */

import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { leadEventBus } from './leadProcessingService.js';
import { sendUserSseEvent } from '../realtime/sseHub.js';
import {
  countUnreadNotifications,
  deleteNotification,
  generateDueFollowUpNotificationsForUser,
  insertNotification,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from '../repositories/notificationRepository.js';
import { generateDueTaskNotificationsForUser } from '../repositories/taskRepository.js';
import { detectAndNotifySlaBreaches } from './slaService.js';

/**
 * Persists a notification and pushes a live SSE update to the target user.
 * What: Inserts row in PostgreSQL and emits `notification.created` to `targetUserId`'s SSE stream.
 * Why: Centralizes notification creation and real-time bell sync.
 * Returns: Inserted notification row or null.
 */
export async function createAndPushNotification({ userId, type, title, body = null, leadId = null }) {
  if (!userId) return null;
  const notification = await insertNotification({ userId, type, title, body, leadId });
  sendUserSseEvent(userId, 'notification.created', { notification });
  return notification;
}

/**
 * Fetches paginated notifications for the current user (checking due follow-ups first).
 * What: Triggers lazy follow-up due check, queries list + unread count, and computes pagination.
 * Why: Keeps user notifications up to date automatically whenever opened.
 * Returns: `{ notifications, unreadCount, pagination }`.
 */
export async function getUserNotifications(userId, { page = 1, limit = 20, filter = 'all' } = {}) {
  await Promise.all([
    generateDueFollowUpNotificationsForUser(userId),
    generateDueTaskNotificationsForUser(userId),
    detectAndNotifySlaBreaches().catch(() => {}),
  ]);
  const { notifications, total, unreadCount } = await listNotificationsForUser(userId, {
    page,
    limit,
    filter,
  });

  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Returns unread notification count for `userId` (including newly due follow-ups).
 * What: Checks due follow-ups and counts unread rows.
 * Why: Drives the Bell badge count in `AppShell` and `TopBar`.
 * Returns: `{ unreadCount }`.
 */
export async function getUserUnreadCount(userId) {
  await Promise.all([
    generateDueFollowUpNotificationsForUser(userId),
    generateDueTaskNotificationsForUser(userId),
    detectAndNotifySlaBreaches().catch(() => {}),
  ]);
  const unreadCount = await countUnreadNotifications(userId);
  return { unreadCount };
}

/**
 * Marks one notification read if owned by `userId`.
 * What: Updates DB row and throws 404 if not found or owned by another user.
 * Why: Prevents IDOR disclosure of other users' notification IDs.
 * Returns: `{ notification }`.
 */
export async function readOneNotification(id, userId) {
  const notification = await markNotificationRead(id, userId);
  if (!notification) {
    throw new AppError('Notification not found', {
      statusCode: 404,
      code: 'NOTIFICATION_NOT_FOUND',
    });
  }
  return { notification };
}

/**
 * Marks all unread notifications read for `userId`.
 * What: Delegates to `markAllNotificationsRead`.
 * Why: Supports one-click "Mark all read".
 * Returns: `{ updatedCount }`.
 */
export async function readAllNotifications(userId) {
  const updatedCount = await markAllNotificationsRead(userId);
  return { updatedCount };
}

/**
 * Deletes one notification if owned by `userId`.
 * What: Deletes DB row and throws 404 if not found or owned by someone else.
 * Why: Prevents IDOR deletion.
 * Returns: `{ deletedId }`.
 */
export async function removeUserNotification(id, userId) {
  const deleted = await deleteNotification(id, userId);
  if (!deleted) {
    throw new AppError('Notification not found', {
      statusCode: 404,
      code: 'NOTIFICATION_NOT_FOUND',
    });
  }
  return { deletedId: deleted.id };
}

// Event subscribers wiring CRM domain events into user notifications
leadEventBus.on('lead.created', ({ lead }) => {
  if (!lead) return;
  logger.info(
    { event: 'notification.lead_created', leadId: lead.id, assignedTo: lead.assigned_to },
    'New lead notification dispatched'
  );
  if (lead.assigned_to) {
    createAndPushNotification({
      userId: lead.assigned_to,
      type: 'lead_assigned',
      title: `New lead assigned: ${lead.full_name}`,
      body: `Captured via ${lead.source_name || lead.source_key || 'Webhook'}.`,
      leadId: lead.id,
    }).catch((err) => logger.warn({ err }, 'Failed to persist lead_assigned notification'));
  }
});

leadEventBus.on('lead.merged', ({ lead }) => {
  if (!lead?.assigned_to) return;
  createAndPushNotification({
    userId: lead.assigned_to,
    type: 'lead_merged',
    title: `Duplicate lead merged: ${lead.full_name}`,
    body: `Merged new submission into existing lead (total merges: ${lead.merged_count}).`,
    leadId: lead.id,
  }).catch((err) => logger.warn({ err }, 'Failed to persist lead_merged notification'));
});

leadEventBus.on('lead.updated', ({ lead, previousAssignee, actorId, statusChanged, reassigned }) => {
  if (!lead) return;

  if (reassigned && lead.assigned_to && lead.assigned_to !== previousAssignee) {
    createAndPushNotification({
      userId: lead.assigned_to,
      type: 'lead_reassigned',
      title: `Lead reassigned to you: ${lead.full_name}`,
      body: `Stage: ${lead.status}.`,
      leadId: lead.id,
    }).catch((err) => logger.warn({ err }, 'Failed to persist lead_reassigned notification'));
  }

  if (statusChanged && lead.assigned_to && lead.assigned_to !== actorId) {
    createAndPushNotification({
      userId: lead.assigned_to,
      type: 'status_changed',
      title: `Stage updated on ${lead.full_name}`,
      body: `Pipeline stage is now "${lead.status}".`,
      leadId: lead.id,
    }).catch((err) => logger.warn({ err }, 'Failed to persist status_changed notification'));
  }
});

leadEventBus.on('import.completed', ({ job, actorId }) => {
  if (!actorId || !job) return;
  const hasErrors = Number(job.failed) > 0;
  createAndPushNotification({
    userId: actorId,
    type: hasErrors ? 'import_failed' : 'import_completed',
    title: hasErrors
      ? `Import finished with ${job.failed} failed row(s)`
      : `Bulk ${job.type.toUpperCase()} import completed`,
    body: `${job.created} created, ${job.merged} merged, ${job.failed} failed out of ${job.total} rows.`,
    leadId: null,
  }).catch((err) => logger.warn({ err }, 'Failed to persist import notification'));
});
