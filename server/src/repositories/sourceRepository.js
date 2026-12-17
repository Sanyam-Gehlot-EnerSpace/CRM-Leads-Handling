/**
 * FILE: server/src/repositories/sourceRepository.js
 * PURPOSE (plain English): Runs all PostgreSQL queries for lead sources (listing channels, creating new ones, toggling active state, and rotating secret keys).
 * TECHNICAL NOTES: Parameterized SQL queries only. Returns lead counts alongside each source for the Sources management UI.
 */

import { query } from '../db/pool.js';

/**
 * Finds an active or inactive source matching a SHA-256 API key hash.
 * What: Looks up a single source row by `api_key_hash`.
 * Why: Used on every webhook request to authenticate and attribute the lead.
 * Returns: Source row or null.
 */
export async function findSourceByApiKeyHash(apiKeyHash) {
  const res = await query(
    `SELECT id, key, name, type, api_key_prefix, field_mapping, default_assignee_id, sla_minutes, is_active, created_at
     FROM sources
     WHERE api_key_hash = $1
     LIMIT 1`,
    [apiKeyHash]
  );
  return res.rows[0] || null;
}

/**
 * Finds a source by its UUID.
 * What: Queries `sources` joined with default assignee name.
 * Why: Used when updating, rotating keys, or generating embed snippets.
 * Returns: Source row or null.
 */
export async function findSourceById(id) {
  const res = await query(
    `SELECT s.id, s.key, s.name, s.type, s.api_key_prefix, s.field_mapping,
            s.default_assignee_id, u.name AS default_assignee_name,
            s.sla_minutes, s.is_active, s.created_at
     FROM sources s
     LEFT JOIN users u ON u.id = s.default_assignee_id
     WHERE s.id = $1
     LIMIT 1`,
    [id]
  );
  return res.rows[0] || null;
}

/**
 * Finds a source by its unique slug `key`.
 * What: Queries `sources` by `key`.
 * Why: Used by CSV/JSON import fallback and uniqueness checks.
 * Returns: Source row or null.
 */
export async function findSourceByKey(key) {
  const res = await query(
    `SELECT id, key, name, type, api_key_prefix, field_mapping, default_assignee_id, sla_minutes, is_active, created_at
     FROM sources
     WHERE key = $1
     LIMIT 1`,
    [key]
  );
  return res.rows[0] || null;
}

/**
 * Lists all configured lead sources along with total captured lead counts.
 * What: Queries `sources` left-joined with aggregated lead counts and default assignee name.
 * Why: Powers the Sources management page and lead filter dropdowns.
 * Returns: Array of source objects.
 */
export async function listSources() {
  const res = await query(
    `SELECT s.id, s.key, s.name, s.type, s.api_key_prefix, s.field_mapping,
            s.default_assignee_id, u.name AS default_assignee_name,
            s.sla_minutes, s.is_active, s.created_at,
            COUNT(l.id)::int AS lead_count
     FROM sources s
     LEFT JOIN users u ON u.id = s.default_assignee_id
     LEFT JOIN leads l ON l.source_id = s.id AND l.is_archived = false
     GROUP BY s.id, u.name
     ORDER BY s.created_at ASC`
  );
  return res.rows;
}

/**
 * Inserts a new lead capture source into PostgreSQL.
 * What: Stores source metadata and its hashed API key.
 * Why: Enables teams to add new forms, landing pages, or ad webhooks dynamically.
 * Returns: Newly created source row.
 */
export async function createSource({
  key,
  name,
  type,
  apiKeyHash,
  apiKeyPrefix,
  fieldMapping,
  defaultAssigneeId,
  slaMinutes = 15,
  isActive,
}) {
  const res = await query(
    `INSERT INTO sources (key, name, type, api_key_hash, api_key_prefix, field_mapping, default_assignee_id, sla_minutes, is_active)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)
     RETURNING id, key, name, type, api_key_prefix, field_mapping, default_assignee_id, sla_minutes, is_active, created_at`,
    [
      key,
      name,
      type,
      apiKeyHash,
      apiKeyPrefix,
      JSON.stringify(fieldMapping || {}),
      defaultAssigneeId || null,
      slaMinutes,
      isActive,
    ]
  );
  return res.rows[0];
}

/**
 * Updates mutable fields on an existing source.
 * What: Dynamically updates provided fields (`name`, `field_mapping`, `default_assignee_id`, `is_active`).
 * Why: Allows admins/managers to pause channels, rename them, or change default routing.
 * Returns: Updated source row or null if not found.
 */
export async function updateSource(id, patch) {
  const sets = [];
  const params = [];
  let idx = 1;

  if (patch.name !== undefined) {
    sets.push(`name = $${idx++}`);
    params.push(patch.name);
  }
  if (patch.field_mapping !== undefined) {
    sets.push(`field_mapping = $${idx++}::jsonb`);
    params.push(JSON.stringify(patch.field_mapping));
  }
  if (patch.default_assignee_id !== undefined) {
    sets.push(`default_assignee_id = $${idx++}`);
    params.push(patch.default_assignee_id);
  }
  if (patch.sla_minutes !== undefined) {
    sets.push(`sla_minutes = $${idx++}`);
    params.push(patch.sla_minutes);
  }
  if (patch.is_active !== undefined) {
    sets.push(`is_active = $${idx++}`);
    params.push(patch.is_active);
  }

  if (sets.length === 0) {
    return findSourceById(id);
  }

  params.push(id);
  const res = await query(
    `UPDATE sources
     SET ${sets.join(', ')}
     WHERE id = $${idx}
     RETURNING id`,
    params
  );

  if (res.rowCount === 0) return null;
  return findSourceById(id);
}

/**
 * Replaces the stored API key hash and prefix for a source.
 * What: Updates `api_key_hash` and `api_key_prefix` in place.
 * Why: Immediately invalidates compromised keys during key rotation.
 * Returns: Updated source row or null.
 */
export async function rotateSourceApiKey(id, { apiKeyHash, apiKeyPrefix }) {
  const res = await query(
    `UPDATE sources
     SET api_key_hash = $1, api_key_prefix = $2
     WHERE id = $3
     RETURNING id`,
    [apiKeyHash, apiKeyPrefix, id]
  );
  if (res.rowCount === 0) return null;
  return findSourceById(id);
}
