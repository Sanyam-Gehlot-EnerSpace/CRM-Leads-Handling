/**
 * FILE: client/src/components/dashboard/LeadsBarChart.jsx
 * PURPOSE (plain English): Renders the main "Total Leads" bar chart showing how many leads were captured versus converted over the selected week, month, or year.
 * TECHNICAL NOTES: Uses Recharts stacked rounded pill bars (`converted` in accentGreen + `remaining` track in trackGrey), dashed horizontal gridlines, custom frosted tooltip, and `Segmented` range switcher.
 */

import { memo, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Card, EmptyState, Segmented, Skeleton } from '../ui/index.js';
import { getChartColors } from '../../styles/tokens.js';
import { useTheme } from '../../styles/themeContext.jsx';

const RANGE_OPTIONS = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

/**
 * Checks user reduced-motion preference safely.
 * What: Evaluates `prefers-reduced-motion: reduce`.
 * Why: Disables chart grow-in transitions when the user requests reduced motion.
 * Returns: Boolean.
 */
function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Custom frosted tooltip displaying captured vs converted counts for a time bucket.
 * What: Shows bucket label, total captured, converted count, and conversion percentage.
 * Why: Replaces default Recharts tooltip with a clean card matching the design system.
 * Returns: Tooltip JSX or null.
 */
function TimelineTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const rate = row.captured > 0 ? ((row.converted / row.captured) * 100).toFixed(1) : '0.0';

  return (
    <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-pill border border-trackGrey/70 px-3.5 py-2.5 text-xs">
      <p className="font-bold text-ink mb-1.5">{label}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className="w-2 h-2 rounded-full bg-trackGrey border border-muted/30" />
            Captured
          </span>
          <span className="font-bold text-ink">{row.captured}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className="w-2 h-2 rounded-full bg-accentGreen" />
            Converted
          </span>
          <span className="font-bold text-emerald-700">{row.converted}</span>
        </div>
        <div className="pt-1 mt-1 border-t border-trackGrey/60 flex items-center justify-between gap-4 text-[11px]">
          <span className="text-muted">Conversion</span>
          <span className="font-bold text-indigoPrimary">{rate}%</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Rounded-pill timeline bar chart card.
 * What: Displays captured vs converted lead volume with a Week / Month / Year segmented toggle.
 * Why: Core visual anchor of the Phase 7 Hero Dashboard.
 * Returns: Memoized Card JSX element.
 */
export const LeadsBarChart = memo(function LeadsBarChart({
  series = [],
  range = 'year',
  onRangeChange,
  isLoading = false,
  isFetching = false,
}) {
  const chartData = useMemo(
    () =>
      series.map((item) => {
        const captured = Number(item.captured) || 0;
        const converted = Math.min(captured, Number(item.converted) || 0);
        return {
          label: item.label,
          captured,
          converted,
          remaining: Math.max(0, captured - converted),
        };
      }),
    [series]
  );

  const hasAnyData = useMemo(
    () => chartData.some((item) => item.captured > 0),
    [chartData]
  );

  const reducedMotion = prefersReducedMotion();
  const { theme } = useTheme();
  const chartColors = getChartColors(theme);

  return (
    <Card className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-extrabold text-ink tracking-tight">Total Leads</h2>
          <div className="mt-1 flex items-center gap-4 text-[11px] font-semibold text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-trackGrey" aria-hidden="true" />
              Captured
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-accentGreen" aria-hidden="true" />
              Converted
            </span>
          </div>
        </div>

        <Segmented options={RANGE_OPTIONS} value={range} onChange={onRangeChange} />
      </div>

      {isLoading ? (
        <div className="h-[250px] flex items-end gap-3 pt-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className="flex-1 rounded-full"
              style={{ height: `${35 + ((idx * 17) % 55)}%` }}
            />
          ))}
        </div>
      ) : !hasAnyData ? (
        <EmptyState
          icon={BarChart3}
          title="No lead activity in this period"
          description="Leads captured via forms, webhooks, or CSV imports will populate this timeline automatically."
          className="py-10"
        />
      ) : (
        <div
          className={`h-[250px] w-full transition-opacity duration-200 ${
            isFetching ? 'opacity-70' : 'opacity-100'
          }`}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={chartData}
              accessibilityLayer={false}
              title="Total leads and conversions chart"
              margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              barSize={range === 'month' ? 28 : 18}
            >
              <CartesianGrid
                vertical={false}
                stroke={chartColors.trackGrey}
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: chartColors.muted, fontSize: 11, fontWeight: 600 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
                tick={{ fill: chartColors.muted, fontSize: 11, fontWeight: 600 }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(185, 189, 247, 0.14)', radius: 12 }}
                content={<TimelineTooltip />}
              />
              <Bar
                dataKey="converted"
                stackId="leads"
                fill={chartColors.accentGreen}
                radius={[8, 8, 8, 8]}
                isAnimationActive={!reducedMotion}
                animationDuration={450}
              />
              <Bar
                dataKey="remaining"
                stackId="leads"
                fill={chartColors.trackGrey}
                radius={[8, 8, 0, 0]}
                isAnimationActive={!reducedMotion}
                animationDuration={450}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
});
