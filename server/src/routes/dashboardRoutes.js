/**
 * FILE: server/src/routes/dashboardRoutes.js
 * PURPOSE (plain English): Maps `/api/dashboard/...` endpoints for KPIs, timeline, source distribution, recent leads, insight text, and channel analytics.
 * TECHNICAL NOTES: All routes require valid JWT authentication via `authenticate`.
 */

import { Router } from 'express';
import {
  analyticsController,
  insightController,
  kpisController,
  recentController,
  sourcesController,
  timelineController,
} from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.use(authenticate);

router.get('/kpis', asyncHandler(kpisController));
router.get('/timeline', asyncHandler(timelineController));
router.get('/sources', asyncHandler(sourcesController));
router.get('/recent', asyncHandler(recentController));
router.get('/insight', asyncHandler(insightController));
router.get('/analytics', asyncHandler(analyticsController));

export default router;
