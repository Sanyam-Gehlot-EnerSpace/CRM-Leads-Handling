/**
 * FILE: server/src/routes/leadRoutes.js
 * PURPOSE (plain English): Maps `/api/leads` endpoints (listing, CSV export, bulk updates, single-lead detail, editing, deleting, and notes) with login, RBAC permissions, and validation checks.
 * TECHNICAL NOTES: Static paths (`/export.csv`, `/bulk`) are mounted before `/:id`. Uses `requirePermission()` on every endpoint.
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  addLeadNoteController,
  bulkUpdateLeadsController,
  deleteLeadController,
  exportLeadsCsvController,
  getLeadDetailController,
  listLeadsController,
  updateLeadController,
} from '../controllers/leadController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import {
  bulkUpdateLeadsSchema,
  createNoteSchema,
  leadIdParamSchema,
  listLeadsQuerySchema,
  updateLeadSchema,
} from '../validators/leadValidator.js';
import { attachLeadTagController, detachLeadTagController } from './tagViewRoutes.js';
import { attachLeadTagSchema, tagDetachParamsSchema } from '../validators/tagViewValidator.js';
import { leadOutreachSchema, sendLeadOutreachController } from './templateRoutes.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermission([PERMISSIONS.LEADS_READ_ALL, PERMISSIONS.LEADS_READ_OWN]),
  validate({ query: listLeadsQuerySchema }),
  asyncHandler(listLeadsController)
);
router.get(
  '/export.csv',
  requirePermission(PERMISSIONS.LEADS_EXPORT),
  validate({ query: listLeadsQuerySchema }),
  asyncHandler(exportLeadsCsvController)
);
router.post(
  '/bulk',
  requirePermission(PERMISSIONS.LEADS_BULK),
  validate({ body: bulkUpdateLeadsSchema }),
  asyncHandler(bulkUpdateLeadsController)
);
router.get(
  '/:id',
  requirePermission([PERMISSIONS.LEADS_READ_ALL, PERMISSIONS.LEADS_READ_OWN]),
  validate({ params: leadIdParamSchema }),
  asyncHandler(getLeadDetailController)
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.LEADS_UPDATE),
  validate({ params: leadIdParamSchema, body: updateLeadSchema }),
  asyncHandler(updateLeadController)
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.LEADS_DELETE),
  validate({ params: leadIdParamSchema }),
  asyncHandler(deleteLeadController)
);
router.post(
  '/:id/notes',
  requirePermission(PERMISSIONS.LEADS_ADD_NOTE),
  validate({ params: leadIdParamSchema, body: createNoteSchema }),
  asyncHandler(addLeadNoteController)
);
router.post(
  '/:id/tags',
  requirePermission(PERMISSIONS.LEADS_UPDATE),
  validate({ params: leadIdParamSchema, body: attachLeadTagSchema }),
  asyncHandler(attachLeadTagController)
);
router.delete(
  '/:id/tags/:tagId',
  requirePermission(PERMISSIONS.LEADS_UPDATE),
  validate({ params: tagDetachParamsSchema }),
  asyncHandler(detachLeadTagController)
);
router.post(
  '/:id/outreach',
  requirePermission(PERMISSIONS.LEADS_UPDATE),
  validate({ params: leadIdParamSchema, body: leadOutreachSchema }),
  asyncHandler(sendLeadOutreachController)
);

export default router;
