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
import { asyncHandler, AppError } from '../utils/errors.js';
import { generateAuditLogsCsv, getAuditLogsPage } from '../services/leadService.js';
import { checkDateRange, parseStrictCalendarDate } from '../validators/dateValidator.js';

const optionalDateStr = z
  .string()
  .optional()
  .default('')
  .refine((v) => !v || Boolean(parseStrictCalendarDate(v)), {
    message: 'Enter a valid calendar date (YYYY-MM-DD)',
  });

const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  type: z.string().trim().max(64).optional().default(''),
  actorId: z.string().uuid().optional().or(z.literal('')).default(''),
  from: optionalDateStr,
  to: optionalDateStr,
});

const router = Router();

router.use(authenticate, requirePermission(PERMISSIONS.AUDIT_READ));

router.get(
  '/',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const check = checkDateRange(req.query.from, req.query.to);
    if (!check.valid) {
      throw new AppError(check.reason, { statusCode: 400, code: 'VALIDATION_ERROR' });
    }
    const result = await getAuditLogsPage(req.query);
    res.json(result);
  })
);

router.get(
  '/export.csv',
  requirePermission(PERMISSIONS.AUDIT_EXPORT),
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const check = checkDateRange(req.query.from, req.query.to);
    if (!check.valid) {
      throw new AppError(check.reason, { statusCode: 400, code: 'VALIDATION_ERROR' });
    }
    const csv = await generateAuditLogsCsv(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="audit-logs-export.csv"');
    res.send(csv);
  })
);

export default router;
