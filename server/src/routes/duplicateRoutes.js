/**
 * FILE: server/src/routes/duplicateRoutes.js
 * PURPOSE (plain English): Exposes `/api/duplicates` endpoints for listing fuzzy duplicate candidates, merging two leads, undoing recent merges, and dismissing false positives.
 * TECHNICAL NOTES: Strictly restricted to Admins and Managers via `PERMISSIONS.DUPLICATES_REVIEW`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  dismissDuplicatePair,
  listDuplicateCandidates,
  mergeDuplicatePair,
  unmergeDuplicatePair,
} from '../services/duplicateService.js';
import { asyncHandler } from '../utils/errors.js';
import { uuidParamSchema } from '../validators/leadValidator.js';

const router = Router();
router.use(authenticate, requirePermission(PERMISSIONS.DUPLICATES_REVIEW));

const mergeSchema = z.object({
  winner_id: z.string().uuid('Invalid winner_id'),
  loser_id: z.string().uuid('Invalid loser_id'),
  fields: z
    .object({
      full_name: z.string().trim().min(1).max(120).optional(),
      email: z.string().trim().email().nullable().optional(),
      phone_raw: z.string().trim().max(40).nullable().optional(),
      phone_e164: z.string().trim().max(24).nullable().optional(),
      assigned_to: z.string().uuid().nullable().optional(),
      status: z.enum(['new', 'contacted', 'qualified', 'converted', 'lost']).optional(),
      campaign: z.string().trim().max(120).nullable().optional(),
    })
    .optional(),
});

const dismissSchema = z.object({
  lead_a_id: z.string().uuid('Invalid lead_a_id'),
  lead_b_id: z.string().uuid('Invalid lead_b_id'),
});

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await listDuplicateCandidates(50));
  })
);

router.post(
  '/merge',
  validate({ body: mergeSchema }),
  asyncHandler(async (req, res) => {
    const result = await mergeDuplicatePair(
      {
        winnerId: req.body.winner_id,
        loserId: req.body.loser_id,
        fields: req.body.fields || {},
      },
      req.user
    );
    res.json(result);
  })
);

router.post(
  '/:id/unmerge',
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await unmergeDuplicatePair(req.params.id, req.user));
  })
);

router.post(
  '/dismiss',
  validate({ body: dismissSchema }),
  asyncHandler(async (req, res) => {
    res.json(
      await dismissDuplicatePair(
        { leadAId: req.body.lead_a_id, leadBId: req.body.lead_b_id },
        req.user
      )
    );
  })
);

export default router;
