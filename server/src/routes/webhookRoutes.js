/**
 * FILE: server/src/routes/webhookRoutes.js
 * PURPOSE (plain English): Maps `/api/webhooks/logs`, `/api/webhooks/health`, and `/api/webhooks/logs/:id/retry` endpoints for monitoring capture health and retrying failed payloads.
 * TECHNICAL NOTES: Guarded by `PERMISSIONS.WEBHOOKS_READ` and `PERMISSIONS.WEBHOOKS_RETRY`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getSourceWebhookHealth,
  listWebhookLogs,
  retryWebhookLogById,
} from '../repositories/webhookLogRepository.js';
import { asyncHandler } from '../utils/errors.js';
import { uuidParamSchema } from '../validators/leadValidator.js';

const router = Router();
router.use(authenticate);

const logsQuerySchema = z.object({
  sourceId: z.string().uuid().optional().or(z.literal('')).default(''),
  status: z.enum(['success', 'failed']).optional().or(z.literal('')).default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

router.get(
  '/health',
  requirePermission(PERMISSIONS.WEBHOOKS_READ),
  asyncHandler(async (_req, res) => {
    const sources = await getSourceWebhookHealth();
    res.json({ sources });
  })
);

router.get(
  '/logs',
  requirePermission(PERMISSIONS.WEBHOOKS_READ),
  validate({ query: logsQuerySchema }),
  asyncHandler(async (req, res) => {
    const { logs, total } = await listWebhookLogs(req.query);
    const page = req.query.page || 1;
    const limit = req.query.limit || 25;
    res.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.post(
  '/logs/:id/retry',
  requirePermission(PERMISSIONS.WEBHOOKS_RETRY),
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await retryWebhookLogById(req.params.id));
  })
);

export default router;
