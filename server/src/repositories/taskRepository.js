/**
 * FILE: server/src/repositories/taskRepository.js
 * PURPOSE (plain English): Runs all PostgreSQL queries for follow-up tasks — creating, listing by Today/Upcoming/Overdue, calendar range loading, updating, deleting, and finding tasks due soon for alerts.
 * TECHNICAL NOTES: Supports row-level `assignedTo` scoping for Sales Staff (`agent`) and joins lead and assignee display details.
 */

import { query } from '../db/pool.js';

/**
 * Inserts a new follow-up task row into PostgreSQL.
 * What: Writes `tasks` record and returns the hydrated row with lead and assignee names.
 * Why: Persists rep follow-up reminders linked to leads or general pipeline work.
 * Returns: Created task object.
 */
export async function createTask({
  lead_id = null,
  title,
  type = 'call',
  priority = 'medium',
  due_at,
  assigned_to = null,
  created_by = null,
}) {
  const inserted = await query(
    `INSERT INTO tasks (lead_id, title, type, priority, due_at, assigned_to, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [lead_id, title, type, priority, due_at, assigned_to, created_by]
  );
  return findTaskById(inserted.rows[0].id);
}

/**
 * Fetches one task by UUID with joined lead and assignee metadata.
 * What: Reads single row from `tasks` joined to `leads` and `users`.
 * Why: Used after creation/mutation and for ownership authorization checks.
 * Returns: Task row or null.
 */
export async function findTaskById(id) {
  const res = await query(
    `SELECT t.*,
            l.full_name AS lead_name,
            l.email AS lead_email,
            l.status AS lead_status,
            l.temperature AS lead_temperature,
            u.name AS assignee_name,
            c.name AS creator_name
     FROM tasks t
     LEFT JOIN leads l ON l.id = t.lead_id
     LEFT JOIN users u ON u.id = t.assigned_to
     LEFT JOIN users c ON c.id = t.created_by
     WHERE t.id = $1`,
    [id]
  );
  return res.rows[0] || null;
}

/**
 * Lists paginated tasks filtered by scope (`today`, `upcoming`, `overdue`, `completed`, `all`), lead, or owner.
 * What: Executes count summary across tabs, paginated data query, and total count.
 * Why: Powers the Tasks tab badges and filtered task tables in `TasksPage` and `LeadDrawer`.
 * Returns: `{ tasks, total, counts }`.
 */
export async function listTasks({
  assignedTo = null,
  leadId = null,
  scope = 'all',
  from = null,
  to = null,
  page = 1,
  limit = 25,
}) {
  const baseConds = [];
  const baseParams = [];

  if (assignedTo) {
    baseParams.push(assignedTo);
    baseConds.push(`t.assigned_to = $${baseParams.length}`);
  }
  if (leadId) {
    baseParams.push(leadId);
    baseConds.push(`t.lead_id = $${baseParams.length}`);
  }
  if (from) {
    baseParams.push(from);
    baseConds.push(`t.due_at >= $${baseParams.length}::date`);
  }
  if (to) {
    baseParams.push(to);
    baseConds.push(`t.due_at < ($${baseParams.length}::date + INTERVAL '1 day')`);
  }

  const baseWhere = baseConds.length ? `WHERE ${baseConds.join(' AND ')}` : '';
  const listConds = [...baseConds];

  if (scope === 'today') {
    listConds.push(`t.status = 'pending' AND t.due_at >= DATE_TRUNC('day', NOW()) AND t.due_at < DATE_TRUNC('day', NOW()) + INTERVAL '1 day'`);
  } else if (scope === 'overdue') {
    listConds.push(`t.status = 'pending' AND t.due_at < NOW()`);
  } else if (scope === 'upcoming') {
    listConds.push(`t.status = 'pending' AND t.due_at >= DATE_TRUNC('day', NOW()) + INTERVAL '1 day'`);
  } else if (scope === 'completed') {
    listConds.push(`t.status = 'completed'`);
  }

  const listWhere = listConds.length ? `WHERE ${listConds.join(' AND ')}` : '';
  const offset = (page - 1) * limit;
  const listParams = [...baseParams, limit, offset];

  const [countsRes, totalRes, rowsRes] = await Promise.all([
    query(
      `SELECT
         COUNT(*) FILTER (WHERE t.status = 'pending' AND t.due_at >= DATE_TRUNC('day', NOW()) AND t.due_at < DATE_TRUNC('day', NOW()) + INTERVAL '1 day')::int AS today,
         COUNT(*) FILTER (WHERE t.status = 'pending' AND t.due_at < NOW())::int AS overdue,
         COUNT(*) FILTER (WHERE t.status = 'pending' AND t.due_at >= DATE_TRUNC('day', NOW()) + INTERVAL '1 day')::int AS upcoming,
         COUNT(*) FILTER (WHERE t.status = 'completed')::int AS completed,
         COUNT(*)::int AS all
       FROM tasks t
       ${baseWhere}`,
      baseParams
    ),
    query(`SELECT COUNT(*)::int AS total FROM tasks t ${listWhere}`, baseParams),
    query(
      `SELECT t.*,
              l.full_name AS lead_name,
              l.email AS lead_email,
              l.status AS lead_status,
              l.temperature AS lead_temperature,
              u.name AS assignee_name
       FROM tasks t
       LEFT JOIN leads l ON l.id = t.lead_id
       LEFT JOIN users u ON u.id = t.assigned_to
       ${listWhere}
       ORDER BY
         CASE WHEN t.status = 'pending' THEN 0 ELSE 1 END ASC,
         t.due_at ASC
       LIMIT $${baseParams.length + 1} OFFSET $${baseParams.length + 2}`,
      listParams
    ),
  ]);

  return {
    tasks: rowsRes.rows,
    total: totalRes.rows[0]?.total || 0,
    counts: countsRes.rows[0],
  };
}

/**
 * Fetches tasks within a date range for Month/Week calendar rendering.
 * What: Queries up to 500 tasks between `from` and `to` (defaulting to ±45 days around today).
 * Why: Renders scheduled calls, meetings, and overdue items cleanly inside calendar cells.
 * Returns: Array of task objects.
 */
export async function listTasksForCalendar({ assignedTo = null, from = null, to = null }) {
  const conds = [`t.status != 'cancelled'`];
  const params = [];

  if (assignedTo) {
    params.push(assignedTo);
    conds.push(`t.assigned_to = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conds.push(`t.due_at >= $${params.length}::date`);
  } else {
    conds.push(`t.due_at >= NOW() - INTERVAL '45 days'`);
  }
  if (to) {
    params.push(to);
    conds.push(`t.due_at < ($${params.length}::date + INTERVAL '1 day')`);
  } else {
    conds.push(`t.due_at <= NOW() + INTERVAL '60 days'`);
  }

  const res = await query(
    `SELECT t.*,
            l.full_name AS lead_name,
            u.name AS assignee_name
     FROM tasks t
     LEFT JOIN leads l ON l.id = t.lead_id
     LEFT JOIN users u ON u.id = t.assigned_to
     WHERE ${conds.join(' AND ')}
     ORDER BY t.due_at ASC
     LIMIT 500`,
    params
  );
  return res.rows;
}

/**
 * Applies validated field updates to a task row.
 * What: Dynamically updates allowed columns and syncs `completed_at` based on `status`.
 * Why: Supports completing, reopening, rescheduling, and reassigning tasks cleanly.
 * Returns: Updated hydrated task or null.
 */
export async function updateTask(id, patch) {
  const fields = [];
  const params = [];

  const allowed = ['title', 'type', 'priority', 'status', 'due_at', 'assigned_to'];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      params.push(patch[key]);
      fields.push(`${key} = $${params.length}`);
    }
  }

  if (patch.status === 'completed') {
    fields.push(`completed_at = NOW()`);
  } else if (patch.status === 'pending') {
    fields.push(`completed_at = NULL`);
  }

  if (fields.length === 0) return findTaskById(id);

  params.push(id);
  const res = await query(
    `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING id`,
    params
  );
  if (!res.rows[0]) return null;
  return findTaskById(id);
}

/**
 * Permanently deletes a task row by UUID.
 * What: Removes row from `tasks`.
 * Why: Lets reps or managers clean up cancelled/mistaken tasks.
 * Returns: Deleted task id or null.
 */
export async function deleteTask(id) {
  const res = await query(`DELETE FROM tasks WHERE id = $1 RETURNING id`, [id]);
  return res.rows[0]?.id || null;
}

/**
 * Generates deduplicated reminder notifications for tasks due soon or overdue for a user.
 * What: Inserts `task_due` alerts into `notifications` for pending tasks due within 30 minutes when not alerted in the last 12 hours.
 * Why: Ensures reps see overdue/due-soon task reminders automatically alongside lead follow-up notifications.
 * Returns: Newly inserted notification rows.
 */
export async function generateDueTaskNotificationsForUser(userId) {
  if (!userId) return [];
  const res = await query(
    `INSERT INTO notifications (user_id, type, title, body, lead_id)
     SELECT $1,
            'task_due',
            CASE
              WHEN t.due_at < NOW() THEN 'Task overdue: ' || t.title
              ELSE 'Task due soon: ' || t.title
            END,
            COALESCE(l.full_name || ' · ', '') || INITCAP(t.type) || ' (' || t.priority || ' priority)',
            t.lead_id
     FROM tasks t
     LEFT JOIN leads l ON l.id = t.lead_id
     WHERE t.assigned_to = $1
       AND t.status = 'pending'
       AND t.due_at <= NOW() + INTERVAL '30 minutes'
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = $1
           AND n.type = 'task_due'
           AND n.title LIKE '%' || t.title
           AND n.created_at >= NOW() - INTERVAL '12 hours'
       )
     RETURNING id, user_id, type, title, body, lead_id, is_read, created_at`,
    [userId]
  );
  return res.rows;
}
