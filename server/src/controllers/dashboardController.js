/**
 * FILE: server/src/controllers/dashboardController.js
 * PURPOSE (plain English): Handles dashboard HTTP requests for KPI numbers, timeline bar charts, source distribution, recent leads, insights, and channel analytics.
 * TECHNICAL NOTES: Passes `req.user` to `dashboardService` so Sales Staff receive only their own metrics.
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
 * What: Returns the 4 hero KPI summaries and sparkline arrays scoped to `req.user`.
 * Why: Populates the top row of the Dashboard.
 * Returns: HTTP 200 KPI payload.
 */
export async function kpisController(req, res) {
  const data = await getDashboardKpis(req.user);
  res.json(data);
}

/**
 * Handles GET /api/dashboard/timeline?range=week|month|year.
 * What: Returns captured vs converted bar-chart series for the requested range.
 * Why: Drives the main Total Leads chart.
 * Returns: HTTP 200 `{ range, series }`.
 */
export async function timelineController(req, res) {
  const data = await getDashboardTimeline(req.query.range, req.user);
  res.json(data);
}

/**
 * Handles GET /api/dashboard/sources.
 * What: Returns channel percentages and donut chart slices.
 * Why: Populates Lead Source Distribution card.
 * Returns: HTTP 200 `{ total, sources }`.
 */
export async function sourcesController(req, res) {
  const data = await getDashboardSources(req.user);
  res.json(data);
}

/**
 * Handles GET /api/dashboard/recent.
 * What: Returns up to 12 most recent leads visible to the user.
 * Why: Populates the Recent / Follow-up Leads carousel.
 * Returns: HTTP 200 `{ leads }`.
 */
export async function recentController(req, res) {
  const data = await getDashboardRecent(req.user);
  res.json(data);
}

/**
 * Handles GET /api/dashboard/insight.
 * What: Returns the auto-generated growth highlight sentence.
 * Why: Populates the InsightBanner at the bottom of the Source Distribution card.
 * Returns: HTTP 200 `{ message, sourceName, growthPct }`.
 */
export async function insightController(req, res) {
  const data = await getDashboardInsight(req.user);
  res.json(data);
}

/**
 * Handles GET /api/dashboard/analytics.
 * What: Returns funnel breakdown and per-channel performance metrics.
 * Why: Powers the dedicated Analytics page.
 * Returns: HTTP 200 `{ scope, funnel, channels }`.
 */
export async function analyticsController(req, res) {
  const data = await getAnalyticsOverview(req.user);
  res.json(data);
}
