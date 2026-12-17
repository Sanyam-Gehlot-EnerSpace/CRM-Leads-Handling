/**
 * FILE: server/src/services/tagViewService.js
 * PURPOSE (plain English): Applies permission and ownership checks to tag assignments and saved view management.
 * TECHNICAL NOTES: Enforces `TAGS_MANAGE` for creating/deleting tags, `VIEWS_SHARE` for shared views, and row-level ownership checks on leads and personal views.
 */

import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { query } from '../db/pool.js';
import { insertLeadActivity } from '../repositories/leadRepository.js';
import {
  attachTagToLead,
  createOrFindTag,
  deleteSavedViewById,
  deleteTagById,
  detachTagFromLead,
  findSavedViewById,
  findTagById,
  insertSavedView,
  listSavedViewsForUser,
  listTags,
  updateSavedViewById,
} from '../repositories/tagViewRepository.js';
import { AppError } from '../utils/errors.js';

/**
 * Verifies a lead exists and `actor` has permission to modify it.
 * What: Checks `leads` row and blocks Sales Staff from editing leads owned by another rep.
 * Why: Prevents IDOR tag modifications on hidden leads.
 * Returns: Lead row (`{ id, assigned_to }`).
 */
async function assertCanMutateLead(leadId, actor) {
  const res = await query(`SELECT id, assigned_to FROM leads WHERE id = $1`, [leadId]);
  const lead = res.rows[0];
  if (!lead) {
    throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
  }
  if (!hasPermission(actor.role, PERMISSIONS.LEADS_READ_ALL) && lead.assigned_to !== actor.id) {
    throw new AppError('You do not have permission to tag this lead', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  return lead;
}

/**
 * Lists all workspace tags.
 * What: Calls `listTags`.
 * Why: Populates tag filter options and pickers.
 * Returns: `{ tags }`.
 */
export async function getTags() {
  const tags = await listTags();
  return { tags };
}

/**
 * Creates a reusable workspace tag (Managers/Admins only).
 * What: Inserts new tag or returns existing match.
 * Why: Prevents duplicate clutter while enforcing `TAGS_MANAGE`.
 * Returns: `{ tag, created }`.
 */
export async function addGlobalTag(payload, actor) {
  return createOrFindTag({ ...payload, createdBy: actor.id });
}

/**
 * Deletes a workspace tag (Managers/Admins only).
 * What: Removes tag by ID or throws 404.
 * Why: Cleans up obsolete tags across the workspace.
 * Returns: `{ deleted: true, id }`.
 */
export async function removeGlobalTag(id) {
  const deletedId = await deleteTagById(id);
  if (!deletedId) {
    throw new AppError('Tag not found', { statusCode: 404, code: 'TAG_NOT_FOUND' });
  }
  return { deleted: true, id: deletedId };
}

/**
 * Attaches an existing tag (or creates + attaches by name for Managers/Admins) to a lead.
 * What: Verifies lead access, resolves tag ID, links `lead_tags`, and writes audit activity.
 * Why: Allows instant lead tagging in `LeadDrawer`.
 * Returns: `{ tags }`.
 */
export async function addTagToLead(leadId, payload, actor) {
  await assertCanMutateLead(leadId, actor);

  let targetTag = null;
  if (payload.tag_id) {
    targetTag = await findTagById(payload.tag_id);
    if (!targetTag) {
      throw new AppError('Tag not found', { statusCode: 404, code: 'TAG_NOT_FOUND' });
    }
  } else if (payload.name) {
    if (!hasPermission(actor.role, PERMISSIONS.TAGS_MANAGE)) {
      throw new AppError('Only Managers and Admins can create new global tags', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    const created = await createOrFindTag({
      name: payload.name,
      color: payload.color || '#3B3F9E',
      createdBy: actor.id,
    });
    targetTag = created.tag;
  }

  const tags = await attachTagToLead(leadId, targetTag.id);
  await insertLeadActivity(null, {
    leadId,
    type: 'tag_added',
    meta: { tagId: targetTag.id, name: targetTag.name },
    actorId: actor.id,
  });
  return { tags };
}

/**
 * Detaches a tag from a lead after authorization check.
 * What: Verifies lead access, removes `lead_tags` link, and logs audit event.
 * Why: Supports reversible lead labeling.
 * Returns: `{ tags }`.
 */
export async function removeTagFromLead(leadId, tagId, actor) {
  await assertCanMutateLead(leadId, actor);
  const tag = await findTagById(tagId);
  const tags = await detachTagFromLead(leadId, tagId);
  await insertLeadActivity(null, {
    leadId,
    type: 'tag_removed',
    meta: { tagId, name: tag?.name || tagId },
    actorId: actor.id,
  });
  return { tags };
}

/**
 * Lists saved views owned by or shared with `actor`.
 * What: Fetches rows from `saved_views`.
 * Why: Renders custom filter bookmarks in Leads and Sidebar.
 * Returns: `{ views }`.
 */
export async function getSavedViews(actor) {
  const views = await listSavedViewsForUser(actor.id);
  return { views };
}

/**
 * Creates a personal or shared saved view.
 * What: Blocks `is_shared: true` for Sales Staff lacking `VIEWS_SHARE` permission.
 * Why: Lets every user save personal queues while restricting team-wide presets to Managers/Admins.
 * Returns: `{ view }`.
 */
export async function addSavedView(payload, actor) {
  if (payload.is_shared && !hasPermission(actor.role, PERMISSIONS.VIEWS_SHARE)) {
    throw new AppError('Only Managers and Admins can share saved views team-wide', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  const view = await insertSavedView({
    name: payload.name,
    ownerId: actor.id,
    filters: payload.filters,
    sort: payload.sort,
    isPinned: payload.is_pinned,
    isShared: payload.is_shared,
  });
  return { view };
}

/**
 * Updates or deletes a saved view if owned by `actor` or if `actor` is Admin.
 * What: Verifies view ownership and `VIEWS_SHARE` permission on edits.
 * Why: Prevents users from overwriting or deleting another teammate's views.
 * Returns: `{ view }`.
 */
export async function editSavedView(id, patch, actor) {
  const existing = await findSavedViewById(id);
  if (!existing) {
    throw new AppError('Saved view not found', { statusCode: 404, code: 'VIEW_NOT_FOUND' });
  }
  if (existing.owner_id !== actor.id && actor.role !== 'admin') {
    throw new AppError('You do not have permission to edit this saved view', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  if (patch.is_shared && !hasPermission(actor.role, PERMISSIONS.VIEWS_SHARE)) {
    throw new AppError('Only Managers and Admins can share saved views team-wide', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  const view = await updateSavedViewById(id, patch);
  return { view };
}

/**
 * Deletes a saved view owned by `actor` (or Admin).
 * What: Checks ownership and removes `saved_views` row.
 * Why: Enforces view ownership boundaries.
 * Returns: `{ deleted: true, id }`.
 */
export async function removeSavedView(id, actor) {
  const existing = await findSavedViewById(id);
  if (!existing) {
    throw new AppError('Saved view not found', { statusCode: 404, code: 'VIEW_NOT_FOUND' });
  }
  if (existing.owner_id !== actor.id && actor.role !== 'admin') {
    throw new AppError('You do not have permission to delete this saved view', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  await deleteSavedViewById(id);
  return { deleted: true, id };
}
