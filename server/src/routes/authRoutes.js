/**
 * FILE: server/src/routes/authRoutes.js
 * PURPOSE (plain English): Maps the login and current-user web addresses (`/api/auth/...`) to their security checks and handlers.
 * TECHNICAL NOTES: Applies stricter authRateLimiter to login and authenticate middleware to `/me`.
 */

import { Router } from 'express';
import { login, me, updateOnboarding } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { loginSchema } from '../validators/authValidator.js';

const router = Router();

router.post('/login', authRateLimiter, validate({ body: loginSchema }), asyncHandler(login));
router.get('/me', authenticate, asyncHandler(me));
router.post('/onboarding', authenticate, asyncHandler(updateOnboarding));

export default router;
