/**
 * FILE: server/src/routes/sourceRoutes.js
 * PURPOSE (plain English): Maps `/api/sources` endpoints to authentication, fine-grained RBAC permissions, validation, and controller actions.
 * TECHNICAL NOTES: Admin & Manager can read/create/toggle sources; only Admin can rotate API keys (`SOURCES_ROTATE_KEY`); Sales Staff (`agent`) receives 403.
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createSourceController,
  getSourceSnippetController,
  listSourcesController,
  rotateSourceKeyController,
  updateSourceController,
} from '../controllers/sourceController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import {
  createSourceSchema,
  sourceIdParamSchema,
  updateSourceSchema,
} from '../validators/sourceValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.SOURCES_READ), asyncHandler(listSourcesController));
router.post(
  '/',
  requirePermission(PERMISSIONS.SOURCES_WRITE),
  validate({ body: createSourceSchema }),
  asyncHandler(createSourceController)
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.SOURCES_WRITE),
  validate({ params: sourceIdParamSchema, body: updateSourceSchema }),
  asyncHandler(updateSourceController)
);
router.post(
  '/:id/rotate-key',
  requirePermission(PERMISSIONS.SOURCES_ROTATE_KEY),
  validate({ params: sourceIdParamSchema }),
  asyncHandler(rotateSourceKeyController)
);
router.get(
  '/:id/snippet',
  requirePermission(PERMISSIONS.SOURCES_READ),
  validate({ params: sourceIdParamSchema }),
  asyncHandler(getSourceSnippetController)
);

export default router;
