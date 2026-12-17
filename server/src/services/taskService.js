/**
 * FILE: server/src/services/taskService.js
 * PURPOSE (plain English): Enforces ownership, RBAC permissions, lead access rules, and notification side effects around follow-up task management.
 * TECHNICAL NOTES: Sales Staff (`agent`) can only read/manage tasks assigned to themselves; Managers and Admins can view and assign across all reps.
 */

import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import {
  createTask,
  deleteTask,
  findTaskById,
  listTasks,
  listTasksForCalendar,
  updateTask,
} from '../repositories/taskRepository.js';
import { insertLeadActivity } from '../repositories/leadRepository.js';
import { createAndPushNotification } from './notificationService.js';
import { recalculateLeadScore } from './scoringService.js';

/**
 * Checks whether `actor` can read or modify a specific task row.
 * What: Allows Admins/Managers (`TASKS_READ_ALL`), or owners (`assigned_to`/`created_by === actor.id`).
 * Why: Prevents IDOR updates to another sales rep's follow-up tasks.
 * Returns: Void (throws 403 `AppError` on violation).
 */
function assertTaskAccess(task, actor) {
  if (hasPermission(actor.role, PERMISSIONS.TASKS_READ_ALL)) {
    return;
  }
  if (task.assigned_to !== actor.id && task.created_by !== actor.id) {
    throw new AppError('You do not have permission to access this task', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
}

/**
 * Creates a follow-up task with lead validation and assignee notification.
 * What: Verifies optional `lead_id` ownership, validates `assigned_to`, inserts task, logs activity, and pushes notification.
 * Why: Ties scheduled rep follow-ups directly to the lead timeline and bell notifications.
 * Returns: `{ task }`.
 */
export async function addTask(payload, actor) {
  const canAssignOthers = hasPermission(actor.role, PERMISSIONS.TASKS_ASSIGN);
  const targetAssignee = payload.assigned_to || actor.id;

  if (!canAssignOthers && targetAssignee !== actor.id) {
    throw new AppError('Sales Staff can only create tasks assigned to themselves', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (payload.lead_id) {
    const leadRes = await query('SELECT id, full_name, assigned_to FROM leads WHERE id = $1', [
      payload.lead_id,
    ]);
    const lead = leadRes.rows[0];
    if (!lead) {
      throw new AppError('Linked lead not found', {
        statusCode: 404,
        code: 'LEAD_NOT_FOUND',
      });
    }
    if (!hasPermission(actor.role, PERMISSIONS.LEADS_READ_ALL) && lead.assigned_to !== actor.id) {
      throw new AppError('You can only add tasks to leads assigned to you', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
  }

  const task = await createTask({
    ...payload,
    assigned_to: targetAssignee,
    created_by: actor.id,
  });

  if (task.lead_id) {
    await insertLeadActivity(null, {
      leadId: task.lead_id,
      actorId: actor.id,
      type: 'task_created',
      meta: { taskId: task.id, title: task.title, due_at: task.due_at },
    });
  }

  if (targetAssignee && targetAssignee !== actor.id) {
    await createAndPushNotification({
      userId: targetAssignee,
      type: 'task_assigned',
      title: `New task: ${task.title}`,
      body: `Assigned by ${actor.name}${task.lead_name ? ` for ${task.lead_name}` : ''}`,
      leadId: task.lead_id,
    });
  }

  return { task };
}

/**
 * Lists tasks for the Tasks page or Lead Drawer scoped by user role.
 * What: Forces `assignedTo = actor.id` for Sales Staff; honors optional filter for Managers/Admins.
 * Why: Enforces row-level task privacy across reps.
 * Returns: `{ tasks, pagination, counts }`.
 */
export async function getTasksList(filters, actor) {
  const canReadAll = hasPermission(actor.role, PERMISSIONS.TASKS_READ_ALL);
  const assignedTo = canReadAll ? filters.assigned_to || null : actor.id;

  const { tasks, total, counts } = await listTasks({
    assignedTo,
    leadId: filters.lead_id || null,
    scope: filters.scope || 'all',
    from: filters.from || null,
    to: filters.to || null,
    page: filters.page || 1,
    limit: filters.limit || 25,
  });

  return {
    tasks,
    counts,
    pagination: {
      page: filters.page || 1,
      limit: filters.limit || 25,
      total,
      totalPages: Math.max(1, Math.ceil(total / (filters.limit || 25))),
    },
  };
}

/**
 * Lists tasks for Month/Week calendar views scoped by role.
 * What: Returns scheduled tasks across the requested window.
 * Why: Feeds the interactive Calendar view without exposing other reps' tasks to Sales Staff.
 * Returns: `{ tasks }`.
 */
export async function getCalendarTasks(filters, actor) {
  const canReadAll = hasPermission(actor.role, PERMISSIONS.TASKS_READ_ALL);
  const tasks = await listTasksForCalendar({
    assignedTo: canReadAll ? null : actor.id,
    from: filters.from || null,
    to: filters.to || null,
  });
  return { tasks };
}

/**
 * Updates an existing task (complete, reschedule, reassign, edit details).
 * What: Validates ownership, checks past-due constraint when rescheduling pending task, logs completion activity, and recalculates lead score.
 * Why: Keeps task transitions auditable and synced with lead intelligence.
 * Returns: `{ task }`.
 */
export async function editTask(id, patch, actor) {
  const existing = await findTaskById(id);
  if (!existing) {
    throw new AppError('Task not found', { statusCode: 404, code: 'TASK_NOT_FOUND' });
  }
  assertTaskAccess(existing, actor);

  if (patch.assigned_to !== undefined && !hasPermission(actor.role, PERMISSIONS.TASKS_ASSIGN)) {
    throw new AppError('Only Managers and Admins can reassign tasks', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (patch.due_at && (patch.status || existing.status) === 'pending') {
    if (new Date(patch.due_at).getTime() < Date.now() - 120_000) {
      throw new AppError('Rescheduled task due date cannot be in the past', {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
      });
    }
  }

  const updated = await updateTask(id, patch);

  if (patch.status === 'completed' && existing.status !== 'completed' && updated.lead_id) {
    await insertLeadActivity(null, {
      leadId: updated.lead_id,
      actorId: actor.id,
      type: 'task_completed',
      meta: { taskId: updated.id, title: updated.title },
    });
    await recalculateLeadScore(updated.lead_id).catch(() => {});
  }

  return { task: updated };
}

/**
 * Deletes a task after ownership verification.
 * What: Confirms existence and access, then deletes row.
 * Why: Prevents unauthorized task deletion across reps.
 * Returns: `{ deleted: true, id }`.
 */
export async function removeTask(id, actor) {
  const existing = await findTaskById(id);
  if (!existing) {
    throw new AppError('Task not found', { statusCode: 404, code: 'TASK_NOT_FOUND' });
  }
  assertTaskAccess(existing, actor);
  await deleteTask(id);
  return { deleted: true, id };
}
