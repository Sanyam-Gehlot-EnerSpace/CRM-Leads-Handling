/**
 * FILE: server/src/repositories/dashboardRepository.js
 * PURPOSE (plain English): Runs the SQL summary queries behind the dashboard charts, KPI cards, source donut, recent leads carousel, and analytics funnel — scoped by owner when viewing as Sales Staff.
 * TECHNICAL NOTES: Accepts optional `assignedTo` UUID filter to enforce row-level data isolation for Sales Staff (`agent`).
 */

import { query } from '../db/pool.js';

/**
 * Queries raw KPI counts, month-over-month deltas, and 7-bucket sparkline series.
 * What: Fetches overall totals, last-24h count, 30-day vs prior-30-day comparisons, and 7-day / 7-week mini-series.
 * Why: Powers all 4 top KPI cards on the Dashboard scoped to all leads or one rep's leads.
 * Returns: `{ summary, dailySpark, weeklyBars }`.
 */
export async function fetchKpiAggregates(assignedTo = null) {
  const params = assignedTo ? [assignedTo] : [];
  const ownerWhere = assignedTo ? 'WHERE is_archived = false AND assigned_to = $1' : 'WHERE is_archived = false';
  const ownerJoinCond = assignedTo ? 'AND l.is_archived = false AND l.assigned_to = $1' : 'AND l.is_archived = false';

  const [summaryRes, dailySparkRes, weeklyBarsRes] = await Promise.all([
    query(
      `SELECT
         COUNT(*)::int AS total_leads,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS new_today,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '48 hours' AND created_at < NOW() - INTERVAL '24 hours')::int AS new_yesterday,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS current_30d,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days')::int AS prev_30d,
         COUNT(*) FILTER (WHERE status = 'converted')::int AS total_converted,
         COUNT(*) FILTER (WHERE status = 'lost')::int AS total_lost,
         COUNT(*) FILTER (WHERE status = 'qualified')::int AS total_qualified,
         COUNT(*) FILTER (WHERE status = 'converted' AND created_at >= NOW() - INTERVAL '30 days')::int AS converted_30d,
         COUNT(*) FILTER (WHERE status = 'converted' AND created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days')::int AS converted_prev_30d,
         COUNT(*) FILTER (WHERE status = 'lost' AND created_at >= NOW() - INTERVAL '30 days')::int AS lost_30d,
         COUNT(*) FILTER (WHERE status = 'lost' AND created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days')::int AS lost_prev_30d
       FROM leads
       ${ownerWhere}`,
      params
    ),
    query(
      `WITH days AS (
         SELECT generate_series(
           DATE_TRUNC('day', NOW() - INTERVAL '6 days'),
           DATE_TRUNC('day', NOW()),
           INTERVAL '1 day'
         ) AS day
       )
       SELECT TO_CHAR(d.day, 'Dy') AS label,
              COUNT(l.id)::int AS value
       FROM days d
       LEFT JOIN leads l ON DATE_TRUNC('day', l.created_at) = d.day ${ownerJoinCond}
       GROUP BY d.day
       ORDER BY d.day ASC`,
      params
    ),
    query(
      `WITH weeks AS (
         SELECT generate_series(
           DATE_TRUNC('week', NOW() - INTERVAL '6 weeks'),
           DATE_TRUNC('week', NOW()),
           INTERVAL '1 week'
         ) AS wk
       )
       SELECT TO_CHAR(w.wk, 'MM/DD') AS label,
              COUNT(l.id)::int AS total,
              COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted
       FROM weeks w
       LEFT JOIN leads l ON DATE_TRUNC('week', l.created_at) = w.wk ${ownerJoinCond}
       GROUP BY w.wk
       ORDER BY w.wk ASC`,
      params
    ),
  ]);

  return {
    summary: summaryRes.rows[0],
    dailySpark: dailySparkRes.rows,
    weeklyBars: weeklyBarsRes.rows,
  };
}

/**
 * Queries lead capture vs conversion volume across time buckets for `week`, `month`, or `year`.
 * What: Uses `generate_series` to guarantee continuous labels even if a bucket has zero leads.
 * Why: Drives the primary pill bar chart scoped to the user's visible leads.
 * Returns: Array of `{ label, captured, converted }`.
 */
export async function fetchTimelineSeries(range = 'year', assignedTo = null) {
  const params = assignedTo ? [assignedTo] : [];
  const ownerJoinCond = assignedTo ? 'AND l.is_archived = false AND l.assigned_to = $1' : 'AND l.is_archived = false';

  if (range === 'week') {
    const res = await query(
      `WITH buckets AS (
         SELECT generate_series(
           DATE_TRUNC('day', NOW() - INTERVAL '6 days'),
           DATE_TRUNC('day', NOW()),
           INTERVAL '1 day'
         ) AS dt
       )
       SELECT TO_CHAR(b.dt, 'Dy') AS label,
              COUNT(l.id)::int AS captured,
              COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted
       FROM buckets b
       LEFT JOIN leads l ON DATE_TRUNC('day', l.created_at) = b.dt ${ownerJoinCond}
       GROUP BY b.dt
       ORDER BY b.dt ASC`,
      params
    );
    return res.rows;
  }

  if (range === 'month') {
    const res = await query(
      `WITH buckets AS (
         SELECT gs AS idx,
                DATE_TRUNC('day', NOW()) - ((9 - gs) * INTERVAL '3 days') - INTERVAL '2 days' AS start_dt,
                DATE_TRUNC('day', NOW()) - ((9 - gs) * INTERVAL '3 days') + INTERVAL '1 day' AS end_dt
         FROM generate_series(0, 9) AS gs
       )
       SELECT TO_CHAR(b.end_dt - INTERVAL '1 day', 'Mon DD') AS label,
              COUNT(l.id)::int AS captured,
              COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted
       FROM buckets b
       LEFT JOIN leads l ON l.created_at >= b.start_dt AND l.created_at < b.end_dt ${ownerJoinCond}
       GROUP BY b.idx, b.end_dt
       ORDER BY b.idx ASC`,
      params
    );
    return res.rows;
  }

  const res = await query(
    `WITH months AS (
       SELECT generate_series(
         DATE_TRUNC('month', NOW() - INTERVAL '11 months'),
         DATE_TRUNC('month', NOW()),
         INTERVAL '1 month'
       ) AS m
     )
     SELECT TO_CHAR(m.m, 'Mon') AS label,
            COUNT(l.id)::int AS captured,
            COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted
     FROM months m
     LEFT JOIN leads l ON DATE_TRUNC('month', l.created_at) = m.m ${ownerJoinCond}
     GROUP BY m.m
     ORDER BY m.m ASC`,
    params
  );
  return res.rows;
}

/**
 * Fetches lead counts and 30d growth metrics grouped by lead source.
 * What: Joins `sources` and `leads` (optionally scoped to `assignedTo`) to calculate totals and growth per channel.
 * Why: Powers both the Lead Source Distribution donut chart and the InsightBanner calculation.
 * Returns: Array of source distribution rows.
 */
export async function fetchSourceDistribution(assignedTo = null) {
  const params = assignedTo ? [assignedTo] : [];
  const ownerJoinCond = assignedTo ? 'AND l.is_archived = false AND l.assigned_to = $1' : 'AND l.is_archived = false';

  const res = await query(
    `SELECT s.id,
            s.key,
            s.name,
            s.type,
            COUNT(l.id)::int AS count,
            COUNT(l.id) FILTER (WHERE l.created_at >= NOW() - INTERVAL '30 days')::int AS current_30d,
            COUNT(l.id) FILTER (WHERE l.created_at >= NOW() - INTERVAL '60 days' AND l.created_at < NOW() - INTERVAL '30 days')::int AS prev_30d
     FROM sources s
     LEFT JOIN leads l ON l.source_id = s.id ${ownerJoinCond}
     GROUP BY s.id
     ORDER BY count DESC, s.name ASC`,
    params
  );
  return res.rows;
}

/**
 * Fetches the newest leads for the Dashboard's Recent / Follow-up carousel.
 * What: Selects latest 12 leads (scoped to `assignedTo` if provided) with source and assignee names/avatars.
 * Why: Gives reps an immediate preview of their own recent inquiries without exposing other reps' leads.
 * Returns: Array of recent lead summaries.
 */
export async function fetchRecentLeads(limit = 12, assignedTo = null) {
  const params = assignedTo ? [assignedTo, limit] : [limit];
  const whereClause = assignedTo
    ? 'WHERE l.is_archived = false AND l.assigned_to = $1'
    : 'WHERE l.is_archived = false';
  const limitParam = assignedTo ? '$2' : '$1';

  const res = await query(
    `SELECT l.id,
            l.full_name,
            l.email,
            l.phone_e164,
            l.message,
            l.status,
            l.score,
            l.temperature,
            l.score_breakdown,
            l.sla_due_at,
            l.first_contacted_at,
            l.sla_breached,
            l.campaign,
            l.submitted_at,
            l.created_at,
            s.name AS source_name,
            s.type AS source_type,
            u.name AS assignee_name,
            u.avatar_url AS assignee_avatar
     FROM leads l
     LEFT JOIN sources s ON s.id = l.source_id
     LEFT JOIN users u ON u.id = l.assigned_to
     ${whereClause}
     ORDER BY l.created_at DESC
     LIMIT ${limitParam}`,
    params
  );
  return res.rows;
}

/**
 * Queries funnel counts and per-channel conversion + response speed analytics.
 * What: Aggregates pipeline stage counts and per-source performance (optionally scoped to `assignedTo`).
 * Why: Powers the Analytics page for Admins/Managers (team-wide) and Sales Staff (personal stats).
 * Returns: `{ funnel, channels }`.
 */
export async function fetchChannelAnalytics(assignedTo = null) {
  const params = assignedTo ? [assignedTo] : [];
  const ownerWhere = assignedTo ? 'WHERE is_archived = false AND assigned_to = $1' : 'WHERE is_archived = false';
  const ownerJoinCond = assignedTo ? 'AND l.is_archived = false AND l.assigned_to = $1' : 'AND l.is_archived = false';

  const [funnelRes, channelRes] = await Promise.all([
    query(
      `SELECT status, COUNT(*)::int AS count
       FROM leads
       ${ownerWhere}
       GROUP BY status`,
      params
    ),
    query(
      `SELECT s.id,
              s.key,
              s.name,
              s.type,
              COUNT(l.id)::int AS volume,
              COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted,
              COUNT(l.id) FILTER (WHERE l.status = 'qualified')::int AS qualified,
              COUNT(l.id) FILTER (WHERE l.status = 'lost')::int AS lost,
              COALESCE(
                ROUND(
                  AVG(
                    EXTRACT(EPOCH FROM (first_act.first_touch - l.created_at)) / 3600.0
                  )::numeric,
                  1
                ),
                0
              )::float AS avg_contact_hours
       FROM sources s
       LEFT JOIN leads l ON l.source_id = s.id ${ownerJoinCond}
       LEFT JOIN LATERAL (
         SELECT MIN(a.created_at) AS first_touch
         FROM lead_activities a
         WHERE a.lead_id = l.id AND a.type = 'status_changed'
       ) first_act ON true
       GROUP BY s.id
       ORDER BY volume DESC`,
      params
    ),
  ]);

  return {
    funnel: funnelRes.rows,
    channels: channelRes.rows,
  };
}
