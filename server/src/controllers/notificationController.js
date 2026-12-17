/**
 * FILE: server/src/controllers/notificationController.js
 * PURPOSE (plain English): Receives HTTP requests for listing notifications, checking unread badge counts, marking alerts read, and deleting notifications.
 * TECHNICAL NOTES: Thin controller delegating to `notificationService` with `req.user.id`.
 */

import {
  getUserNotifications,
  getUserUnreadCount,
  readAllNotifications,
  readOneNotification,
  removeUserNotification,
} from '../services/notificationService.js';

/**
 * Handles GET /api/notifications.
 * What: Returns paginated notifications and current unread count for `req.user`.
 * Why: Drives the Notifications page and Bell dropdown.
 * Returns: HTTP 200 `{ notifications, unreadCount, pagination }`.
 */
export async function listNotificationsController(req, res) {
  const result = await getUserNotifications(req.user.id, req.query);
  res.json(result);
}

/**
 * Handles GET /api/notifications/unread-count.
 * What: Returns `{ unreadCount }` for `req.user`.
 * Why: Lightweight badge refresh on login and SSE events.
 * Returns: HTTP 200 `{ unreadCount }`.
 */
export async function unreadCountController(req, res) {
  const result = await getUserUnreadCount(req.user.id);
  res.json(result);
}

/**
 * Handles PATCH /api/notifications/:id/read.
 * What: Marks one notification read if owned by `req.user`.
 * Why: Updates unread state when clicking a notification item.
 * Returns: HTTP 200 `{ notification }`.
 */
export async function markReadController(req, res) {
  const result = await readOneNotification(req.params.id, req.user.id);
  res.json(result);
}

/**
 * Handles POST /api/notifications/read-all.
 * What: Marks all unread notifications read for `req.user`.
 * Why: Powers "Mark all read" button.
 * Returns: HTTP 200 `{ updatedCount }`.
 */
export async function markAllReadController(req, res) {
  const result = await readAllNotifications(req.user.id);
  res.json(result);
}

/**
 * Handles DELETE /api/notifications/:id.
 * What: Deletes one notification owned by `req.user`.
 * Why: Lets users clear dismissed alerts.
 * Returns: HTTP 200 `{ deletedId }`.
 */
export async function deleteNotificationController(req, res) {
  const result = await removeUserNotification(req.params.id, req.user.id);
  res.json(result);
}
