/**
 * FILE: client/src/pages/ImportPage.jsx
 * PURPOSE (plain English): Lets team members drag-and-drop CSV spreadsheets or paste/upload JSON arrays to import leads in bulk, preview column mappings before saving, see live progress and per-row error reports, and review past import jobs.
 * TECHNICAL NOTES: Calls `POST /api/import/csv/preview`, `POST /api/import/csv`, `POST /api/import/json`, and `GET /api/import/jobs` via `apiFetch`.
 */

import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isValid } from 'date-fns';
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  FileSpreadsheet,
  UploadCloud,
} from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '../api/client.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Segmented,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui/index.js';

const MODE_OPTIONS = [
  { value: 'csv', label: 'CSV Upload' },
  { value: 'json', label: 'JSON Import' },
];

const MAPPING_FIELDS = [
  { key: 'full_name', label: 'Full Name *' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'message', label: 'Inquiry / Message' },
  { key: 'campaign', label: 'Campaign' },
  { key: 'utm_source', label: 'UTM Source' },
];

const SAMPLE_JSON = JSON.stringify(
  [
    {
      full_name: 'Elena Rostova',
      email: 'elena.rostova@example.com',
      phone: '+14155550191',
      message: 'Interested in enterprise onboarding',
      campaign: 'Q4 Partner List',
    },
  ],
  null,
  2
);

/**
 * Formats an import job timestamp safely.
 * What: Parses ISO string into `MMM d, h:mm a`.
 * Why: Prevents date formatting crashes in job history.
 * Returns: Formatted string.
 */
function formatJobTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isValid(d) ? format(d, 'MMM d, h:mm a') : '—';
}

/**
 * Phase 8B Bulk Import page.
 * What: Provides CSV drag-and-drop with column-mapping preview, JSON batch import, job result + error report, and recent import job history.
 * Why: Gives ops/marketing teams a safe, self-service bulk ingestion flow with automatic deduplication.
 * Returns: Import page JSX.
 */
export function ImportPage() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const fileInputRef = useRef(null);

  const [mode, setMode] = useState('csv');
  const [sourceId, setSourceId] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // CSV preview & mapping state
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [columnMapping, setColumnMapping] = useState({});

  // JSON import state
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');

  // Latest completed job summary
  const [lastJob, setLastJob] = useState(null);

  const sourcesQuery = useQuery({
    queryKey: ['sources'],
    queryFn: () => apiFetch('/sources'),
    staleTime: 60_000,
  });

  const jobsQuery = useQuery({
    queryKey: ['import', 'jobs'],
    queryFn: () => apiFetch('/import/jobs'),
  });

  const previewMutation = useMutation({
    mutationFn: (file) => {
      const formData = new FormData();
      formData.append('file', file);
      return apiFetch('/import/csv/preview', { method: 'POST', body: formData });
    },
    onSuccess: (data) => {
      setPreview(data);
      setColumnMapping(data.suggestedMapping || {});
      setLastJob(null);
    },
    onError: (err) => {
      setPreview(null);
      addToast({
        title: 'CSV preview failed',
        description: err.message || 'Check that the file is a valid UTF-8 CSV',
        tone: 'error',
      });
    },
  });

  const csvImportMutation = useMutation({
    mutationFn: () => {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('columnMapping', JSON.stringify(columnMapping));
      if (sourceId) formData.append('sourceId', sourceId);
      return apiFetch('/import/csv', { method: 'POST', body: formData });
    },
    onSuccess: (res) => {
      setLastJob(res.job);
      setPreview(null);
      setSelectedFile(null);
      queryClient.invalidateQueries({ queryKey: ['import', 'jobs'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      addToast({
        title: `Imported ${res.job.created} created, ${res.job.merged} merged`,
        tone: res.job.failed > 0 ? 'info' : 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'CSV import failed',
        description: err.message || 'Unable to import CSV rows',
        tone: 'error',
      });
    },
  });

  const jsonImportMutation = useMutation({
    mutationFn: (leads) =>
      apiFetch('/import/json', {
        method: 'POST',
        body: JSON.stringify({ leads, sourceId: sourceId || undefined }),
      }),
    onSuccess: (res) => {
      setLastJob(res.job);
      setJsonText('');
      setJsonError('');
      queryClient.invalidateQueries({ queryKey: ['import', 'jobs'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      addToast({
        title: `JSON import complete (${res.job.created} created, ${res.job.merged} merged)`,
        tone: res.job.failed > 0 ? 'info' : 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'JSON import failed',
        description: err.message || 'Check payload format',
        tone: 'error',
      });
    },
  });

  const handleFileChosen = useCallback(
    (file) => {
      if (!file) return;
      if (mode === 'json' || file.name.toLowerCase().endsWith('.json')) {
        setMode('json');
        const reader = new FileReader();
        reader.onload = () => setJsonText(String(reader.result || ''));
        reader.readAsText(file);
        return;
      }
      setSelectedFile(file);
      previewMutation.mutate(file);
    },
    [mode, previewMutation]
  );

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileChosen(file);
  };

  const handleJsonSubmit = (e) => {
    e.preventDefault();
    setJsonError('');
    try {
      const parsed = JSON.parse(jsonText);
      const leads = Array.isArray(parsed) ? parsed : parsed?.leads;
      if (!Array.isArray(leads) || leads.length === 0) {
        setJsonError('Provide a non-empty JSON array of lead objects (or { "leads": [...] }).');
        return;
      }
      jsonImportMutation.mutate(leads);
    } catch {
      setJsonError('Invalid JSON syntax. Please check commas, quotes, and brackets.');
    }
  };

  const sources = sourcesQuery.data?.sources || [];
  const jobs = jobsQuery.data?.jobs || [];
  const isImporting = csvImportMutation.isPending || jsonImportMutation.isPending;

  return (
    <div className="space-y-5">
      {/* Top Controls */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-4">
        <Segmented options={MODE_OPTIONS} value={mode} onChange={setMode} />

        <div className="w-full sm:w-64">
          <Select
            id="import-source"
            aria-label="Attribution source"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
          >
            <option value="">Default Import Source</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {/* CSV Upload & Column Mapping Preview */}
      {mode === 'csv' && (
        <Card className="p-5 space-y-5">
          <div
            role="button"
            tabIndex={0}
            aria-label="Drop a CSV file here or press Enter to browse"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={clsx(
              'rounded-panel border-2 border-dashed p-8 text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
              dragActive
                ? 'border-indigoPrimary bg-lavender/20'
                : 'border-trackGrey hover:border-indigoPrimary/60 bg-surface/60'
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv,.json,application/json"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0])}
            />
            <div className="w-12 h-12 mx-auto rounded-2xl bg-white shadow-xs flex items-center justify-center text-indigoPrimary mb-3">
              <UploadCloud className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-extrabold text-ink">
              {selectedFile ? selectedFile.name : 'Drag & drop a CSV file here, or click to browse'}
            </p>
            <p className="mt-1 text-xs text-muted">
              Columns are auto-mapped and previewed before anything is written to PostgreSQL.
            </p>
          </div>

          {previewMutation.isPending && (
            <div className="space-y-2.5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-32 w-full rounded-2xl" />
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-ink">
                    Column Mapping ({preview.totalRows.toLocaleString()} rows detected)
                  </h3>
                  <p className="text-xs text-muted">
                    Verify how your spreadsheet columns map to LeadPulse fields.
                  </p>
                </div>

                <Button onClick={() => csvImportMutation.mutate()} disabled={isImporting}>
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  {csvImportMutation.isPending
                    ? 'Importing...'
                    : `Import ${preview.totalRows.toLocaleString()} Rows`}
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {MAPPING_FIELDS.map((field) => (
                  <Select
                    key={field.key}
                    id={`map-${field.key}`}
                    label={field.label}
                    value={columnMapping[field.key] || ''}
                    onChange={(e) =>
                      setColumnMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                  >
                    <option value="">— Skip field —</option>
                    {preview.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </Select>
                ))}
              </div>

              {preview.previewRows?.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-trackGrey/80">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-surface/80 border-b border-trackGrey/80">
                      <tr>
                        {preview.headers.map((h) => (
                          <th key={h} className="px-3 py-2 font-bold text-muted whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-trackGrey/50 bg-white">
                      {preview.previewRows.slice(0, 5).map((row, idx) => (
                        <tr key={idx}>
                          {preview.headers.map((h) => (
                            <td key={h} className="px-3 py-2 text-ink truncate max-w-[180px]">
                              {row[h] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* JSON Paste / Upload */}
      {mode === 'json' && (
        <Card className="p-5">
          <form onSubmit={handleJsonSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-ink">JSON Batch Import</h3>
                <p className="text-xs text-muted">
                  Paste an array of lead objects. Each lead is normalized, deduplicated, and assigned automatically.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setJsonText(SAMPLE_JSON)}
              >
                <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
                Load Sample JSON
              </Button>
            </div>

            <Textarea
              id="json-payload"
              rows={8}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='[{"full_name": "Alex Rivera", "email": "alex@example.com", "phone": "+14155550199"}]'
              error={jsonError}
              className="font-mono text-xs"
            />

            <div className="flex justify-end">
              <Button type="submit" disabled={!jsonText.trim() || isImporting}>
                {jsonImportMutation.isPending ? 'Importing...' : 'Run JSON Import'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Progress / Latest Job Summary + Error Report */}
      {lastJob && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {lastJob.failed > 0 ? (
                <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
              )}
              <h3 className="text-sm font-extrabold text-ink">Import Result Summary</h3>
            </div>
            <Badge tone={lastJob.failed > 0 ? 'peach' : 'green'}>{lastJob.status}</Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-surface p-3 text-center">
              <p className="text-[11px] font-semibold text-muted">Total Rows</p>
              <p className="text-lg font-extrabold text-ink">{lastJob.total}</p>
            </div>
            <div className="rounded-2xl bg-[#EAF8E8] p-3 text-center">
              <p className="text-[11px] font-semibold text-[#2D7A2A]">Created</p>
              <p className="text-lg font-extrabold text-[#2D7A2A]">{lastJob.created}</p>
            </div>
            <div className="rounded-2xl bg-[#EEF0FF] p-3 text-center">
              <p className="text-[11px] font-semibold text-indigoPrimary">Merged</p>
              <p className="text-lg font-extrabold text-indigoPrimary">{lastJob.merged}</p>
            </div>
            <div className="rounded-2xl bg-rose-50 p-3 text-center">
              <p className="text-[11px] font-semibold text-rose-700">Failed</p>
              <p className="text-lg font-extrabold text-rose-700">{lastJob.failed}</p>
            </div>
          </div>

          {Array.isArray(lastJob.errors) && lastJob.errors.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-rose-700 uppercase tracking-wider">
                Per-Row Error Report ({lastJob.errors.length})
              </h4>
              <ul className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
                {lastJob.errors.map((err, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl bg-rose-50/90 border border-rose-200 px-3 py-2 text-rose-800"
                  >
                    <span className="font-bold">Row {err.row}:</span> {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* Recent Import Jobs History */}
      <Card className="p-5 space-y-3.5">
        <h3 className="text-sm font-extrabold text-ink">Recent Import Jobs</h3>
        {jobsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No import history yet"
            description="Completed CSV and JSON import jobs will appear here with row-level counts."
            className="py-6"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-trackGrey/80 text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-2 pr-3 font-bold">Type</th>
                  <th className="py-2 px-3 font-bold">Status</th>
                  <th className="py-2 px-3 font-bold">Total</th>
                  <th className="py-2 px-3 font-bold">Created</th>
                  <th className="py-2 px-3 font-bold">Merged</th>
                  <th className="py-2 px-3 font-bold">Failed</th>
                  <th className="py-2 pl-3 text-right font-bold">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-trackGrey/50">
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2.5 pr-3 font-bold uppercase text-ink">{job.type}</td>
                    <td className="py-2.5 px-3">
                      <Badge tone={job.status === 'completed' ? 'green' : 'peach'}>
                        {job.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-ink">{job.total}</td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700">{job.created}</td>
                    <td className="py-2.5 px-3 font-semibold text-indigoPrimary">{job.merged}</td>
                    <td className="py-2.5 px-3 font-semibold text-rose-600">{job.failed}</td>
                    <td className="py-2.5 pl-3 text-right text-muted">
                      {formatJobTime(job.completed_at || job.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
