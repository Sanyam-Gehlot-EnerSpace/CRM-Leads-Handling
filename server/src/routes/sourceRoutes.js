/**
 * FILE: server/src/routes/sourceRoutes.js
 * PURPOSE (plain English): Maps `/api/sources` endpoints to authentication, role checks, validation, and controller actions.
 * TECHNICAL NOTES: All team members can read sources; only admin/manager roles can create, modify, or rotate API keys.
 */

import { Router } from 'express';
import {
  createSourceController,
  getSourceSnippetController,
  listSourcesController,
  rotateSourceKeyController,
  updateSourceController,
} from '../controllers/sourceController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import {
  createSourceSchema,
  sourceIdParamSchema,
  updateSourceSchema,
} from '../validators/sourceValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(listSourcesController));
router.post(
  '/',
  requireRole('admin', 'manager'),
  validate({ body: createSourceSchema }),
  asyncHandler(createSourceController)
);
router.patch(
  '/:id',
  requireRole('admin', 'manager'),
  validate({ params: sourceIdParamSchema, body: updateSourceSchema }),
  asyncHandler(updateSourceController)
);
router.post(
  '/:id/rotate-key',
  requireRole('admin', 'manager'),
  validate({ params: sourceIdParamSchema }),
  asyncHandler(rotateSourceKeyController)
);
router.get(
  '/:id/snippet',
  validate({ params: sourceIdParamSchema }),
  asyncHandler(getSourceSnippetController)
);

export default router;
