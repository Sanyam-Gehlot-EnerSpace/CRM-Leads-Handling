/**
 * FILE: server/src/routes/userRoutes.js
 * PURPOSE (plain English): Defines `/api/users` endpoints for reading the team roster and managing roles/status (Admin only).
 * TECHNICAL NOTES: Enforces `USERS_READ` on GET and `USERS_MANAGE` on PATCH.
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { listUsersController, updateUserController } from '../controllers/userController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { updateUserSchema, userIdParamSchema } from '../validators/authValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.USERS_READ), asyncHandler(listUsersController));
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  asyncHandler(updateUserController)
);

export default router;
