/**
 * FILE: server/src/services/scoringService.js
 * PURPOSE (plain English): Calculates a 0–100 quality score and Hot/Warm/Cold temperature for every lead based on channel quality, contact completeness, UTM tracking, response speed, engagement, and repeat inquiries.
 * TECHNICAL NOTES: Pure scoring calculator + database persistence helper. Normalizes configured weights from `workspace_settings.scoring_weights` so custom admin weights always scale to 100.
 */

import { query } from '../db/pool.js';

export const DEFAULT_SCORING_WEIGHTS = Object.freeze({
  source: 25,
  completeness: 20,
  campaign: 10,
  speed: 20,
  engagement: 15,
  repeat: 10,
});

const SOURCE_QUALITY_RATIOS = {
  meta: 1.0,
  google: 1.0,
  form: 0.95,
  landing: 0.9,
  whatsapp: 0.85,
  chatbot: 0.8,
  qr: 0.75,
  csv: 0.6,
  json: 0.6,
};

/**
 * Computes temperature tier from a numeric 0–100 score.
 * What: Maps `>= 70` to `'hot'`, `>= 40` to `'warm'`, and `< 40` to `'cold'`.
 * Why: Gives reps instant visual triage alongside the numeric score.
 * Returns: `'hot' | 'warm' | 'cold'`.
 */
export function scoreToTemperature(score) {
  if (score >= 70) return 'hot';
  if (score >= 40) return 'warm';
  return 'cold';
}

/**
 * Calculates a lead's 0–100 score and itemized factor breakdown.
 * What: Evaluates 6 weighted dimensions and scales them proportionally to 100.
 * Why: Explains "why this score" transparently in the UI tooltip and drawer.
 * Returns: `{ score, temperature, breakdown }`.
 */
export function computeLeadScore({
  lead,
  sourceType = 'form',
  slaMinutes = 15,
  notesCount = 0,
  weights = DEFAULT_SCORING_WEIGHTS,
}) {
  const mergedWeights = { ...DEFAULT_SCORING_WEIGHTS, ...(weights || {}) };
  const weightSum =
    Object.values(mergedWeights).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0) || 100;

  const scale = (rawWeight, ratio) => {
    const normalizedMax = (Math.max(0, Number(rawWeight) || 0) / weightSum) * 100;
    const points = normalizedMax * Math.max(0, Math.min(1, ratio));
    return { points, maxPoints: normalizedMax };
  };

  // 1. Source quality
  const srcRatio = SOURCE_QUALITY_RATIOS[sourceType] ?? 0.75;
  const srcScore = scale(mergedWeights.source, srcRatio);

  // 2. Contact completeness (email + phone)
  const hasEmail = Boolean(lead.email_normalized || lead.email);
  const hasPhone = Boolean(lead.phone_e164 || lead.phone_raw);
  const compRatio = (hasEmail ? 0.5 : 0) + (hasPhone ? 0.5 : 0);
  const compScore = scale(mergedWeights.completeness, compRatio);

  // 3. Campaign / UTM attribution
  const hasCampaign = Boolean(lead.campaign || lead.utm_campaign);
  const hasUtm = Boolean(lead.utm_source || lead.utm_medium);
  const campRatio = (hasCampaign ? 0.6 : 0) + (hasUtm ? 0.4 : 0);
  const campScore = scale(mergedWeights.campaign, campRatio);

  // 4. Response speed & SLA
  let speedRatio = 0.5;
  let speedReason = 'Awaiting first contact';
  if (lead.first_contacted_at && lead.created_at) {
    const diffMin =
      (new Date(lead.first_contacted_at).getTime() - new Date(lead.created_at).getTime()) / 60_000;
    if (diffMin <= slaMinutes) {
      speedRatio = 1.0;
      speedReason = `Contacted within ${slaMinutes}m SLA`;
    } else if (diffMin <= 60) {
      speedRatio = 0.75;
      speedReason = 'Contacted within 1 hour';
    } else if (diffMin <= 1440) {
      speedRatio = 0.45;
      speedReason = 'Contacted within 24 hours';
    } else {
      speedRatio = 0.2;
      speedReason = 'Contacted after 24 hours';
    }
  } else if (lead.sla_breached) {
    speedRatio = 0.0;
    speedReason = 'SLA response target breached';
  }
  const speedScore = scale(mergedWeights.speed, speedRatio);

  // 5. Engagement (inquiry length, stage progress, notes)
  const msgLen = (lead.message || '').trim().length;
  let engRatio = msgLen >= 25 ? 0.35 : msgLen > 0 ? 0.15 : 0;
  if (lead.status === 'contacted') engRatio += 0.25;
  if (lead.status === 'qualified') engRatio += 0.5;
  if (lead.status === 'converted') engRatio += 0.65;
  if (notesCount > 0) engRatio += 0.25;
  if (lead.status === 'lost') engRatio = Math.min(engRatio, 0.2);
  const engScore = scale(mergedWeights.engagement, Math.min(1, engRatio));

  // 6. Repeat inquiries (merged_count)
  const merges = Number(lead.merged_count) || 0;
  const repeatRatio = merges >= 2 ? 1.0 : merges === 1 ? 0.65 : 0;
  const repeatScore = scale(mergedWeights.repeat, repeatRatio);

  const factors = [
    {
      key: 'source',
      label: 'Source Quality',
      points: Number(srcScore.points.toFixed(1)),
      maxPoints: Number(srcScore.maxPoints.toFixed(1)),
      reason: `Channel type: ${sourceType || 'form'}`,
    },
    {
      key: 'completeness',
      label: 'Profile Completeness',
      points: Number(compScore.points.toFixed(1)),
      maxPoints: Number(compScore.maxPoints.toFixed(1)),
      reason:
        hasEmail && hasPhone
          ? 'Both email and phone captured'
          : hasEmail
            ? 'Email captured (phone missing)'
            : 'Phone captured (email missing)',
    },
    {
      key: 'campaign',
      label: 'Campaign Attribution',
      points: Number(campScore.points.toFixed(1)),
      maxPoints: Number(campScore.maxPoints.toFixed(1)),
      reason: hasCampaign || hasUtm ? 'Campaign / UTM tags recorded' : 'No campaign metadata',
    },
    {
      key: 'speed',
      label: 'Response Speed',
      points: Number(speedScore.points.toFixed(1)),
      maxPoints: Number(speedScore.maxPoints.toFixed(1)),
      reason: speedReason,
    },
    {
      key: 'engagement',
      label: 'Engagement & Stage',
      points: Number(engScore.points.toFixed(1)),
      maxPoints: Number(engScore.maxPoints.toFixed(1)),
      reason: `${lead.status || 'new'} stage, ${notesCount} note(s)`,
    },
    {
      key: 'repeat',
      label: 'Repeat Inquiries',
      points: Number(repeatScore.points.toFixed(1)),
      maxPoints: Number(repeatScore.maxPoints.toFixed(1)),
      reason: merges > 0 ? `${merges} repeat submission(s) merged` : 'First-time inquiry',
    },
  ];

  const total = Math.max(
    0,
    Math.min(100, Math.round(factors.reduce((sum, f) => sum + f.points, 0)))
  );
  const temperature = scoreToTemperature(total);

  return {
    score: total,
    temperature,
    breakdown: {
      total,
      temperature,
      factors,
    },
  };
}

/**
 * Recalculates and persists `score`, `score_breakdown`, and `temperature` for a lead inside DB.
 * What: Reads lead + source SLA/type + notes count + workspace weights, computes score, and updates `leads`.
 * Why: Keeps scores accurate after capture, duplicate merge, note addition, or status change.
 * Returns: `{ score, temperature, breakdown }`.
 */
export async function recalculateLeadScore(leadId, client = null) {
  const exec = client ? client.query.bind(client) : query;

  const [leadRes, notesRes, settingsRes] = await Promise.all([
    exec(
      `SELECT l.*, s.type AS source_type, COALESCE(s.sla_minutes, 15) AS sla_minutes
       FROM leads l
       LEFT JOIN sources s ON s.id = l.source_id
       WHERE l.id = $1
       LIMIT 1`,
      [leadId]
    ),
    exec(`SELECT COUNT(*)::int AS cnt FROM lead_notes WHERE lead_id = $1`, [leadId]),
    exec(`SELECT scoring_weights FROM workspace_settings WHERE id = 1`, []),
  ]);

  const lead = leadRes.rows[0];
  if (!lead) return null;

  const notesCount = notesRes.rows[0]?.cnt || 0;
  const weights = settingsRes.rows[0]?.scoring_weights || DEFAULT_SCORING_WEIGHTS;

  const computed = computeLeadScore({
    lead,
    sourceType: lead.source_type || 'form',
    slaMinutes: Number(lead.sla_minutes) || 15,
    notesCount,
    weights,
  });

  await exec(
    `UPDATE leads
     SET score = $1,
         temperature = $2,
         score_breakdown = $3::jsonb
     WHERE id = $4`,
    [computed.score, computed.temperature, JSON.stringify(computed.breakdown), leadId]
  );

  return computed;
}

/**
 * Recalculates scores across all non-archived leads (used when an Admin edits scoring weights).
 * What: Iterates through active leads and refreshes stored scores using updated `scoring_weights`.
 * Why: Immediately reflects weight adjustments across the dashboard, table, and Kanban.
 * Returns: Count of updated leads.
 */
export async function recalculateAllLeadScores() {
  const res = await query(`SELECT id FROM leads WHERE is_archived = false`);
  for (const row of res.rows) {
    await recalculateLeadScore(row.id);
  }
  return res.rowCount;
}
