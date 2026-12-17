/**
 * FILE: server/src/routes/leadRoutes.js
 * PURPOSE (plain English): Maps `/api/leads` endpoints (listing, CSV export, bulk updates, single-lead detail, editing, and notes) with login and validation checks.
 * TECHNICAL NOTES: Static paths (`/export.csv`, `/bulk`) are mounted before `/:id` so Express never mistakes them for UUIDs.
 */

import { Router } from 'express';
import {
  addLeadNoteController,
  bulkUpdateLeadsController,
  exportLeadsCsvController,
  getLeadDetailController,
  listLeadsController,
  updateLeadController,
} from '../controllers/leadController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import {
  bulkUpdateLeadsSchema,
  createNoteSchema,
  leadIdParamSchema,
  listLeadsQuerySchema,
  updateLeadSchema,
} from '../validators/leadValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listLeadsQuerySchema }), asyncHandler(listLeadsController));
router.get('/export.csv', validate({ query: listLeadsQuerySchema }), asyncHandler(exportLeadsCsvController));
router.post('/bulk', validate({ body: bulkUpdateLeadsSchema }), asyncHandler(bulkUpdateLeadsController));
router.get('/:id', validate({ params: leadIdParamSchema }), asyncHandler(getLeadDetailController));
router.patch(
  '/:id',
  validate({ params: leadIdParamSchema, body: updateLeadSchema }),
  asyncHandler(updateLeadController)
);
router.post(
  '/:id/notes',
  validate({ params: leadIdParamSchema, body: createNoteSchema }),
  asyncHandler(addLeadNoteController)
);

export default router;
