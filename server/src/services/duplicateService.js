/**
 * FILE: server/src/services/duplicateService.js
 * PURPOSE (plain English): Detects fuzzy duplicate leads using PostgreSQL trigram matching, merges chosen fields transactionally while archiving the duplicate, and supports safe reversible unmerge and dismissal.
 * TECHNICAL NOTES: Enforces transactional integrity via `withTransaction`, stores reversible snapshots in `leads.merge_snapshot`, excludes dismissed pairs in `duplicate_dismissals`, and recalculates lead scores post-merge.
 */

import { query, withTransaction } from '../db/pool.js';
import { findEnrichedLeadById, insertLeadActivity } from '../repositories/leadRepository.js';
import { AppError } from '../utils/errors.js';
import { recalculateLeadScore } from './scoringService.js';

const UNMERGE_WINDOW_DAYS = 14;

/**
 * Finds fuzzy or exact duplicate candidate pairs among active (non-archived) leads.
 * What: Uses `pg_trgm` name similarity (>= 0.62), matching emails, or normalized phone digits while filtering out dismissed pairs.
 * Why: Surfaces near-duplicate records for manual Admin/Manager side-by-side resolution.
 * Returns: `{ candidates, recentMerges }`.
 */
export async function listDuplicateCandidates(limit = 30) {
  const candidatesRes = await query(
    `SELECT a.id AS a_id,
            b.id AS b_id,
            similarity(LOWER(a.full_name), LOWER(b.full_name)) AS name_sim,
            CASE
              WHEN a.email IS NOT NULL AND LOWER(a.email) = LOWER(b.email) THEN 'Exact email match'
              WHEN a.phone_e164 IS NOT NULL AND a.phone_e164 = b.phone_e164 THEN 'Matching E.164 phone'
              WHEN NULLIF(REGEXP_REPLACE(COALESCE(a.phone_raw, ''), '[^0-9]', '', 'g'), '') IS NOT NULL
                   AND RIGHT(REGEXP_REPLACE(a.phone_raw, '[^0-9]', '', 'g'), 10) = RIGHT(REGEXP_REPLACE(COALESCE(b.phone_raw, ''), '[^0-9]', '', 'g'), 10)
                   AND LENGTH(REGEXP_REPLACE(a.phone_raw, '[^0-9]', '', 'g')) >= 7
                THEN 'Matching phone digits'
              ELSE 'Similar name (' || ROUND(similarity(LOWER(a.full_name), LOWER(b.full_name)) * 100)::int || '%)'
            END AS reason,
            json_build_object(
              'id', a.id,
              'full_name', a.full_name,
              'email', a.email,
              'phone_e164', a.phone_e164,
              'phone_raw', a.phone_raw,
              'status', a.status,
              'score', a.score,
              'temperature', a.temperature,
              'campaign', a.campaign,
              'source_name', sa.name,
              'assignee_name', ua.name,
              'assigned_to', a.assigned_to,
              'created_at', a.created_at
            ) AS lead_a,
            json_build_object(
              'id', b.id,
              'full_name', b.full_name,
              'email', b.email,
              'phone_e164', b.phone_e164,
              'phone_raw', b.phone_raw,
              'status', b.status,
              'score', b.score,
              'temperature', b.temperature,
              'campaign', b.campaign,
              'source_name', sb.name,
              'assignee_name', ub.name,
              'assigned_to', b.assigned_to,
              'created_at', b.created_at
            ) AS lead_b
     FROM leads a
     JOIN leads b ON a.id < b.id
     LEFT JOIN sources sa ON sa.id = a.source_id
     LEFT JOIN sources sb ON sb.id = b.source_id
     LEFT JOIN users ua ON ua.id = a.assigned_to
     LEFT JOIN users ub ON ub.id = b.assigned_to
     WHERE a.is_archived = false
       AND b.is_archived = false
       AND NOT EXISTS (
         SELECT 1 FROM duplicate_dismissals dd
         WHERE dd.lead_a_id = a.id AND dd.lead_b_id = b.id
       )
       AND (
         (a.email IS NOT NULL AND LOWER(a.email) = LOWER(b.email))
         OR (a.phone_e164 IS NOT NULL AND a.phone_e164 = b.phone_e164)
         OR similarity(LOWER(a.full_name), LOWER(b.full_name)) >= 0.62
       )
     ORDER BY
       (CASE WHEN a.email IS NOT NULL AND LOWER(a.email) = LOWER(b.email) THEN 2
             WHEN a.phone_e164 IS NOT NULL AND a.phone_e164 = b.phone_e164 THEN 1.5
             ELSE similarity(LOWER(a.full_name), LOWER(b.full_name)) END) DESC,
       a.created_at DESC
     LIMIT $1`,
    [limit]
  );

  const recentMergesRes = await query(
    `SELECT l.id AS archived_id,
            l.full_name AS archived_name,
            l.email AS archived_email,
            l.merged_into_id AS winner_id,
            w.full_name AS winner_name,
            l.merged_at
     FROM leads l
     JOIN leads w ON w.id = l.merged_into_id
     WHERE l.is_archived = true
       AND l.merged_into_id IS NOT NULL
       AND l.merged_at >= NOW() - ($1 || ' days')::interval
     ORDER BY l.merged_at DESC
     LIMIT 20`,
    [UNMERGE_WINDOW_DAYS]
  );

  return {
    candidates: candidatesRes.rows.map((r) => ({
      pairKey: `${r.a_id}:${r.b_id}`,
      similarity: Number(Number(r.name_sim || 0).toFixed(2)),
      reason: r.reason,
      leadA: r.lead_a,
      leadB: r.lead_b,
    })),
    recentMerges: recentMergesRes.rows,
  };
}

/**
 * Merges `loserId` into `winnerId` atomically inside a PostgreSQL transaction.
 * What: Applies selected field overrides onto winner, transfers notes/tasks/tags, archives loser with full `merge_snapshot`, and recalculates winner score.
 * Why: Consolidates duplicate records without losing historical context and allows safe reversal via `unmergeDuplicate`.
 * Returns: `{ winner, archivedLeadId }`.
 */
export async function mergeDuplicatePair({ winnerId, loserId, fields = {} }, actor) {
  if (winnerId === loserId) {
    throw new AppError('Winner and duplicate lead cannot be the same record', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  await withTransaction(async (client) => {
    const rowsRes = await client.query(
      `SELECT * FROM leads WHERE id = ANY($1::uuid[]) FOR UPDATE`,
      [[winnerId, loserId]]
    );

    const winner = rowsRes.rows.find((r) => r.id === winnerId);
    const loser = rowsRes.rows.find((r) => r.id === loserId);

    if (!winner || !loser) {
      throw new AppError('One or both leads do not exist', {
        statusCode: 404,
        code: 'LEAD_NOT_FOUND',
      });
    }
    if (winner.is_archived || loser.is_archived) {
      throw new AppError('Cannot merge an already archived lead', {
        statusCode: 409,
        code: 'CONFLICT',
      });
    }

    const transferredNotes = await client.query(
      `SELECT id FROM lead_notes WHERE lead_id = $1`,
      [loserId]
    );
    const transferredTasks = await client.query(
      `SELECT id FROM tasks WHERE lead_id = $1`,
      [loserId]
    );
    const loserTags = await client.query(
      `SELECT tag_id FROM lead_tags WHERE lead_id = $1`,
      [loserId]
    );

    const snapshot = {
      winnerBefore: {
        full_name: winner.full_name,
        email: winner.email,
        phone_raw: winner.phone_raw,
        phone_e164: winner.phone_e164,
        assigned_to: winner.assigned_to,
        status: winner.status,
        campaign: winner.campaign,
        merged_count: winner.merged_count,
      },
      movedNoteIds: transferredNotes.rows.map((r) => r.id),
      movedTaskIds: transferredTasks.rows.map((r) => r.id),
      loserTagIds: loserTags.rows.map((r) => r.tag_id),
    };

    const nextWinner = {
      full_name: fields.full_name || winner.full_name,
      email: fields.email !== undefined ? fields.email : winner.email,
      phone_raw: fields.phone_raw !== undefined ? fields.phone_raw : winner.phone_raw,
      phone_e164: fields.phone_e164 !== undefined ? fields.phone_e164 : winner.phone_e164,
      assigned_to: fields.assigned_to !== undefined ? fields.assigned_to : winner.assigned_to,
      status: fields.status || winner.status,
      campaign: fields.campaign !== undefined ? fields.campaign : winner.campaign,
    };

    await client.query(
      `UPDATE leads
       SET full_name = $1,
           email = $2,
           phone_raw = $3,
           phone_e164 = $4,
           assigned_to = $5,
           status = $6,
           campaign = $7,
           merged_count = merged_count + 1
       WHERE id = $8`,
      [
        nextWinner.full_name,
        nextWinner.email,
        nextWinner.phone_raw,
        nextWinner.phone_e164,
        nextWinner.assigned_to,
        nextWinner.status,
        nextWinner.campaign,
        winnerId,
      ]
    );

    await client.query(`UPDATE lead_notes SET lead_id = $1 WHERE lead_id = $2`, [winnerId, loserId]);
    await client.query(`UPDATE tasks SET lead_id = $1 WHERE lead_id = $2`, [winnerId, loserId]);

    if (snapshot.loserTagIds.length > 0) {
      await client.query(
        `INSERT INTO lead_tags (lead_id, tag_id)
         SELECT $1, UNNEST($2::uuid[])
         ON CONFLICT DO NOTHING`,
        [winnerId, snapshot.loserTagIds]
      );
    }

    await client.query(
      `UPDATE leads
       SET is_archived = true,
           merged_into_id = $1,
           merged_at = NOW(),
           merge_snapshot = $2::jsonb
       WHERE id = $3`,
      [winnerId, JSON.stringify(snapshot), loserId]
    );

    await insertLeadActivity(client, {
      leadId: winnerId,
      type: 'merged',
      meta: { manual: true, mergedLeadId: loserId, mergedLeadName: loser.full_name },
      actorId: actor.id,
    });
  });

  await recalculateLeadScore(winnerId);
  const updatedWinner = await findEnrichedLeadById(winnerId);
  return { winner: updatedWinner, archivedLeadId: loserId };
}

/**
 * Reverses a manual duplicate merge within the 14-day undo window.
 * What: Unarchives `archivedLeadId`, restores notes/tasks listed in `merge_snapshot`, restores winner fields/count, and recalculates scores.
 * Why: Prevents accidental permanent data loss when reviewing ambiguous duplicate candidates.
 * Returns: `{ restoredLead, winner }`.
 */
export async function unmergeDuplicatePair(archivedLeadId, actor) {
  let winnerId = null;

  await withTransaction(async (client) => {
    const res = await client.query(`SELECT * FROM leads WHERE id = $1 FOR UPDATE`, [archivedLeadId]);
    const archived = res.rows[0];

    if (!archived || !archived.is_archived || !archived.merged_into_id) {
      throw new AppError('Archived merged lead not found', {
        statusCode: 404,
        code: 'MERGE_NOT_FOUND',
      });
    }

    const ageDays = archived.merged_at
      ? (Date.now() - new Date(archived.merged_at).getTime()) / 86_400_000
      : 999;
    if (ageDays > UNMERGE_WINDOW_DAYS) {
      throw new AppError(`Undo window of ${UNMERGE_WINDOW_DAYS} days has expired`, {
        statusCode: 400,
        code: 'UNMERGE_WINDOW_EXPIRED',
      });
    }

    winnerId = archived.merged_into_id;
    const snap = archived.merge_snapshot || {};
    const movedNoteIds = snap.movedNoteIds || [];
    const movedTaskIds = snap.movedTaskIds || [];

    if (movedNoteIds.length > 0) {
      await client.query(`UPDATE lead_notes SET lead_id = $1 WHERE id = ANY($2::uuid[])`, [
        archivedLeadId,
        movedNoteIds,
      ]);
    }
    if (movedTaskIds.length > 0) {
      await client.query(`UPDATE tasks SET lead_id = $1 WHERE id = ANY($2::uuid[])`, [
        archivedLeadId,
        movedTaskIds,
      ]);
    }

    if (snap.winnerBefore) {
      await client.query(
        `UPDATE leads
         SET full_name = $1,
             email = $2,
             phone_raw = $3,
             phone_e164 = $4,
             assigned_to = $5,
             status = $6,
             campaign = $7,
             merged_count = GREATEST(0, COALESCE($8, merged_count - 1))
         WHERE id = $9`,
        [
          snap.winnerBefore.full_name,
          snap.winnerBefore.email,
          snap.winnerBefore.phone_raw,
          snap.winnerBefore.phone_e164,
          snap.winnerBefore.assigned_to,
          snap.winnerBefore.status,
          snap.winnerBefore.campaign,
          snap.winnerBefore.merged_count,
          winnerId,
        ]
      );
    }

    await client.query(
      `UPDATE leads
       SET is_archived = false,
           merged_into_id = NULL,
           merged_at = NULL,
           merge_snapshot = NULL
       WHERE id = $1`,
      [archivedLeadId]
    );

    await insertLeadActivity(client, {
      leadId: archivedLeadId,
      type: 'updated',
      meta: { unmergedFrom: winnerId },
      actorId: actor.id,
    });
  });

  await Promise.all([
    recalculateLeadScore(archivedLeadId),
    winnerId ? recalculateLeadScore(winnerId) : Promise.resolve(),
  ]);

  const [restoredLead, winner] = await Promise.all([
    findEnrichedLeadById(archivedLeadId),
    winnerId ? findEnrichedLeadById(winnerId) : Promise.resolve(null),
  ]);

  return { restoredLead, winner };
}

/**
 * Marks a pair of leads as "Not a Duplicate" so they do not reappear in Review Center.
 * What: Inserts canonical ordered `(lead_a_id, lead_b_id)` into `duplicate_dismissals`.
 * Why: Keeps the Duplicate Review queue actionable instead of noisy.
 * Returns: `{ dismissed: true }`.
 */
export async function dismissDuplicatePair({ leadAId, leadBId }, actor) {
  if (leadAId === leadBId) {
    throw new AppError('Lead IDs must differ', { statusCode: 400, code: 'VALIDATION_ERROR' });
  }
  const [a, b] = leadAId < leadBId ? [leadAId, leadBId] : [leadBId, leadAId];
  await query(
    `INSERT INTO duplicate_dismissals (lead_a_id, lead_b_id, dismissed_by)
     VALUES ($1, $2, $3)
     ON CONFLICT (lead_a_id, lead_b_id) DO NOTHING`,
    [a, b, actor.id]
  );
  return { dismissed: true, pairKey: `${a}:${b}` };
}
