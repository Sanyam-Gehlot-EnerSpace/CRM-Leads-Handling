/**
 * FILE: server/src/routes/userRoutes.js
 * PURPOSE (plain English): Defines the `/api/users` route for fetching the team roster safely.
 * TECHNICAL NOTES: Requires a valid JWT via `authenticate`.
 */

import { Router } from 'express';
import { listUsersController } from '../controllers/userController.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.get('/', authenticate, asyncHandler(listUsersController));

export default router;
