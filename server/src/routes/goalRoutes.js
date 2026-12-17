/**
 * FILE: server/src/routes/goalRoutes.js
 * PURPOSE (plain English): Exposes `/api/goals` endpoints for viewing monthly team/personal targets, leaderboard rankings, and source ROI, plus updating quotas.
 * TECHNICAL NOTES: Viewing requires `ANALYTICS_READ_ALL` or `ANALYTICS_READ_OWN`; quota mutations require `PERMISSIONS.GOALS_MANAGE`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getGoalsAndLeaderboard, upsertGoal } from '../services/goalService.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();
router.use(
  authenticate,
  requirePermission([PERMISSIONS.ANALYTICS_READ_ALL, PERMISSIONS.ANALYTICS_READ_OWN])
);

const goalsQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM')
    .optional(),
});

const upsertGoalSchema = z.object({
  user_id: z.string().uuid().nullable().optional(),
  month_key: z.string().regex(/^\d{4}-\d{2}$/, 'month_key must be YYYY-MM'),
  leads_target: z.coerce.number().int().min(1).max(100000),
  conversions_target: z.coerce.number().int().min(1).max(100000),
});

router.get(
  '/',
  validate({ query: goalsQuerySchema }),
  asyncHandler(async (req, res) => {
    res.json(await getGoalsAndLeaderboard({ month: req.query.month, actor: req.user }));
  })
);

router.put(
  '/',
  requirePermission(PERMISSIONS.GOALS_MANAGE),
  validate({ body: upsertGoalSchema }),
  asyncHandler(async (req, res) => {
    res.json(
      await upsertGoal(
        {
          userId: req.body.user_id || null,
          monthKey: req.body.month_key,
          leadsTarget: req.body.leads_target,
          conversionsTarget: req.body.conversions_target,
        },
        req.user
      )
    );
  })
);

export default router;
