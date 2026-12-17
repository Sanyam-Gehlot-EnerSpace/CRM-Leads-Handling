/**
 * FILE: server/src/routes/dashboardRoutes.js
 * PURPOSE (plain English): Maps `/api/dashboard/...` endpoints for KPIs, timeline, source distribution, recent leads, insight text, and channel analytics with RBAC permission checks.
 * TECHNICAL NOTES: Requires JWT auth and either `ANALYTICS_READ_ALL` or `ANALYTICS_READ_OWN` permission.
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  analyticsController,
  insightController,
  kpisController,
  recentController,
  sourcesController,
  timelineController,
} from '../controllers/dashboardController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { timelineQuerySchema } from '../validators/leadValidator.js';

const router = Router();
const canReadDashboard = requirePermission([
  PERMISSIONS.ANALYTICS_READ_ALL,
  PERMISSIONS.ANALYTICS_READ_OWN,
]);

router.use(authenticate, canReadDashboard);

router.get('/kpis', asyncHandler(kpisController));
router.get('/timeline', validate({ query: timelineQuerySchema }), asyncHandler(timelineController));
router.get('/sources', asyncHandler(sourcesController));
router.get('/recent', asyncHandler(recentController));
router.get('/insight', asyncHandler(insightController));
router.get('/analytics', asyncHandler(analyticsController));

export default router;
