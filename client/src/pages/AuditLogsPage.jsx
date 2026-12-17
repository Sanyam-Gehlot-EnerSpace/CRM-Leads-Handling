/**
 * FILE: client/src/pages/AuditLogsPage.jsx
 * PURPOSE (plain English): Admin-only security & activity trail showing every lead capture, duplicate merge, stage change, assignment, and note across the workspace.
 * TECHNICAL NOTES: Queries `GET /api/audit-logs` with pagination and activity-type filtering. Protected by `PERMISSIONS.AUDIT_READ`.
 */

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, isValid } from 'date-fns';
import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { Badge, Button, Card, EmptyState, Skeleton } from '../components/ui/index.js';

const ACTIVITY_TYPES = [
  { value: '', label: 'All Events' },
  { value: 'created', label: 'Created' },
  { value: 'merged', label: 'Merged' },
  { value: 'status_changed', label: 'Status Changed' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'note_added', label: 'Note Added' },
  { value: 'imported', label: 'Imported' },
];

/**
 * Formats an audit log timestamp safely.
 * What: Converts ISO string into `MMM d, yyyy · h:mm a`.
 * Why: Prevents rendering errors on unexpected timestamp strings.
 * Returns: Formatted timestamp string.
 */
function formatAuditDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isValid(d) ? format(d, 'MMM d, yyyy · h:mm a') : '—';
}

/**
 * Admin-only Audit Logs viewer page.
 * What: Displays paginated `lead_activities` rows with actor, lead, event badge, and metadata summary.
 * Why: Gives administrators full traceability over CRM actions.
 * Returns: Audit Logs page JSX.
 */
export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');

  const logsQuery = useQuery({
    queryKey: ['audit-logs', page, type],
    queryFn: () =>
      apiFetch(`/audit-logs?page=${page}&limit=25${type ? `&type=${encodeURIComponent(type)}` : ''}`),
  });

  const logs = logsQuery.data?.logs || [];
  const pagination = logsQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-indigoPrimary/10 text-indigoPrimary flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-ink">Workspace Audit Trail</h2>
            <p className="text-xs text-muted">
              {pagination.total.toLocaleString()} recorded security &amp; lead events
            </p>
          </div>
        </div>

        <select
          aria-label="Filter audit events by type"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          className="bg-surface border border-trackGrey rounded-full px-3.5 py-1.5 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30"
        >
          {ACTIVITY_TYPES.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </Card>

      <Card className="p-0 overflow-hidden">
        {logsQuery.isLoading ? (
          <div className="p-5 space-y-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-2xl" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No audit logs found"
            description="Try selecting a different event filter."
          />
        ) : (
          <div className="divide-y divide-trackGrey/60">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={entry.type === 'merged' ? 'peach' : 'indigo'}>{entry.type}</Badge>
                    <span className="text-sm font-bold text-ink truncate">
                      {entry.lead_name || 'Deleted Lead'}
                    </span>
                    {entry.lead_email && (
                      <span className="text-xs text-muted truncate">({entry.lead_email})</span>
                    )}
                  </div>
                  <p className="text-xs text-muted truncate">
                    Actor: {entry.actor_name ? `${entry.actor_name} (${entry.actor_role})` : 'System / Webhook'}
                    {entry.meta && Object.keys(entry.meta).length > 0
                      ? ` · ${JSON.stringify(entry.meta)}`
                      : ''}
                  </p>
                </div>
                <span className="text-xs font-medium text-muted shrink-0">
                  {formatAuditDate(entry.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="px-5 py-3 border-t border-trackGrey/60 flex items-center justify-between text-xs text-muted">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
