/**
 * FILE: client/src/components/dashboard/SourceDonut.jsx
 * PURPOSE (plain English): Displays the Lead Source Distribution donut chart showing what percentage of leads came from each channel, plus a colored legend and the growth insight banner at the bottom.
 * TECHNICAL NOTES: Uses Recharts PieChart with rounded cornerRadius segments, a centered icon emblem, custom frosted tooltip, and embeds `InsightBanner`.
 */

import { memo, useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Layers, PieChart as PieChartIcon } from 'lucide-react';
import { Card, EmptyState, Skeleton } from '../ui/index.js';
import { InsightBanner } from './InsightBanner.jsx';

/**
 * Checks whether the user prefers reduced motion.
 * What: Evaluates `prefers-reduced-motion: reduce` safely.
 * Why: Disables donut sweep animation for reduced-motion accessibility.
 * Returns: Boolean.
 */
function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Custom frosted tooltip for donut slices.
 * What: Displays source name, lead count, and percentage share.
 * Why: Matches the platform's frosted white tooltip design.
 * Returns: Tooltip JSX or null.
 */
function DonutTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-pill border border-trackGrey/70 px-3 py-2 text-xs">
      <div className="flex items-center gap-2 font-bold text-ink">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.name}</span>
      </div>
      <p className="mt-1 text-[11px] font-semibold text-muted">
        {item.count.toLocaleString()} leads ({item.percentage}%)
      </p>
    </div>
  );
}

/**
 * Lead Source Distribution donut card with legend and bottom InsightBanner.
 * What: Plots active lead sources as rounded donut segments with a center icon and percentage legend.
 * Why: Shows channel attribution balance at a glance alongside the auto-generated insight sentence.
 * Returns: Memoized Card JSX element.
 */
export const SourceDonut = memo(function SourceDonut({
  total = 0,
  sources = [],
  insight = null,
  isLoading = false,
  insightLoading = false,
}) {
  const activeSlices = useMemo(
    () => sources.filter((src) => Number(src.count) > 0),
    [sources]
  );

  const reducedMotion = prefersReducedMotion();

  return (
    <Card className="flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-ink tracking-tight">
          Lead Source Distribution
        </h2>
        <span className="text-[11px] font-bold text-indigoPrimary bg-surface px-2.5 py-1 rounded-full">
          {Number(total).toLocaleString()} total
        </span>
      </div>

      {isLoading ? (
        <div className="flex flex-col sm:flex-row items-center gap-5 py-3">
          <Skeleton className="w-[156px] h-[156px] rounded-full shrink-0" />
          <div className="flex-1 w-full space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-5 w-full rounded-full" />
            ))}
          </div>
        </div>
      ) : activeSlices.length === 0 ? (
        <EmptyState
          icon={PieChartIcon}
          title="No source data yet"
          description="Connect a website form, ad webhook, or CSV import to see channel breakdown."
          className="py-6"
        />
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-[164px] h-[164px] shrink-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart accessibilityLayer={false} title="Lead source distribution donut chart">
                <Tooltip content={<DonutTooltip />} />
                <Pie
                  data={activeSlices}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={74}
                  paddingAngle={4}
                  cornerRadius={8}
                  stroke="none"
                  isAnimationActive={!reducedMotion}
                  animationDuration={450}
                >
                  {activeSlices.map((entry) => (
                    <Cell
                      key={entry.id || entry.key}
                      fill={entry.color}
                      aria-label={`${entry.label || entry.name || 'Source'}: ${entry.count}`}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>

            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              aria-hidden="true"
            >
              <div className="w-11 h-11 rounded-full bg-surface border border-white shadow-xs flex items-center justify-center text-indigoPrimary">
                <Layers className="w-4 h-4" />
              </div>
            </div>
          </div>

          <ul className="flex-1 w-full space-y-2 min-w-0">
            {sources.slice(0, 6).map((src) => (
              <li
                key={src.id || src.key}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: src.color }}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-ink truncate">{src.name}</span>
                </div>
                <span className="font-bold text-muted shrink-0">{src.percentage}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <InsightBanner
        message={insight?.message}
        growthPct={insight?.growthPct}
        isLoading={insightLoading}
      />
    </Card>
  );
});
