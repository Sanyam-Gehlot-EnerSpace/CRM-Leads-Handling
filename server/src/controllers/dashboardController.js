/**
 * FILE: server/src/controllers/dashboardController.js
 * PURPOSE (plain English): Handles dashboard HTTP requests for KPI numbers, timeline bar charts, source distribution, recent leads, insights, and channel analytics.
 * TECHNICAL NOTES: Thin controller calling `dashboardService`.
 */

import {
  getAnalyticsOverview,
  getDashboardInsight,
  getDashboardKpis,
  getDashboardRecent,
  getDashboardSources,
  getDashboardTimeline,
} from '../services/dashboardService.js';

/**
 * Handles GET /api/dashboard/kpis.
 * What: Returns the 4 hero KPI summaries and sparkline arrays.
 * Why: Populates the top row of the Dashboard.
 * Returns: HTTP 200 KPI payload.
 */
export async function kpisController(_req, res) {
  const data = await getDashboardKpis();
  res.json(data);
}

/**
 * Handles GET /api/dashboard/timeline?range=week|month|year.
 * What: Returns captured vs converted bar-chart series for the requested range.
 * Why: Drives the main Total Leads chart.
 * Returns: HTTP 200 `{ range, series }`.
 */
export async function timelineController(req, res) {
  const data = await getDashboardTimeline(req.query.range);
  res.json(data);
}

/**
 * Handles GET /api/dashboard/sources.
 * What: Returns channel percentages and donut chart slices.
 * Why: Populates Lead Source Distribution card.
 * Returns: HTTP 200 `{ total, sources }`.
 */
export async function sourcesController(_req, res) {
  const data = await getDashboardSources();
  res.json(data);
}

/**
 * Handles GET /api/dashboard/recent.
 * What: Returns the 12 most recent leads.
 * Why: Populates the Recent / Follow-up Leads carousel.
 * Returns: HTTP 200 `{ leads }`.
 */
export async function recentController(_req, res) {
  const data = await getDashboardRecent();
  res.json(data);
}

/**
 * Handles GET /api/dashboard/insight.
 * What: Returns the auto-generated growth highlight sentence.
 * Why: Populates the InsightBanner at the bottom of the Source Distribution card.
 * Returns: HTTP 200 `{ message, sourceName, growthPct }`.
 */
export async function insightController(_req, res) {
  const data = await getDashboardInsight();
  res.json(data);
}

/**
 * Handles GET /api/dashboard/analytics.
 * What: Returns funnel breakdown and per-channel performance metrics.
 * Why: Powers the dedicated Analytics page in Phase 8.
 * Returns: HTTP 200 `{ funnel, channels }`.
 */
export async function analyticsController(_req, res) {
  const data = await getAnalyticsOverview();
  res.json(data);
}
