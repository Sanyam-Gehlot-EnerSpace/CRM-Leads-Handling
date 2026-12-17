/**
 * FILE: server/src/services/dashboardService.js
 * PURPOSE (plain English): Turns raw database numbers into ready-to-render KPI cards, chart series, channel percentages, and a plain-English growth insight sentence.
 * TECHNICAL NOTES: Safely handles zero-lead edge cases without NaN or division-by-zero errors.
 */

import { LEAD_STATUSES } from '../config/constants.js';
import {
  fetchChannelAnalytics,
  fetchKpiAggregates,
  fetchRecentLeads,
  fetchSourceDistribution,
  fetchTimelineSeries,
} from '../repositories/dashboardRepository.js';

const DONUT_PALETTE = ['#3B3F9E', '#8FD18A', '#8CC4F8', '#B9BDF7', '#F7C98B', '#9CA3AF'];

/**
 * Computes percentage growth between a current and previous period safely.
 * What: Calculates `((current - prev) / prev) * 100` rounded to 1 decimal place.
 * Why: Handles `prev === 0` gracefully so new workspaces never display `Infinity%` or `NaN%`.
 * Returns: Number (e.g., `12.5` or `-4.2`).
 */
function calcPercentChange(current, prev) {
  if (!prev) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - prev) / prev) * 100).toFixed(1));
}

/**
 * Formats the 4 dashboard KPI cards with values, trends, and sparkline arrays.
 * What: Computes Total Leads, New Leads Today, Conversion Rate, and Win Rate (Lead Quality).
 * Why: Keeps frontend KPI cards purely presentational.
 * Returns: Structured `{ totalLeads, newToday, conversionRate, winRate }`.
 */
export async function getDashboardKpis() {
  const { summary, dailySpark, weeklyBars } = await fetchKpiAggregates();

  const total = summary.total_leads || 0;
  const totalTrend = calcPercentChange(summary.current_30d, summary.prev_30d);

  const avgDailyBaseline = summary.current_30d > 0 ? summary.current_30d / 30 : 0;
  const newTodayTrend = calcPercentChange(summary.new_today, Math.round(avgDailyBaseline));

  const convRate = total > 0 ? Number(((summary.total_converted / total) * 100).toFixed(1)) : 0;
  const currConvRate =
    summary.current_30d > 0 ? (summary.converted_30d / summary.current_30d) * 100 : 0;
  const prevConvRate =
    summary.prev_30d > 0 ? (summary.converted_prev_30d / summary.prev_30d) * 100 : 0;
  const convTrend = Number((currConvRate - prevConvRate).toFixed(1));

  const decidedTotal = summary.total_converted + summary.total_lost;
  const winRate =
    decidedTotal > 0 ? Number(((summary.total_converted / decidedTotal) * 100).toFixed(1)) : 0;

  const decidedCurr = summary.converted_30d + summary.lost_30d;
  const decidedPrev = summary.converted_prev_30d + summary.lost_prev_30d;
  const currWin = decidedCurr > 0 ? (summary.converted_30d / decidedCurr) * 100 : 0;
  const prevWin = decidedPrev > 0 ? (summary.converted_prev_30d / decidedPrev) * 100 : 0;
  const winTrend = Number((currWin - prevWin).toFixed(1));

  return {
    totalLeads: {
      value: total,
      trend: totalTrend,
      label: 'this month',
      series: weeklyBars.map((b) => ({ label: b.label, value: b.total })),
    },
    newToday: {
      value: summary.new_today,
      trend: newTodayTrend,
      label: 'vs daily avg',
      series: dailySpark,
    },
    conversionRate: {
      value: convRate,
      trend: convTrend,
      label: 'this month',
      series: weeklyBars.map((b) => ({
        label: b.label,
        value: b.total > 0 ? Math.round((b.converted / b.total) * 100) : 0,
      })),
    },
    winRate: {
      value: winRate,
      trend: winTrend,
      label: 'win quality',
      convertedCount: summary.total_converted,
      qualifiedCount: summary.total_qualified,
    },
  };
}

/**
 * Returns timeline chart buckets for `week`, `month`, or `year`.
 * What: Normalizes range input and delegates to `fetchTimelineSeries`.
 * Why: Drives the main rounded-pill bar chart on the Dashboard.
 * Returns: `{ range, series }`.
 */
export async function getDashboardTimeline(range = 'year') {
  const safeRange = ['week', 'month', 'year'].includes(range) ? range : 'year';
  const series = await fetchTimelineSeries(safeRange);
  return { range: safeRange, series };
}

/**
 * Returns source breakdown with percentages and consistent palette colors.
 * What: Calculates percentage shares across active sources.
 * Why: Powers the Lead Source Distribution donut chart and legend.
 * Returns: `{ total, sources }`.
 */
export async function getDashboardSources() {
  const rows = await fetchSourceDistribution();
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  const sources = rows.map((row, index) => ({
    id: row.id,
    key: row.key,
    name: row.name,
    type: row.type,
    count: row.count,
    percentage: total > 0 ? Number(((row.count / total) * 100).toFixed(1)) : 0,
    color: DONUT_PALETTE[index % DONUT_PALETTE.length],
  }));

  return { total, sources };
}

/**
 * Returns the latest leads for the Recent / Follow-up carousel.
 * What: Delegates to `fetchRecentLeads`.
 * Why: Surfaces fresh leads directly on the Dashboard.
 * Returns: `{ leads }`.
 */
export async function getDashboardRecent() {
  const leads = await fetchRecentLeads(12);
  return { leads };
}

/**
 * Generates an automatic plain-English insight sentence for the Dashboard InsightBanner.
 * What: Finds the source with the strongest positive 30-day growth (or top share if no prior period exists).
 * Why: Highlights actionable channel momentum at a glance, matching the reference dashboard banner.
 * Returns: `{ message, sourceName, growthPct }`.
 */
export async function getDashboardInsight() {
  const rows = await fetchSourceDistribution();
  const total = rows.reduce((sum, r) => sum + r.count, 0);

  if (total === 0) {
    return {
      message: 'Connect your first website form or ad channel to start tracking lead momentum!',
      sourceName: null,
      growthPct: 0,
    };
  }

  let best = null;
  for (const row of rows) {
    if (row.prev_30d > 0) {
      const growth = calcPercentChange(row.current_30d, row.prev_30d);
      if (!best || growth > best.growth) {
        best = { name: row.name, growth, current: row.current_30d };
      }
    }
  }

  if (best && best.growth > 0) {
    return {
      message: `Your ${best.name} leads are climbing up by ${best.growth}% this month!`,
      sourceName: best.name,
      growthPct: best.growth,
    };
  }

  const top = rows[0];
  const topPct = Math.round((top.count / total) * 100);
  return {
    message: `${top.name} leads your pipeline, driving ${topPct}% of all captured inquiries.`,
    sourceName: top.name,
    growthPct: 0,
  };
}

/**
 * Formats pipeline funnel and per-channel analytics for the Analytics page.
 * What: Orders funnel stages canonically (`new` -> `lost`) and calculates conversion percentages per channel.
 * Why: Supplies the Analytics view with clean, chart-ready data.
 * Returns: `{ funnel, channels }`.
 */
export async function getAnalyticsOverview() {
  const { funnel, channels } = await fetchChannelAnalytics();
  const funnelMap = new Map(funnel.map((f) => [f.status, f.count]));

  const orderedFunnel = LEAD_STATUSES.map((status) => ({
    status,
    count: funnelMap.get(status) || 0,
  }));

  const enrichedChannels = channels.map((ch) => ({
    ...ch,
    conversionRate: ch.volume > 0 ? Number(((ch.converted / ch.volume) * 100).toFixed(1)) : 0,
  }));

  return {
    funnel: orderedFunnel,
    channels: enrichedChannels,
  };
}
