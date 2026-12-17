/**
 * FILE: server/src/repositories/tagViewRepository.js
 * PURPOSE (plain English): Executes PostgreSQL queries for reusable tags, lead-tag links, and personal/shared saved lead views.
 * TECHNICAL NOTES: Returns lead counts per tag and filters saved views cleanly by ownership (`owner_id`) or team sharing (`is_shared`).
 */

import { query } from '../db/pool.js';

/**
 * Lists all tags ordered alphabetically alongside active lead counts.
 * What: Queries `tags` left-joined to `lead_tags` and non-archived `leads`.
 * Why: Drives tag filter dropdowns and tag pickers in `LeadDrawer`.
 * Returns: Array of tag rows.
 */
export async function listTags() {
  const res = await query(
    `SELECT t.id, t.name, t.color, t.created_at,
            COUNT(l.id)::int AS lead_count
     FROM tags t
     LEFT JOIN lead_tags lt ON lt.tag_id = t.id
     LEFT JOIN leads l ON l.id = lt.lead_id AND l.is_archived = false
     GROUP BY t.id
     ORDER BY LOWER(t.name) ASC`
  );
  return res.rows;
}

/**
 * Inserts a new tag or returns an existing tag matching case-insensitive `name`.
 * What: Checks case-insensitive name match before inserting.
 * Why: Avoids duplicate "VIP" vs "vip" tags across imports and drawer actions.
 * Returns: `{ tag, created }`.
 */
export async function createOrFindTag({ name, color = '#3B3F9E', createdBy = null }) {
  const existing = await query(
    `SELECT id, name, color, created_at FROM tags WHERE LOWER(name) = LOWER($1) LIMIT 1`,
    [name.trim()]
  );
  if (existing.rows[0]) {
    return { tag: existing.rows[0], created: false };
  }

  const inserted = await query(
    `INSERT INTO tags (name, color, created_by)
     VALUES ($1, $2, $3)
     RETURNING id, name, color, created_at`,
    [name.trim(), color, createdBy]
  );
  return { tag: inserted.rows[0], created: true };
}

/**
 * Finds one tag by UUID.
 * What: Reads `tags` row.
 * Why: Validates tag existence before linking or deleting.
 * Returns: Tag row or null.
 */
export async function findTagById(id) {
  const res = await query(`SELECT * FROM tags WHERE id = $1`, [id]);
  return res.rows[0] || null;
}

/**
 * Deletes a global tag and cascades `lead_tags` links.
 * What: Deletes row from `tags`.
 * Why: Allows Admins/Managers to prune unused labels.
 * Returns: Deleted UUID or null.
 */
export async function deleteTagById(id) {
  const res = await query(`DELETE FROM tags WHERE id = $1 RETURNING id`, [id]);
  return res.rows[0]?.id || null;
}

/**
 * Links a tag to a lead (idempotent via ON CONFLICT DO NOTHING).
 * What: Inserts into `lead_tags` and returns all current tags on that lead.
 * Why: Allows reps to label leads safely without unique-key crashes.
 * Returns: Array of tags assigned to `leadId`.
 */
export async function attachTagToLead(leadId, tagId) {
  await query(
    `INSERT INTO lead_tags (lead_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [leadId, tagId]
  );
  return listTagsForLead(leadId);
}

/**
 * Unlinks a tag from a lead.
 * What: Deletes row from `lead_tags` and returns remaining tags on that lead.
 * Why: Lets reps remove outdated tags cleanly.
 * Returns: Array of tags still assigned to `leadId`.
 */
export async function detachTagFromLead(leadId, tagId) {
  await query(`DELETE FROM lead_tags WHERE lead_id = $1 AND tag_id = $2`, [leadId, tagId]);
  return listTagsForLead(leadId);
}

/**
 * Lists tags currently attached to one lead.
 * What: Joins `lead_tags` and `tags`.
 * Why: Refreshes `LeadDrawer` tag chips immediately after mutation.
 * Returns: Array of `{ id, name, color }`.
 */
export async function listTagsForLead(leadId) {
  const res = await query(
    `SELECT t.id, t.name, t.color
     FROM lead_tags lt
     JOIN tags t ON t.id = lt.tag_id
     WHERE lt.lead_id = $1
     ORDER BY LOWER(t.name) ASC`,
    [leadId]
  );
  return res.rows;
}

/**
 * Lists saved views visible to `userId` (owned or team-shared).
 * What: Queries `saved_views` joined with creator name.
 * Why: Powers saved-view pills in `LeadsPage` and pinned shortcuts in `FloatingSidebar`.
 * Returns: Array of saved views.
 */
export async function listSavedViewsForUser(userId) {
  const res = await query(
    `SELECT v.*, u.name AS owner_name
     FROM saved_views v
     LEFT JOIN users u ON u.id = v.owner_id
     WHERE v.owner_id = $1 OR v.is_shared = true
     ORDER BY v.is_pinned DESC, v.created_at ASC`,
    [userId]
  );
  return res.rows;
}

/**
 * Finds one saved view by UUID.
 * What: Reads `saved_views`.
 * Why: Supports ownership checks before updating/deleting.
 * Returns: Saved view row or null.
 */
export async function findSavedViewById(id) {
  const res = await query(`SELECT * FROM saved_views WHERE id = $1`, [id]);
  return res.rows[0] || null;
}

/**
 * Inserts a new saved view row.
 * What: Persists filter JSON, sort key, pin state, and shared flag.
 * Why: Lets reps/managers bookmark recurring queue slices.
 * Returns: Created saved view row.
 */
export async function insertSavedView({ name, ownerId, filters = {}, sort = 'newest', isPinned = false, isShared = false }) {
  const res = await query(
    `INSERT INTO saved_views (name, owner_id, filters, sort, is_pinned, is_shared)
     VALUES ($1, $2, $3::jsonb, $4, $5, $6)
     RETURNING *`,
    [name, ownerId, JSON.stringify(filters), sort, isPinned, isShared]
  );
  return res.rows[0];
}

/**
 * Updates fields on a saved view.
 * What: Dynamically updates name, filters, sort, pin state, or share flag.
 * Why: Supports toggling sidebar pin and sharing presets.
 * Returns: Updated saved view row or null.
 */
export async function updateSavedViewById(id, patch) {
  const fields = [];
  const params = [];

  if (patch.name !== undefined) {
    params.push(patch.name);
    fields.push(`name = $${params.length}`);
  }
  if (patch.filters !== undefined) {
    params.push(JSON.stringify(patch.filters));
    fields.push(`filters = $${params.length}::jsonb`);
  }
  if (patch.sort !== undefined) {
    params.push(patch.sort);
    fields.push(`sort = $${params.length}`);
  }
  if (patch.is_pinned !== undefined) {
    params.push(patch.is_pinned);
    fields.push(`is_pinned = $${params.length}`);
  }
  if (patch.is_shared !== undefined) {
    params.push(patch.is_shared);
    fields.push(`is_shared = $${params.length}`);
  }

  if (fields.length === 0) return findSavedViewById(id);

  params.push(id);
  const res = await query(
    `UPDATE saved_views SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  );
  return res.rows[0] || null;
}

/**
 * Deletes a saved view by UUID.
 * What: Removes row from `saved_views`.
 * Why: Lets creators/Admins prune unneeded views.
 * Returns: Deleted UUID or null.
 */
export async function deleteSavedViewById(id) {
  const res = await query(`DELETE FROM saved_views WHERE id = $1 RETURNING id`, [id]);
  return res.rows[0]?.id || null;
}
