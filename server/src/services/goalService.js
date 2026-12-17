/**
 * FILE: server/src/services/goalService.js
 * PURPOSE (plain English): Tracks monthly lead/conversion goals per rep and workspace-wide, computes privacy-aware leaderboard rankings, and estimates channel ROI.
 * TECHNICAL NOTES: Hides teammates' PII from Sales Staff (`agent`), showing them only their personal rank (`#k of N`) and workspace aggregate goal progress.
 */

import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { query } from '../db/pool.js';

const AVG_DEAL_VALUE_USD = 2400; // Default benchmark value per converted lead when estimating pipeline ROI

/**
 * Normalizes or defaults `monthKey` to current UTC `YYYY-MM`.
 * What: Validates `YYYY-MM` pattern and falls back to current month.
 * Why: Prevents invalid date filters on `/api/goals`.
 * Returns: `YYYY-MM` string.
 */
export function resolveMonthKey(monthKey) {
  if (monthKey && /^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  return new Date().toISOString().slice(0, 7);
}

/**
 * Returns monthly goal targets, leaderboard progress, and source ROI analytics scoped by role.
 * What: Queries monthly lead counts/conversions per rep and per source inside `[monthStart, monthStart + 1 month)`.
 * Why: Motivates teams with live progress rings while preserving Sales Staff row-level privacy.
 * Returns: Role-scoped goals, leaderboard / personalRank, and sourceRoi arrays.
 */
export async function getGoalsAndLeaderboard({ month, actor }) {
  const monthKey = resolveMonthKey(month);
  const monthStart = `${monthKey}-01T00:00:00.000Z`;
  const canReadAll = hasPermission(actor.role, PERMISSIONS.ANALYTICS_READ_ALL);

  const [goalsRes, repsRes, sourceRoiRes] = await Promise.all([
    query(`SELECT * FROM goals WHERE month_key = $1`, [monthKey]),
    query(
      `SELECT u.id,
              u.name,
              u.avatar_url,
              u.role,
              COUNT(l.id)::int AS leads_count,
              COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted_count,
              COALESCE(ROUND(AVG(l.score))::int, 0) AS avg_score
       FROM users u
       LEFT JOIN leads l
         ON l.assigned_to = u.id
        AND l.is_archived = false
        AND l.created_at >= $1::timestamptz
        AND l.created_at < ($1::timestamptz + INTERVAL '1 month')
       WHERE u.is_active = true
       GROUP BY u.id
       ORDER BY converted_count DESC, leads_count DESC, u.name ASC`,
      [monthStart]
    ),
    query(
      `SELECT s.id,
              s.name,
              s.type,
              COUNT(l.id)::int AS total_leads,
              COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted_leads,
              COUNT(l.id) FILTER (WHERE l.status = 'qualified')::int AS qualified_leads
       FROM sources s
       LEFT JOIN leads l
         ON l.source_id = s.id
        AND l.is_archived = false
        AND l.created_at >= $1::timestamptz
        AND l.created_at < ($1::timestamptz + INTERVAL '1 month')
       GROUP BY s.id
       ORDER BY converted_leads DESC, total_leads DESC`,
      [monthStart]
    ),
  ]);

  const teamGoalRow = goalsRes.rows.find((g) => !g.user_id) || {
    leads_target: 60,
    conversions_target: 15,
  };
  const goalByUser = new Map(
    goalsRes.rows.filter((g) => g.user_id).map((g) => [g.user_id, g])
  );

  const ranked = repsRes.rows.map((rep, idx) => {
    const g = goalByUser.get(rep.id);
    const leadsTarget = g?.leads_target || 20;
    const conversionsTarget = g?.conversions_target || 5;
    const conversionRate =
      rep.leads_count > 0
        ? Number(((rep.converted_count / rep.leads_count) * 100).toFixed(1))
        : 0;
    return {
      rank: idx + 1,
      userId: rep.id,
      name: rep.name,
      avatar_url: rep.avatar_url,
      role: rep.role,
      leadsCount: rep.leads_count,
      convertedCount: rep.converted_count,
      conversionRate,
      avgScore: rep.avg_score,
      leadsTarget,
      conversionsTarget,
      estimatedRevenue: rep.converted_count * AVG_DEAL_VALUE_USD,
    };
  });

  const teamLeads = ranked.reduce((acc, r) => acc + r.leadsCount, 0);
  const teamConverted = ranked.reduce((acc, r) => acc + r.convertedCount, 0);
  const myEntry = ranked.find((r) => r.userId === actor.id) || null;

  const sourceRoi = canReadAll
    ? sourceRoiRes.rows.map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        totalLeads: s.total_leads,
        convertedLeads: s.converted_leads,
        qualifiedLeads: s.qualified_leads,
        conversionRate:
          s.total_leads > 0
            ? Number(((s.converted_leads / s.total_leads) * 100).toFixed(1))
            : 0,
        estimatedRevenue: s.converted_leads * AVG_DEAL_VALUE_USD,
      }))
    : [];

  return {
    monthKey,
    scope: canReadAll ? 'all' : 'own',
    teamGoal: {
      leadsTarget: teamGoalRow.leads_target,
      conversionsTarget: teamGoalRow.conversions_target,
      leadsActual: teamLeads,
      conversionsActual: teamConverted,
      estimatedRevenue: teamConverted * AVG_DEAL_VALUE_USD,
    },
    myProgress: myEntry
      ? {
          rank: myEntry.rank,
          totalReps: ranked.length,
          leadsCount: myEntry.leadsCount,
          convertedCount: myEntry.convertedCount,
          leadsTarget: myEntry.leadsTarget,
          conversionsTarget: myEntry.conversionsTarget,
          estimatedRevenue: myEntry.estimatedRevenue,
        }
      : null,
    leaderboard: canReadAll ? ranked : [],
    sourceRoi,
  };
}

/**
 * Creates or updates a monthly goal row for either a specific rep or the workspace team (`userId = null`).
 * What: Upserts `goals` keyed by `(COALESCE(user_id, zero-uuid), month_key)`.
 * Why: Lets Managers/Admins adjust monthly sales quotas effortlessly.
 * Returns: `{ goal }`.
 */
export async function upsertGoal({ userId = null, monthKey, leadsTarget, conversionsTarget }, actor) {
  const safeMonth = resolveMonthKey(monthKey);
  const res = await query(
    `INSERT INTO goals (user_id, month_key, leads_target, conversions_target, created_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid), month_key)
     DO UPDATE SET
       leads_target = EXCLUDED.leads_target,
       conversions_target = EXCLUDED.conversions_target
     RETURNING *`,
    [userId, safeMonth, leadsTarget, conversionsTarget, actor.id]
  );
  return { goal: res.rows[0] };
}
