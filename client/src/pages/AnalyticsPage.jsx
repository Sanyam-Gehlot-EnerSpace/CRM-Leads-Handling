/**
 * FILE: client/src/pages/AnalyticsPage.jsx
 * PURPOSE (plain English): Shows channel-by-channel performance (lead volume, conversion rate, average hours to first contact) alongside a visual pipeline funnel chart.
 * TECHNICAL NOTES: Powered by `GET /api/dashboard/analytics` (`['dashboard', 'analytics']`) so live SSE events keep analytics fresh automatically. Uses Recharts horizontal rounded bars for the funnel chart.
 */

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  Award,
  BarChart3,
  Clock,
  DollarSign,
  RefreshCw,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import { isFeatureEnabled } from '../config/features.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Skeleton,
  Surface3D,
  useToast,
} from '../components/ui/index.js';
import { STATUS_META, getChartColors } from '../styles/tokens.js';
import { useTheme } from '../styles/themeContext.jsx';

/**
 * Checks whether the user prefers reduced motion.
 * What: Evaluates `prefers-reduced-motion: reduce` safely.
 * Why: Keeps Recharts funnel bars accessible.
 * Returns: Boolean.
 */
function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Custom frosted tooltip for the pipeline funnel chart.
 * What: Displays stage label, lead count, and share of total funnel.
 * Why: Matches the platform's tooltip design language.
 * Returns: Tooltip JSX or null.
 */
function FunnelTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-pill border border-trackGrey/70 px-3 py-2 text-xs">
      <p className="font-bold text-ink">{row.label}</p>
      <p className="text-[11px] font-semibold text-muted mt-0.5">
        {row.count.toLocaleString()} leads ({row.share}%)
      </p>
    </div>
  );
}

/**
 * Phase 8B Channel & Funnel Analytics page.
 * What: Displays headline summary stats, pipeline funnel bar chart, and per-channel volume/conversion/speed table.
 * Why: Helps growth managers compare ROI and response times across acquisition channels.
 * Returns: Analytics page JSX.
 */
export function AnalyticsPage() {
  const { user } = useAuth({ optional: true }) || {};
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const chartColors = getChartColors(theme);
  const goalsEnabled = Boolean(user) && isFeatureEnabled(user, 'GOALS_LEADERBOARD');
  const canManageGoals = can(user, PERMISSIONS.GOALS_MANAGE);
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [teamLeadsTarget, setTeamLeadsTarget] = useState(60);
  const [teamConvTarget, setTeamConvTarget] = useState(15);

  const analyticsQuery = useQuery({
    queryKey: ['dashboard', 'analytics'],
    queryFn: () => apiFetch('/dashboard/analytics'),
  });

  const goalsQuery = useQuery({
    queryKey: ['goals', monthKey],
    queryFn: () => apiFetch(`/goals?month=${monthKey}`),
    enabled: goalsEnabled,
  });

  const saveGoalMutation = useMutation({
    mutationFn: () =>
      apiFetch('/goals', {
        method: 'PUT',
        body: JSON.stringify({
          user_id: null,
          month_key: monthKey,
          leads_target: Number(teamLeadsTarget) || 60,
          conversions_target: Number(teamConvTarget) || 15,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      addToast({ title: `Saved monthly quota for ${monthKey}`, tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Could not save quota', description: err.message, tone: 'error' });
    },
  });

  const funnel = useMemo(() => analyticsQuery.data?.funnel || [], [analyticsQuery.data]);
  const channels = useMemo(() => analyticsQuery.data?.channels || [], [analyticsQuery.data]);
  const funnelColors = useMemo(
    () => ({
      new: chartColors.indigoPrimary,
      contacted: chartColors.skyBlue,
      qualified: chartColors.peach,
      converted: chartColors.accentGreen,
      lost: chartColors.muted,
    }),
    [chartColors]
  );

  const totalFunnelLeads = useMemo(
    () => funnel.reduce((sum, item) => sum + (Number(item.count) || 0), 0),
    [funnel]
  );

  const funnelChartData = useMemo(
    () =>
      funnel.map((item) => ({
        status: item.status,
        label: STATUS_META[item.status]?.label || item.status,
        count: Number(item.count) || 0,
        share:
          totalFunnelLeads > 0
            ? Number((((Number(item.count) || 0) / totalFunnelLeads) * 100).toFixed(1))
            : 0,
        color: funnelColors[item.status] || chartColors.indigoPrimary,
      })),
    [funnel, totalFunnelLeads, funnelColors, chartColors]
  );

  const summary = useMemo(() => {
    const totalConverted = channels.reduce((sum, c) => sum + (Number(c.converted) || 0), 0);
    const totalVolume = channels.reduce((sum, c) => sum + (Number(c.volume) || 0), 0);
    const overallConversion =
      totalVolume > 0 ? Number(((totalConverted / totalVolume) * 100).toFixed(1)) : 0;

    const topChannel = [...channels]
      .filter((c) => c.volume > 0)
      .sort((a, b) => b.conversionRate - a.conversionRate)[0];

    const contactHoursList = channels
      .map((c) => Number(c.avg_contact_hours))
      .filter((v) => v > 0);
    const avgContactHours =
      contactHoursList.length > 0
        ? Number(
            (contactHoursList.reduce((a, b) => a + b, 0) / contactHoursList.length).toFixed(1)
          )
        : 0;

    return { overallConversion, topChannel, avgContactHours };
  }, [channels]);

  const reducedMotion = prefersReducedMotion();

  return (
    <div className="space-y-5">
      {analyticsQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50/95 border border-rose-200 px-4 py-3 text-xs text-rose-700"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Unable to load analytics data.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => analyticsQuery.refetch()}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {/* Top Summary Metrics */}
      {analyticsQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="space-y-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-7 w-24" />
            </Card>
          ))}
        </div>
      ) : (
        <section
          aria-label="Analytics Summary"
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          <Card hover className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted">Overall Conversion</p>
              <p className="text-2xl font-extrabold text-ink mt-1">
                {summary.overallConversion}%
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#EAF8E8] text-[#2D7A2A] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" aria-hidden="true" />
            </div>
          </Card>

          <Card hover className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted">Top Converting Channel</p>
              <p className="text-lg font-extrabold text-ink mt-1 truncate">
                {summary.topChannel
                  ? `${summary.topChannel.name} (${summary.topChannel.conversionRate}%)`
                  : '—'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#EEF0FF] text-indigoPrimary flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" aria-hidden="true" />
            </div>
          </Card>

          <Card hover className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted">Avg Time to Contact</p>
              <p className="text-2xl font-extrabold text-ink mt-1">
                {summary.avgContactHours > 0 ? `${summary.avgContactHours}h` : '—'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#E7F4FE] text-[#1D6FA5] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
          </Card>
        </section>
      )}

      {/* Pipeline Funnel Chart */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-ink tracking-tight">Pipeline Funnel</h2>
            <p className="text-xs text-muted">
              Current distribution of leads across each qualification stage
            </p>
          </div>
          <Badge tone="indigo">{totalFunnelLeads.toLocaleString()} total</Badge>
        </div>

        {analyticsQuery.isLoading ? (
          <Skeleton className="h-[240px] w-full rounded-2xl" />
        ) : totalFunnelLeads === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No funnel data yet"
            description="Capture leads to visualize conversion progression across stages."
            className="py-8"
          />
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={funnelChartData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                barSize={22}
              >
                <CartesianGrid
                  horizontal={false}
                  stroke={chartColors.trackGrey}
                  strokeDasharray="4 4"
                />
                <XAxis
                  type="number"
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  tick={{ fill: chartColors.muted, fontSize: 11, fontWeight: 600 }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  width={84}
                  tick={{ fill: chartColors.ink, fontSize: 12, fontWeight: 700 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(185, 189, 247, 0.14)', radius: 10 }}
                  content={<FunnelTooltip />}
                />
                <Bar
                  dataKey="count"
                  radius={[0, 10, 10, 0]}
                  isAnimationActive={!reducedMotion}
                  animationDuration={450}
                >
                  {funnelChartData.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Channel Performance Table */}
      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-trackGrey/70">
          <h2 className="text-base font-extrabold text-ink tracking-tight">Channel Performance</h2>
          <p className="text-xs text-muted">
            Volume, qualification, conversion percentage, and average response speed by source
          </p>
        </div>

        {analyticsQuery.isLoading ? (
          <div className="p-5 space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        ) : channels.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No channel performance data"
            description="Create a lead source and capture leads to compare channel ROI."
            className="py-10"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[640px]">
              <thead>
                <tr className="bg-surface/60 border-b border-trackGrey/80 text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-3 pl-5 pr-3 font-bold">Channel</th>
                  <th className="py-3 px-3 font-bold">Volume</th>
                  <th className="py-3 px-3 font-bold">Qualified</th>
                  <th className="py-3 px-3 font-bold">Converted</th>
                  <th className="py-3 px-3 font-bold">Conversion %</th>
                  <th className="py-3 pl-3 pr-5 text-right font-bold">Avg Time to Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-trackGrey/55">
                {channels.map((ch) => (
                  <tr key={ch.id} className="hover:bg-surface/60 transition-colors">
                    <td className="py-3 pl-5 pr-3">
                      <p className="font-bold text-ink">{ch.name}</p>
                      <p className="text-[11px] text-muted uppercase">{ch.type}</p>
                    </td>
                    <td className="py-3 px-3 font-bold text-ink">
                      {Number(ch.volume).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-semibold text-amber-700">{ch.qualified}</td>
                    <td className="py-3 px-3 font-semibold text-emerald-700">{ch.converted}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-20 h-2 rounded-full bg-trackGrey overflow-hidden">
                          <div
                            className="h-full rounded-full bg-accentGreen"
                            style={{ width: `${Math.min(100, Number(ch.conversionRate) || 0)}%` }}
                          />
                        </div>
                        <span className="font-bold text-ink">{ch.conversionRate}%</span>
                      </div>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-semibold text-muted">
                      {Number(ch.avg_contact_hours) > 0 ? `${ch.avg_contact_hours}h` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Goals, Team Leaderboard & ROI */}
      {goalsEnabled && goalsQuery.data && (
        <div className="space-y-4">
          <Surface3D elevation={2} className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-extrabold text-ink tracking-tight">
                    Monthly Quota &amp; Pipeline ROI ({goalsQuery.data.monthKey})
                  </h2>
                  <p className="text-xs text-muted">
                    Track monthly lead &amp; conversion pacing toward team and personal goals.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="month"
                  aria-label="Select goal month"
                  value={monthKey}
                  onChange={(e) => setMonthKey(e.target.value)}
                  className="bg-surface border border-trackGrey rounded-xl px-3 py-1.5 text-xs font-semibold text-ink"
                />
                <Badge tone="green">
                  Est. Revenue: ${Number(goalsQuery.data.teamGoal?.estimatedRevenue || 0).toLocaleString()}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-surface/80 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-muted">Team Lead Capture Quota</span>
                  <span className="text-indigoPrimary">
                    {goalsQuery.data.teamGoal.leadsActual} / {goalsQuery.data.teamGoal.leadsTarget}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-trackGrey overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigoPrimary transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (goalsQuery.data.teamGoal.leadsActual /
                            Math.max(1, goalsQuery.data.teamGoal.leadsTarget)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-surface/80 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-muted">Team Conversions Quota</span>
                  <span className="text-emerald-600">
                    {goalsQuery.data.teamGoal.conversionsActual} /{' '}
                    {goalsQuery.data.teamGoal.conversionsTarget}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-trackGrey overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accentGreen transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (goalsQuery.data.teamGoal.conversionsActual /
                            Math.max(1, goalsQuery.data.teamGoal.conversionsTarget)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {goalsQuery.data.myProgress ? (
                <div className="rounded-2xl bg-indigoPrimary/10 border border-indigoPrimary/20 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigoPrimary">
                      Your Monthly Rank
                    </p>
                    <p className="text-xl font-extrabold text-ink mt-0.5">
                      #{goalsQuery.data.myProgress.rank} of {goalsQuery.data.myProgress.totalReps}
                    </p>
                    <p className="text-[11px] text-muted">
                      {goalsQuery.data.myProgress.convertedCount} won ·{' '}
                      {goalsQuery.data.myProgress.leadsCount} assigned
                    </p>
                  </div>
                  <DollarSign className="w-7 h-7 text-indigoPrimary opacity-80" aria-hidden="true" />
                </div>
              ) : null}
            </div>

            {canManageGoals && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveGoalMutation.mutate();
                }}
                className="flex flex-wrap items-end gap-3 pt-2 border-t border-trackGrey/60"
              >
                <Input
                  id="goal-leads-target"
                  label="Team Leads Target"
                  type="number"
                  min={1}
                  value={teamLeadsTarget}
                  onChange={(e) => setTeamLeadsTarget(e.target.value)}
                />
                <Input
                  id="goal-conv-target"
                  label="Team Conversions Target"
                  type="number"
                  min={1}
                  value={teamConvTarget}
                  onChange={(e) => setTeamConvTarget(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={saveGoalMutation.isPending}>
                  {saveGoalMutation.isPending ? 'Saving...' : 'Update Team Quota'}
                </Button>
              </form>
            )}
          </Surface3D>

          {goalsQuery.data.leaderboard?.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="px-5 py-4 border-b border-trackGrey/70 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-ink">Sales Rep Leaderboard</h3>
                <Badge tone="indigo">{goalsQuery.data.leaderboard.length} active reps</Badge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-surface/60 border-b border-trackGrey/80 text-[11px] uppercase tracking-wider text-muted">
                      <th className="py-3 pl-5 pr-3 font-bold">Rank</th>
                      <th className="py-3 px-3 font-bold">Rep</th>
                      <th className="py-3 px-3 font-bold">Leads</th>
                      <th className="py-3 px-3 font-bold">Converted</th>
                      <th className="py-3 px-3 font-bold">Win %</th>
                      <th className="py-3 pl-3 pr-5 text-right font-bold">Est. Pipeline ROI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-trackGrey/55">
                    {goalsQuery.data.leaderboard.map((rep) => (
                      <tr key={rep.userId} className="hover:bg-surface/60">
                        <td className="py-3 pl-5 pr-3 font-extrabold text-indigoPrimary">
                          #{rep.rank}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <Avatar name={rep.name} src={rep.avatar_url} size="sm" />
                            <span className="font-bold text-ink">{rep.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-ink">{rep.leadsCount}</td>
                        <td className="py-3 px-3 font-bold text-emerald-700">{rep.convertedCount}</td>
                        <td className="py-3 px-3 font-semibold text-ink">{rep.conversionRate}%</td>
                        <td className="py-3 pl-3 pr-5 text-right font-bold text-ink">
                          ${Number(rep.estimatedRevenue || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
