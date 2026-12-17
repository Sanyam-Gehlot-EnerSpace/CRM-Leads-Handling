/**
 * FILE: server/src/routes/reportRoutes.js
 * PURPOSE (plain English): Exposes `/api/reports` endpoints for previewing grouped analytics, downloading CSV/PDF reports, and managing scheduled report runs.
 * TECHNICAL NOTES: Restricted to Managers and Admins via `PERMISSIONS.REPORTS_RUN`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  buildCustomReport,
  createReportSchedule,
  deleteReportSchedule,
  formatReportAsCsv,
  listReportSchedules,
  renderReportPdfBuffer,
  triggerReportScheduleRun,
} from '../services/reportService.js';
import { asyncHandler } from '../utils/errors.js';
import { parseStrictCalendarDate } from '../validators/dateValidator.js';
import { uuidParamSchema } from '../validators/leadValidator.js';

const router = Router();
router.use(authenticate, requirePermission(PERMISSIONS.REPORTS_RUN));

const optionalDateStr = z
  .string()
  .optional()
  .default('')
  .refine((v) => !v || Boolean(parseStrictCalendarDate(v)), {
    message: 'Enter a valid calendar date (YYYY-MM-DD)',
  });

const reportConfigSchema = z.object({
  title: z.string().trim().min(2).max(120).optional().default('LeadPulse Performance Report'),
  groupBy: z.enum(['source', 'status', 'assignee', 'temperature', 'month']).default('source'),
  from: optionalDateStr,
  to: optionalDateStr,
  metrics: z
    .array(z.enum(['leads', 'converted', 'conversionRate', 'avgScore', 'avgResponseMins']))
    .min(1)
    .default(['leads', 'converted', 'conversionRate', 'avgScore', 'avgResponseMins']),
});

const scheduleCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  frequency: z.enum(['daily', 'weekly', 'monthly']).default('weekly'),
  config: reportConfigSchema.partial().default({}),
});

router.post(
  '/preview',
  validate({ body: reportConfigSchema }),
  asyncHandler(async (req, res) => {
    res.json(await buildCustomReport({ ...req.body, actor: req.user }));
  })
);

router.post(
  '/export.csv',
  validate({ body: reportConfigSchema }),
  asyncHandler(async (req, res) => {
    const report = await buildCustomReport({ ...req.body, actor: req.user });
    const csv = formatReportAsCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="leadpulse-report.csv"');
    res.send(csv);
  })
);

router.post(
  '/export.pdf',
  validate({ body: reportConfigSchema }),
  asyncHandler(async (req, res) => {
    const report = await buildCustomReport({ ...req.body, actor: req.user });
    const pdfBuf = await renderReportPdfBuffer(report);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="leadpulse-report.pdf"');
    res.send(pdfBuf);
  })
);

router.get(
  '/schedules',
  asyncHandler(async (_req, res) => {
    res.json(await listReportSchedules());
  })
);

router.post(
  '/schedules',
  validate({ body: scheduleCreateSchema }),
  asyncHandler(async (req, res) => {
    const created = await createReportSchedule(req.body, req.user);
    res.status(201).json(created);
  })
);

router.post(
  '/schedules/:id/run',
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await triggerReportScheduleRun(req.params.id, req.user));
  })
);

router.delete(
  '/schedules/:id',
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await deleteReportSchedule(req.params.id));
  })
);

export default router;
