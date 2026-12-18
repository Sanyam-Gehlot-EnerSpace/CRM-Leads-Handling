/**
 * FILE: client/src/components/dashboard/KpiCard.jsx
 * PURPOSE (plain English): Displays one top-level dashboard metric card (Total Leads, New Today, Conversion Rate, or Lead Quality) with an animated count-up number, up/down trend indicator, and a compact mini chart or gauge.
 * TECHNICAL NOTES: Memoized with `React.memo` so unrelated dashboard updates do not re-render KPI cards. Uses `requestAnimationFrame` count-up honoring `prefers-reduced-motion`, Recharts mini bar/area sparklines, and a lightweight SVG semi-circle gauge.
 */

import { memo, useEffect, useId, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import clsx from 'clsx';
import { Card } from '../ui/index.js';
import { COLORS, getChartColors } from '../../styles/tokens.js';
import { useTheme } from '../../styles/themeContext.jsx';

/**
 * Checks whether the user prefers reduced motion in OS/browser settings.
 * What: Evaluates `matchMedia('(prefers-reduced-motion: reduce)')` safely.
 * Why: Keeps animations accessible and avoids unnecessary animation frames.
 * Returns: Boolean.
 */
function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly animates a displayed number from its previous value to a new target value.
 * What: Runs a 420ms ease-out cubic `requestAnimationFrame` loop.
 * Why: Gives KPI numbers a crisp count-up feel on load and live SSE updates without heavy animation libraries.
 * Returns: Current interpolated number.
 */
function useCountUp(targetValue, decimals = 0) {
  const safeTarget = Number.isFinite(Number(targetValue)) ? Number(targetValue) : 0;
  const [displayValue, setDisplayValue] = useState(safeTarget);
  const prevRef = useRef(safeTarget);

  useEffect(() => {
    const startValue = prevRef.current;
    prevRef.current = safeTarget;

    if (startValue === safeTarget || prefersReducedMotion()) {
      setDisplayValue(safeTarget);
      return undefined;
    }

    const duration = 420;
    const startTime = performance.now();
    let frameId = null;

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const current = startValue + (safeTarget - startValue) * eased;
      setDisplayValue(Number(current.toFixed(decimals)));

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(safeTarget);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [safeTarget, decimals]);

  return displayValue;
}

/**
 * Compact tooltip shown when hovering mini KPI sparklines.
 * What: Displays the bucket label and formatted value in a small pill.
 * Why: Adds subtle interactivity to KPI sparklines without cluttering the card.
 * Returns: Tooltip JSX or null.
 */
function SparkTooltip({ active, payload, suffix = '' }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  return (
    <div className="bg-ink text-white text-[11px] font-semibold px-2 py-1 rounded-lg shadow-md">
      <span>{point?.label}: </span>
      <span>
        {payload[0].value}
        {suffix}
      </span>
    </div>
  );
}

/**
 * Lightweight SVG semi-circle gauge for the Lead Quality (Win Rate) KPI card.
 * What: Renders a rounded 180-degree grey track arc with a smooth colored progress arc.
 * Why: Avoids heavy chart overhead for a simple radial gauge while matching the reference UI.
 * Returns: SVG JSX element.
 */
function SemiCircleGauge({ percentage = 0, color = COLORS.accentGreen, chartColors = COLORS }) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = 34;
  const strokeWidth = 9;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="w-[88px] h-[54px] shrink-0 flex items-end justify-center" aria-hidden="true">
      <svg viewBox="0 0 88 52" className="w-full h-full overflow-visible">
        <path
          d="M 10 46 A 34 34 0 0 1 78 46"
          fill="none"
          stroke={chartColors.trackGrey}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <path
          d="M 10 46 A 34 34 0 0 1 78 46"
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />
        <circle cx="44" cy="46" r="3" fill={chartColors.indigoPrimary} opacity="0.3" />
      </svg>
    </div>
  );
}

/**
 * Hero Dashboard KPI metric card.
 * What: Renders title, count-up primary value, green/red trend indicator, and one of three mini visualizations (`bars`, `area`, `gauge`).
 * Why: Delivers the 4-card top KPI strip matching the pastel-indigo design system.
 * Returns: Memoized Card JSX element.
 */
export const KpiCard = memo(function KpiCard({
  title,
  value = 0,
  suffix = '',
  decimals = 0,
  trend = 0,
  trendLabel = 'this month',
  variant = 'bars',
  series = [],
  accentColor = COLORS.indigoPrimary,
  subtitle = null,
}) {
  const gradientId = useId();
  const { theme } = useTheme();
  const chartColors = getChartColors(theme);
  const animatedValue = useCountUp(value, decimals);
  const formattedValue =
    decimals > 0
      ? animatedValue.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(animatedValue).toLocaleString();

  const numericTrend = Number(trend) || 0;
  const isPositive = numericTrend >= 0;
  const reducedMotion = prefersReducedMotion();

  return (
    <Card hover tilt elevation={2} className="flex flex-col justify-between gap-3 min-h-[144px]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-muted tracking-wide">{title}</span>
        {subtitle && (
          <span className="text-[11px] font-semibold text-muted bg-surface px-2 py-0.5 rounded-full">
            {subtitle}
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-2xl sm:text-[28px] font-extrabold text-ink tracking-tight leading-none">
            {formattedValue}
            {suffix}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold">
            <span
              className={clsx(
                'inline-flex items-center gap-0.5',
                isPositive ? 'text-emerald-700' : 'text-rose-600'
              )}
            >
              <span aria-hidden="true">{isPositive ? '▲' : '▼'}</span>
              <span>{Math.abs(numericTrend).toFixed(1)}%</span>
            </span>
            <span className="text-muted font-medium truncate">{trendLabel}</span>
          </div>
        </div>

        {variant === 'bars' && (
          <div className="w-[92px] h-[52px] shrink-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={series}
                accessibilityLayer={false}
                title={`${title} sparkline`}
                margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
                barCategoryGap="24%"
              >
                <Tooltip
                  cursor={{ fill: 'rgba(185, 189, 247, 0.16)' }}
                  content={<SparkTooltip suffix={suffix} />}
                />
                <Bar
                  dataKey="value"
                  radius={[4, 4, 4, 4]}
                  isAnimationActive={!reducedMotion}
                  animationDuration={400}
                >
                  {series.map((entry, idx) => (
                    <Cell
                      key={`${entry.label}-${idx}`}
                      fill={idx === series.length - 1 ? accentColor : chartColors.lavender}
                      fillOpacity={idx === series.length - 1 ? 1 : 0.65}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {variant === 'area' && (
          <div className="w-[96px] h-[52px] shrink-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={series}
                accessibilityLayer={false}
                title={`${title} sparkline`}
                margin={{ top: 4, right: 2, bottom: 0, left: 2 }}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accentColor} stopOpacity={0.38} />
                    <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <Tooltip content={<SparkTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={accentColor}
                  strokeWidth={2.2}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  isAnimationActive={!reducedMotion}
                  animationDuration={400}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {variant === 'gauge' && (
          <SemiCircleGauge percentage={value} color={accentColor} chartColors={chartColors} />
        )}
      </div>
    </Card>
  );
});
