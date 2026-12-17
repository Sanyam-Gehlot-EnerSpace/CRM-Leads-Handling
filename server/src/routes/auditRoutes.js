/**
 * FILE: server/src/routes/auditRoutes.js
 * PURPOSE (plain English): Exposes `/api/audit-logs` exclusively for Admins to inspect workspace-wide lead capture, merge, assignment, and stage-change activity logs.
 * TECHNICAL NOTES: Enforces `PERMISSIONS.AUDIT_READ` (Admin only) and pagination query bounds.
 */

import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { getAuditLogsPage } from '../services/leadService.js';

const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  type: z.string().trim().max(64).optional().default(''),
});

const router = Router();

router.use(authenticate, requirePermission(PERMISSIONS.AUDIT_READ));

router.get(
  '/',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const result = await getAuditLogsPage(req.query);
    res.json(result);
  })
);

export default router;
