/**
 * FILE: server/src/routes/tagViewRoutes.js
 * PURPOSE (plain English): Maps `/api/tags`, `/api/views`, and lead tag-attachment handlers with authentication, RBAC, and Zod validation.
 * TECHNICAL NOTES: Exports `tagsRouter`, `viewsRouter`, plus `attachLeadTagController` and `detachLeadTagController` for `leadRoutes`.
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addGlobalTag,
  addSavedView,
  addTagToLead,
  editSavedView,
  getSavedViews,
  getTags,
  removeGlobalTag,
  removeSavedView,
  removeTagFromLead,
} from '../services/tagViewService.js';
import { asyncHandler } from '../utils/errors.js';
import { uuidParamSchema } from '../validators/leadValidator.js';
import { createTagSchema, createViewSchema, updateViewSchema } from '../validators/tagViewValidator.js';

export const tagsRouter = Router();
tagsRouter.use(authenticate);

tagsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await getTags());
  })
);

tagsRouter.post(
  '/',
  requirePermission(PERMISSIONS.TAGS_MANAGE),
  validate({ body: createTagSchema }),
  asyncHandler(async (req, res) => {
    const result = await addGlobalTag(req.body, req.user);
    res.status(result.created ? 201 : 200).json(result);
  })
);

tagsRouter.delete(
  '/:id',
  requirePermission(PERMISSIONS.TAGS_MANAGE),
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await removeGlobalTag(req.params.id));
  })
);

export const viewsRouter = Router();
viewsRouter.use(authenticate);

viewsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await getSavedViews(req.user));
  })
);

viewsRouter.post(
  '/',
  validate({ body: createViewSchema }),
  asyncHandler(async (req, res) => {
    const result = await addSavedView(req.body, req.user);
    res.status(201).json(result);
  })
);

viewsRouter.patch(
  '/:id',
  validate({ params: uuidParamSchema, body: updateViewSchema }),
  asyncHandler(async (req, res) => {
    res.json(await editSavedView(req.params.id, req.body, req.user));
  })
);

viewsRouter.delete(
  '/:id',
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await removeSavedView(req.params.id, req.user));
  })
);

/**
 * Handles `POST /api/leads/:id/tags`.
 * What: Attaches a tag to a lead and returns updated lead tags.
 * Why: Invoked from `LeadDrawer` tag picker.
 * Returns: HTTP 200 `{ tags }`.
 */
export async function attachLeadTagController(req, res) {
  res.json(await addTagToLead(req.params.id, req.body, req.user));
}

/**
 * Handles `DELETE /api/leads/:id/tags/:tagId`.
 * What: Detaches a tag from a lead.
 * Why: Invoked when clicking `×` on a tag chip in `LeadDrawer`.
 * Returns: HTTP 200 `{ tags }`.
 */
export async function detachLeadTagController(req, res) {
  res.json(await removeTagFromLead(req.params.id, req.params.tagId, req.user));
}
