/**
 * FILE: server/src/repositories/notificationRepository.js
 * PURPOSE (plain English): Runs all PostgreSQL queries for user notifications — creating alerts, listing unread/all pages, counting unread items, marking read, deleting, and generating due follow-up reminders.
 * TECHNICAL NOTES: Every read/update/delete query filters strictly by `user_id` so users can never access another user's notifications.
 */

import { query } from '../db/pool.js';

/**
 * Inserts a persistent in-app notification for a specific user.
 * What: Writes one row into `notifications` and returns it.
 * Why: Ensures alerts survive page refreshes and appear in the Bell popover & Notifications page.
 * Returns: Newly created notification row.
 */
export async function insertNotification({ userId, type, title, body = null, leadId = null }) {
  const res = await query(
    `INSERT INTO notifications (user_id, type, title, body, lead_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, type, title, body, lead_id, is_read, created_at`,
    [userId, type, title, body, leadId]
  );
  return res.rows[0];
}

/**
 * Lists paginated notifications owned by `userId`, optionally filtered to unread only.
 * What: Queries `notifications` left-joined with lead name/status for display context.
 * Why: Powers the Notifications page and Bell quick-view dropdown.
 * Returns: `{ notifications, total, unreadCount }`.
 */
export async function listNotificationsForUser(
  userId,
  { page = 1, limit = 20, filter = 'all' } = {}
) {
  const offset = (page - 1) * limit;
  const unreadOnly = filter === 'unread';
  const whereSql = unreadOnly
    ? 'WHERE n.user_id = $1 AND n.is_read = false'
    : 'WHERE n.user_id = $1';

  const [countRes, unreadRes, rowsRes] = await Promise.all([
    query(`SELECT COUNT(*)::int AS total FROM notifications n ${whereSql}`, [userId]),
    query(
      `SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND is_read = false`,
      [userId]
    ),
    query(
      `SELECT n.id, n.user_id, n.type, n.title, n.body, n.lead_id, n.is_read, n.created_at,
              l.full_name AS lead_name, l.status AS lead_status
       FROM notifications n
       LEFT JOIN leads l ON l.id = n.lead_id
       ${whereSql}
       ORDER BY n.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    ),
  ]);

  return {
    notifications: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
    unreadCount: unreadRes.rows[0]?.unread || 0,
  };
}

/**
 * Counts unread notifications for a single user.
 * What: Runs fast indexed count on `notifications(user_id, is_read)`.
 * Why: Drives the live badge counter on the sidebar/topbar Bell icon.
 * Returns: Integer unread count.
 */
export async function countUnreadNotifications(userId) {
  const res = await query(
    `SELECT COUNT(*)::int AS unread
     FROM notifications
     WHERE user_id = $1 AND is_read = false`,
    [userId]
  );
  return res.rows[0]?.unread || 0;
}

/**
 * Marks a single notification as read if it belongs to `userId`.
 * What: Updates `is_read = true` scoped by `id = $1 AND user_id = $2`.
 * Why: Enforces strict ownership so one user cannot mutate another user's alerts.
 * Returns: Updated notification row or null if not found/not owned.
 */
export async function markNotificationRead(id, userId) {
  const res = await query(
    `UPDATE notifications
     SET is_read = true
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, type, title, body, lead_id, is_read, created_at`,
    [id, userId]
  );
  return res.rows[0] || null;
}

/**
 * Marks all unread notifications belonging to `userId` as read.
 * What: Updates all matching rows for the current user.
 * Why: Powers the "Mark all read" button cleanly.
 * Returns: Number of rows updated.
 */
export async function markAllNotificationsRead(userId) {
  const res = await query(
    `UPDATE notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false`,
    [userId]
  );
  return res.rowCount;
}

/**
 * Deletes a single notification if owned by `userId`.
 * What: Removes row matching `id = $1 AND user_id = $2`.
 * Why: Lets users dismiss old alerts safely.
 * Returns: Deleted row `{ id }` or null.
 */
export async function deleteNotification(id, userId) {
  const res = await query(
    `DELETE FROM notifications
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [id, userId]
  );
  return res.rows[0] || null;
}

/**
 * Generates `follow_up_due` notifications for leads whose `follow_up_at` is now due.
 * What: Finds open leads assigned to `userId` with `follow_up_at <= NOW()` that lack a reminder in the past 24h.
 * Why: Ensures scheduled follow-up reminders fire reliably without requiring an external cron daemon.
 * Returns: Array of newly inserted follow-up notifications.
 */
export async function generateDueFollowUpNotificationsForUser(userId) {
  const dueRes = await query(
    `SELECT l.id, l.full_name, l.follow_up_at
     FROM leads l
     WHERE l.assigned_to = $1
       AND l.follow_up_at IS NOT NULL
       AND l.follow_up_at <= NOW()
       AND l.status NOT IN ('converted', 'lost')
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = $1
           AND n.lead_id = l.id
           AND n.type = 'follow_up_due'
           AND n.created_at >= NOW() - INTERVAL '24 hours'
       )
     LIMIT 10`,
    [userId]
  );

  const created = [];
  for (const row of dueRes.rows) {
    const notif = await insertNotification({
      userId,
      type: 'follow_up_due',
      title: `Follow-up due: ${row.full_name}`,
      body: 'Scheduled follow-up reminder is due now.',
      leadId: row.id,
    });
    created.push(notif);
  }
  return created;
}
