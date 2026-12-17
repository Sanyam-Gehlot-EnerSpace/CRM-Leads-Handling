/**
 * FILE: client/src/pages/DashboardPage.jsx
 * PURPOSE (plain English): Main Hero Dashboard screen displaying live KPI cards, the captured-vs-converted timeline pill bar chart, the lead source distribution donut with growth insight banner, and the recent leads carousel.
 * TECHNICAL NOTES: Fetches all 5 `/api/dashboard/*` endpoints via TanStack Query (`['dashboard', ...]`), automatically refreshes on live SSE events from `AppShell`, and uses `keepPreviousData` for lag-free timeline range switching.
 */

import { useCallback, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { Badge, Button, Card, Skeleton } from '../components/ui/index.js';
import {
  KpiCard,
  LeadsBarChart,
  RecentLeadsCarousel,
  SourceDonut,
} from '../components/dashboard/index.js';
import { getChartColors } from '../styles/tokens.js';
import { useTheme } from '../styles/themeContext.jsx';

/**
 * Renders 4 pulsing skeleton placeholders matching the KPI card strip height.
 * What: Prevents layout shift while initial KPI aggregates are loading.
 * Why: Keeps the dashboard visually calm and lag-free on first load.
 * Returns: Responsive 4-column grid of skeleton cards.
 */
function KpiRowSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <Card key={idx} className="min-h-[144px] flex flex-col justify-between">
          <Skeleton className="h-3.5 w-24" />
          <div className="flex items-end justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-12 w-24 rounded-xl" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/**
 * Phase 7 Hero Dashboard page.
 * What: Composes the 4 KPI cards, Total Leads pill bar chart, Lead Source Distribution donut + InsightBanner, and Recent Leads carousel in a responsive grid.
 * Why: Delivers live visibility into multi-channel lead volume, conversion quality, and incoming inquiries without page reloads.
 * Returns: Dashboard screen JSX.
 */
export function DashboardPage() {
  const outletContext = useOutletContext() || {};
  const latestHighlightId = outletContext.latestHighlightId || null;
  const [range, setRange] = useState('year');
  const { theme } = useTheme();
  const chartColors = getChartColors(theme);

  const kpisQuery = useQuery({
    queryKey: ['dashboard', 'kpis'],
    queryFn: () => apiFetch('/dashboard/kpis'),
  });

  const timelineQuery = useQuery({
    queryKey: ['dashboard', 'timeline', range],
    queryFn: () => apiFetch(`/dashboard/timeline?range=${range}`),
    placeholderData: keepPreviousData,
  });

  const sourcesQuery = useQuery({
    queryKey: ['dashboard', 'sources'],
    queryFn: () => apiFetch('/dashboard/sources'),
  });

  const recentQuery = useQuery({
    queryKey: ['dashboard', 'recent'],
    queryFn: () => apiFetch('/dashboard/recent'),
  });

  const insightQuery = useQuery({
    queryKey: ['dashboard', 'insight'],
    queryFn: () => apiFetch('/dashboard/insight'),
  });

  const handleRangeChange = useCallback((nextRange) => {
    setRange(nextRange);
  }, []);

  const hasError =
    kpisQuery.isError ||
    timelineQuery.isError ||
    sourcesQuery.isError ||
    recentQuery.isError;

  const handleRetryAll = useCallback(() => {
    kpisQuery.refetch();
    timelineQuery.refetch();
    sourcesQuery.refetch();
    recentQuery.refetch();
    insightQuery.refetch();
  }, [kpisQuery, timelineQuery, sourcesQuery, recentQuery, insightQuery]);

  const kpis = kpisQuery.data;

  return (
    <div className="space-y-5">
      {hasError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50/95 border border-rose-200 px-4 py-3 text-xs text-rose-700"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Some dashboard metrics could not be loaded. Check your API connection.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={handleRetryAll}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {kpis?.scope === 'own' && (
        <div className="flex items-center justify-between gap-2 px-1">
          <Badge tone="indigo">Showing your assigned pipeline only</Badge>
        </div>
      )}

      {/* Row 1: 4 KPI Cards (4 -> 2 -> 1 columns) */}
      {kpisQuery.isLoading ? (
        <KpiRowSkeleton />
      ) : (
        <section
          aria-label="Key Performance Indicators"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          <KpiCard
            title="Total Leads"
            value={kpis?.totalLeads?.value ?? 0}
            trend={kpis?.totalLeads?.trend ?? 0}
            trendLabel={kpis?.totalLeads?.label || 'this month'}
            variant="bars"
            series={kpis?.totalLeads?.series || []}
            accentColor={chartColors.indigoPrimary}
          />

          <KpiCard
            title="New Leads Today"
            value={kpis?.newToday?.value ?? 0}
            trend={kpis?.newToday?.trend ?? 0}
            trendLabel={kpis?.newToday?.label || 'vs daily avg'}
            variant="area"
            series={kpis?.newToday?.series || []}
            accentColor={chartColors.skyBlue}
          />

          <KpiCard
            title="Conversion Rate"
            value={kpis?.conversionRate?.value ?? 0}
            suffix="%"
            decimals={1}
            trend={kpis?.conversionRate?.trend ?? 0}
            trendLabel={kpis?.conversionRate?.label || 'this month'}
            variant="bars"
            series={kpis?.conversionRate?.series || []}
            accentColor={chartColors.accentGreen}
          />

          <KpiCard
            title="Lead Quality"
            value={kpis?.winRate?.value ?? 0}
            suffix="%"
            decimals={1}
            trend={kpis?.winRate?.trend ?? 0}
            trendLabel={kpis?.winRate?.label || 'win quality'}
            variant="gauge"
            accentColor={chartColors.accentGreen}
            subtitle={
              kpis?.winRate
                ? `${kpis.winRate.convertedCount ?? 0} won`
                : null
            }
          />
        </section>
      )}

      {kpis?.sla && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/80 border border-white px-4 py-2.5 text-xs shadow-depth-1">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-extrabold text-ink">
              Avg 1st Response:{' '}
              <span className="text-indigoPrimary">{kpis.sla.avgFirstResponseMinutes}m</span>
            </span>
            <span className="font-bold text-ink">
              SLA Compliance:{' '}
              <span className="text-emerald-600">{kpis.sla.complianceRate}%</span>
            </span>
            {kpis.sla.breachedCount > 0 && (
              <Badge tone="rose">{kpis.sla.breachedCount} SLA breached</Badge>
            )}
            {kpis.sla.activeAtRiskCount > 0 && (
              <Badge tone="amber">{kpis.sla.activeAtRiskCount} due within 10m</Badge>
            )}
          </div>
          <span className="text-[11px] text-muted">Live speed-to-lead SLA tracker</span>
        </div>
      )}

      {/* Row 2: Total Leads Pill Bar Chart + Lead Source Distribution Donut & Insight */}
      <section
        aria-label="Lead Volume and Source Breakdown"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch"
      >
        <div className="xl:col-span-7 min-w-0">
          <LeadsBarChart
            series={timelineQuery.data?.series || []}
            range={range}
            onRangeChange={handleRangeChange}
            isLoading={timelineQuery.isLoading}
            isFetching={timelineQuery.isFetching}
          />
        </div>

        <div className="xl:col-span-5 min-w-0">
          <SourceDonut
            total={sourcesQuery.data?.total ?? 0}
            sources={sourcesQuery.data?.sources || []}
            insight={insightQuery.data || null}
            isLoading={sourcesQuery.isLoading}
            insightLoading={insightQuery.isLoading}
          />
        </div>
      </section>

      {/* Row 3: Recent / Follow-up Leads Carousel */}
      <RecentLeadsCarousel
        leads={recentQuery.data?.leads || []}
        latestHighlightId={latestHighlightId}
        isLoading={recentQuery.isLoading}
      />
    </div>
  );
}
