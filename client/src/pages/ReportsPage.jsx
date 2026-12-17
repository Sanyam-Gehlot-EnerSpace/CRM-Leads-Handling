/**
 * FILE: client/src/pages/ReportsPage.jsx
 * PURPOSE (plain English): Lets Managers and Admins build custom grouped CRM reports, preview live metrics, download CSV spreadsheets or branded PDF documents, and trigger scheduled digests.
 * TECHNICAL NOTES: Validates date ranges with `validateFilterDateRange`, hits `/api/reports/preview`, `/api/reports/export.csv`, `/api/reports/export.pdf`, and `/api/reports/schedules`.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Download, FileSpreadsheet, FileText, Play, Plus, Trash2 } from 'lucide-react';
import { apiFetch, downloadReportFile } from '../api/client.js';
import { validateFilterDateRange } from '../validators/schemas.js';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Skeleton,
  Surface3D,
  useToast,
} from '../components/ui/index.js';

const ALL_METRICS = [
  { key: 'leads', label: 'Lead Volume' },
  { key: 'converted', label: 'Converted' },
  { key: 'conversionRate', label: 'Conversion %' },
  { key: 'avgScore', label: 'Avg Score' },
  { key: 'avgResponseMins', label: 'Avg Resp (min)' },
];

/**
 * Custom Reports Builder & Scheduled Digests page.
 * What: Interactive configuration toolbar, tabular preview, CSV/PDF download buttons, and saved schedule runner.
 * Why: Eliminates manual spreadsheet cleanup for stakeholder reporting.
 * Returns: ReportsPage JSX.
 */
export function ReportsPage() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  const [title, setTitle] = useState('Monthly Pipeline Executive Summary');
  const [groupBy, setGroupBy] = useState('source');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [metrics, setMetrics] = useState(['leads', 'converted', 'conversionRate', 'avgScore', 'avgResponseMins']);
  const [frequency, setFrequency] = useState('weekly');
  const [downloading, setDownloading] = useState('');

  const dateError = validateFilterDateRange(from, to);

  const reportConfig = {
    title: title.trim() || 'LeadPulse Performance Report',
    groupBy,
    from,
    to,
    metrics,
  };

  const previewQuery = useQuery({
    queryKey: ['reports', 'preview', groupBy, from, to, metrics.join(',')],
    queryFn: () =>
      apiFetch('/reports/preview', {
        method: 'POST',
        body: JSON.stringify(reportConfig),
      }),
    enabled: !dateError && metrics.length > 0,
  });

  const schedulesQuery = useQuery({
    queryKey: ['reports', 'schedules'],
    queryFn: () => apiFetch('/reports/schedules'),
  });

  const saveScheduleMutation = useMutation({
    mutationFn: () =>
      apiFetch('/reports/schedules', {
        method: 'POST',
        body: JSON.stringify({
          name: title.trim() || 'Scheduled Pipeline Digest',
          frequency,
          config: reportConfig,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'schedules'] });
      addToast({ title: 'Report schedule saved', tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Could not save schedule', description: err.message, tone: 'error' });
    },
  });

  const runScheduleMutation = useMutation({
    mutationFn: (id) => apiFetch(`/reports/schedules/${id}/run`, { method: 'POST' }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'schedules'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      addToast({
        title: `Executed "${res.schedule?.name || 'schedule'}"`,
        description: 'Notification dispatched to your inbox.',
        tone: 'success',
      });
    },
  });

  const deleteScheduleMutation = useMutation({
    mutationFn: (id) => apiFetch(`/reports/schedules/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reports', 'schedules'] }),
  });

  const toggleMetric = (key) => {
    setMetrics((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((m) => m !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const handleDownload = async (format) => {
    if (dateError) return;
    setDownloading(format);
    try {
      const ext = format === 'pdf' ? 'pdf' : 'csv';
      await downloadReportFile(
        `/reports/export.${ext}`,
        reportConfig,
        `leadpulse-report-${new Date().toISOString().slice(0, 10)}.${ext}`
      );
      addToast({ title: `${ext.toUpperCase()} report downloaded`, tone: 'success' });
    } catch (err) {
      addToast({ title: 'Download failed', description: err.message, tone: 'error' });
    } finally {
      setDownloading('');
    }
  };

  const rows = previewQuery.data?.rows || [];
  const totals = previewQuery.data?.totals || {};
  const schedules = schedulesQuery.data?.schedules || [];

  return (
    <div className="space-y-5">
      {/* Builder Configuration Card */}
      <Surface3D elevation={2} className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink tracking-tight">Reports Builder</h2>
            <p className="text-xs text-muted">
              Slice leads by channel, rep, stage, score tier, or month — export cleanly to CSV or branded PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={Boolean(dateError) || downloading === 'csv'}
              onClick={() => handleDownload('csv')}
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              {downloading === 'csv' ? 'Exporting...' : 'Download CSV'}
            </Button>
            <Button
              size="sm"
              disabled={Boolean(dateError) || downloading === 'pdf'}
              onClick={() => handleDownload('pdf')}
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              {downloading === 'pdf' ? 'Rendering...' : 'Download PDF'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Input
            id="rep-title"
            label="Report Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <Select
            id="rep-groupby"
            label="Group By Dimension"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
          >
            <option value="source">Acquisition Source</option>
            <option value="status">Pipeline Stage</option>
            <option value="assignee">Sales Rep</option>
            <option value="temperature">Temperature Tier</option>
            <option value="month">Month (YYYY-MM)</option>
          </Select>

          <Input
            id="rep-from"
            label="From Date (Optional)"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />

          <Input
            id="rep-to"
            label="To Date (Optional)"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>

        {dateError && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {dateError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-trackGrey/60">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Columns:
            </span>
            {ALL_METRICS.map((m) => (
              <label key={m.key} className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={metrics.includes(m.key)}
                  onChange={() => toggleMetric(m.key)}
                />
                {m.label}
              </label>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Digest frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="bg-surface border border-trackGrey rounded-xl px-2.5 py-1.5 text-xs font-semibold text-ink"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <Button
              variant="secondary"
              size="sm"
              disabled={saveScheduleMutation.isPending}
              onClick={() => saveScheduleMutation.mutate()}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Save Schedule
            </Button>
          </div>
        </div>
      </Surface3D>

      {/* Preview Table */}
      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-trackGrey/70 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-ink">Live Report Preview</h3>
          <div className="flex items-center gap-2">
            <Badge tone="indigo">{totals.leads ?? 0} total leads</Badge>
            <Badge tone="green">{totals.conversionRate ?? 0}% conv</Badge>
          </div>
        </div>

        {previewQuery.isLoading ? (
          <div className="p-5 space-y-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[540px]">
              <thead>
                <tr className="bg-surface/60 border-b border-trackGrey/80 text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-3 pl-5 pr-3 font-bold">Segment ({groupBy})</th>
                  {ALL_METRICS.filter((m) => metrics.includes(m.key)).map((m) => (
                    <th key={m.key} className="py-3 px-3 font-bold text-right">
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-trackGrey/55">
                {rows.map((r) => (
                  <tr key={r.groupLabel} className="hover:bg-surface/60">
                    <td className="py-3 pl-5 pr-3 font-bold text-ink">{r.groupLabel}</td>
                    {ALL_METRICS.filter((m) => metrics.includes(m.key)).map((m) => (
                      <td key={m.key} className="py-3 px-3 text-right font-semibold text-ink">
                        {m.key === 'conversionRate'
                          ? `${r[m.key]}%`
                          : m.key === 'avgResponseMins'
                          ? `${r[m.key]}m`
                          : r[m.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Scheduled Reports */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-ink uppercase tracking-wider">
            Saved Scheduled Digests ({schedules.length})
          </h3>
        </div>

        {schedules.length === 0 ? (
          <p className="text-xs text-muted">
            No saved report schedules yet. Click &ldquo;Save Schedule&rdquo; above to create a recurring digest.
          </p>
        ) : (
          <div className="space-y-2">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface/80 px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-ink">{sch.name}</span>
                    <Badge tone="indigo">{sch.frequency}</Badge>
                  </div>
                  <p className="text-muted text-[11px] mt-0.5">
                    {sch.last_run_at
                      ? `Last ran ${new Date(sch.last_run_at).toLocaleString()}`
                      : 'Never run yet'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={runScheduleMutation.isPending}
                    onClick={() => runScheduleMutation.mutate(sch.id)}
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Run Stub Now
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete schedule ${sch.name}`}
                    onClick={() => deleteScheduleMutation.mutate(sch.id)}
                    className="text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
