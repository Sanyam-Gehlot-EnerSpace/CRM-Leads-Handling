/**
 * FILE: server/src/routes/notificationRoutes.js
 * PURPOSE (plain English): Maps `/api/notifications` endpoints with login protection and input validation.
 * TECHNICAL NOTES: Static routes (`/unread-count`, `/read-all`) are registered before `/:id`.
 */

import { Router } from 'express';
import { z } from 'zod';
import {
  deleteNotificationController,
  listNotificationsController,
  markAllReadController,
  markReadController,
  unreadCountController,
} from '../controllers/notificationController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';

const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  filter: z.enum(['all', 'unread']).optional().default('all'),
});

const notificationIdParamSchema = z.object({
  id: z.string().uuid('Invalid notification ID'),
});

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listNotificationsQuerySchema }), asyncHandler(listNotificationsController));
router.get('/unread-count', asyncHandler(unreadCountController));
router.post('/read-all', asyncHandler(markAllReadController));
router.patch(
  '/:id/read',
  validate({ params: notificationIdParamSchema }),
  asyncHandler(markReadController)
);
router.delete(
  '/:id',
  validate({ params: notificationIdParamSchema }),
  asyncHandler(deleteNotificationController)
);

export default router;
