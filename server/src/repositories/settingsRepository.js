/**
 * FILE: server/src/repositories/settingsRepository.js
 * PURPOSE (plain English): Reads and updates global workspace rules like the duplicate-detection window (in days), default phone country, and auto-assignment rotation counter.
 * TECHNICAL NOTES: Operates on the singleton row `id = 1` in `workspace_settings`. Supports locking (`FOR UPDATE`) inside transactions.
 */

import { query } from '../db/pool.js';

/**
 * Fetches workspace settings, optionally locking the row inside an active transaction.
 * What: Reads `workspace_name`, `dedup_window_days`, `default_country`, and `round_robin_index`.
 * Why: Locking prevents race conditions when two leads arrive simultaneously for round-robin assignment.
 * Returns: Workspace settings row.
 */
export async function getWorkspaceSettings(client = null, { forUpdate = false } = {}) {
  const exec = client ? client.query.bind(client) : query;
  const lockClause = forUpdate && client ? 'FOR UPDATE' : '';
  const res = await exec(
    `SELECT id, workspace_name, dedup_window_days, default_country, round_robin_index, scoring_weights, updated_at
     FROM workspace_settings
     WHERE id = 1
     ${lockClause}`,
    []
  );
  return res.rows[0];
}

/**
 * Advances the round-robin counter inside an active transaction.
 * What: Saves the next `round_robin_index` after assigning a lead.
 * Why: Ensures consecutive leads rotate evenly across all active agents.
 * Returns: Updated integer index.
 */
export async function updateRoundRobinIndex(client, nextIndex) {
  await client.query(
    `UPDATE workspace_settings
     SET round_robin_index = $1
     WHERE id = 1`,
    [nextIndex]
  );
  return nextIndex;
}

/**
 * Updates editable workspace settings (`workspace_name`, `dedup_window_days`, `default_country`).
 * What: Applies partial updates to `workspace_settings` row `id = 1`.
 * Why: Powers the Settings page in Phase 8.
 * Returns: Updated settings row.
 */
export async function updateWorkspaceSettings(patch) {
  const sets = [];
  const params = [];
  let idx = 1;

  if (patch.workspace_name !== undefined) {
    sets.push(`workspace_name = $${idx++}`);
    params.push(patch.workspace_name);
  }
  if (patch.dedup_window_days !== undefined) {
    sets.push(`dedup_window_days = $${idx++}`);
    params.push(patch.dedup_window_days);
  }
  if (patch.default_country !== undefined) {
    sets.push(`default_country = $${idx++}`);
    params.push(patch.default_country.toUpperCase());
  }
  if (patch.scoring_weights !== undefined) {
    sets.push(`scoring_weights = $${idx++}::jsonb`);
    params.push(JSON.stringify(patch.scoring_weights));
  }

  if (sets.length === 0) {
    return getWorkspaceSettings();
  }

  const res = await query(
    `UPDATE workspace_settings
     SET ${sets.join(', ')}
     WHERE id = 1
     RETURNING id, workspace_name, dedup_window_days, default_country, round_robin_index, scoring_weights, updated_at`,
    params
  );
  return res.rows[0];
}
