/**
 * FILE: server/src/services/slaService.js
 * PURPOSE (plain English): Detects leads whose first-response SLA deadline has expired, alerts the assigned rep and managers, and computes response-time SLA compliance metrics.
 * TECHNICAL NOTES: Marks `leads.sla_breached = true` once per breach and pushes deduplicated `sla_breach` notifications via `createAndPushNotification`.
 */

import { query } from '../db/pool.js';
import { insertNotification } from '../repositories/notificationRepository.js';
import { sendUserSseEvent } from '../realtime/sseHub.js';

/**
 * Scans uncontacted leads past `sla_due_at`, flags breaches, and notifies assignee + managers.
 * What: Atomically sets `sla_breached = true` on newly overdue leads and pushes in-app + SSE alerts.
 * Why: Ensures uncontacted hot/new leads trigger immediate accountability alerts without manual polling cron setup.
 * Returns: Array of newly breached lead summaries.
 */
export async function detectAndNotifySlaBreaches({ triggerNotification = true } = {}) {
  const res = await query(
    `UPDATE leads
     SET sla_breached = true
     WHERE is_archived = false
       AND first_contacted_at IS NULL
       AND sla_due_at IS NOT NULL
       AND sla_due_at < NOW()
       AND sla_breached = false
     RETURNING id, full_name, assigned_to, sla_due_at`
  );

  const breached = res.rows;
  if (!triggerNotification || breached.length === 0) {
    return breached;
  }

  const managersRes = await query(
    `SELECT id FROM users WHERE role IN ('admin', 'manager') AND is_active = true`
  );
  const managerIds = managersRes.rows.map((r) => r.id);

  for (const lead of breached) {
    const recipients = new Set(managerIds);
    if (lead.assigned_to) recipients.add(lead.assigned_to);

    for (const userId of recipients) {
      const notification = await insertNotification({
        userId,
        type: 'sla_breach',
        title: `SLA breached: ${lead.full_name}`,
        body: 'Lead has exceeded its first-response SLA window without initial contact.',
        leadId: lead.id,
      });
      sendUserSseEvent(userId, 'notification.created', { notification });
    }
  }

  return breached;
}

/**
 * Computes workspace or rep-scoped SLA response metrics (avg response minutes, compliance %, breached/at-risk counts).
 * What: Aggregates `first_contacted_at - created_at` and breach statuses from non-archived leads.
 * Why: Supplies Dashboard KPIs and Analytics with real speed-to-lead metrics.
 * Returns: `{ avgFirstResponseMinutes, complianceRate, breachedCount, metCount, activeAtRiskCount }`.
 */
export async function getSlaMetrics(assignedTo = null) {
  const params = assignedTo ? [assignedTo] : [];
  const ownerClause = assignedTo ? 'AND assigned_to = $1' : '';

  const res = await query(
    `SELECT
       COALESCE(
         ROUND(AVG(EXTRACT(EPOCH FROM (first_contacted_at - created_at)) / 60.0)
           FILTER (WHERE first_contacted_at IS NOT NULL AND first_contacted_at >= created_at), 1),
         0
       )::float AS avg_first_response_minutes,
       COUNT(*) FILTER (WHERE sla_breached = true)::int AS breached_count,
       COUNT(*) FILTER (
         WHERE first_contacted_at IS NOT NULL
           AND sla_due_at IS NOT NULL
           AND first_contacted_at <= sla_due_at
       )::int AS met_count,
       COUNT(*) FILTER (
         WHERE first_contacted_at IS NULL
           AND sla_due_at IS NOT NULL
           AND sla_due_at > NOW()
           AND sla_due_at <= NOW() + INTERVAL '10 minutes'
       )::int AS active_at_risk_count
     FROM leads
     WHERE is_archived = false ${ownerClause}`,
    params
  );

  const row = res.rows[0] || {};
  const totalMeasured = (row.met_count || 0) + (row.breached_count || 0);
  const complianceRate =
    totalMeasured > 0 ? Number(((row.met_count / totalMeasured) * 100).toFixed(1)) : 100;

  return {
    avgFirstResponseMinutes: Number(row.avg_first_response_minutes || 0),
    complianceRate,
    breachedCount: row.breached_count || 0,
    metCount: row.met_count || 0,
    activeAtRiskCount: row.active_at_risk_count || 0,
  };
}
