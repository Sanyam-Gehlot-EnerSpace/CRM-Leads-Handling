/**
 * FILE: client/src/components/leads/LeadsTable.jsx
 * PURPOSE (plain English): Displays the searchable, sortable table of leads with multi-row checkboxes for bulk stage/owner updates, live SSE row highlighting, and pagination controls.
 * TECHNICAL NOTES: Memoized with `React.memo`. Uses `Set` lookups for O(1) checkbox checks and stops click propagation on interactive cells so row clicks cleanly open `LeadDrawer`.
 */

import { memo, useMemo, useState } from 'react';
import { format, isValid } from 'date-fns';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  GitMerge,
  Inbox,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { Avatar, Button, Card, EmptyState, ScoreBadge, Skeleton, SlaBadge, StatusBadge } from '../ui/index.js';
import { STATUS_META } from '../../styles/tokens.js';

const STATUS_KEYS = Object.keys(STATUS_META);

/**
 * Formats a lead timestamp cleanly into a short date string.
 * What: Parses ISO date string and formats as `MMM d, yyyy`.
 * Why: Prevents formatting exceptions if a date is missing.
 * Returns: Formatted date label.
 */
function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isValid(d) ? format(d, 'MMM d, yyyy') : '—';
}

/**
 * Sortable table column header button.
 * What: Renders column label with active ascending/descending indicator icon.
 * Why: Makes column sorting accessible via mouse and keyboard.
 * Returns: Button JSX element.
 */
function SortHeader({ label, activeDir, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 py-1.5 sm:py-0 text-[11px] font-bold uppercase tracking-wider text-muted hover:text-indigoPrimary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary rounded"
    >
      <span>{label}</span>
      {activeDir === 'asc' ? (
        <ArrowUp className="w-3 h-3 text-indigoPrimary" aria-hidden="true" />
      ) : activeDir === 'desc' ? (
        <ArrowDown className="w-3 h-3 text-indigoPrimary" aria-hidden="true" />
      ) : (
        <ArrowUpDown className="w-3 h-3 opacity-50" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Paginated Leads data table with bulk actions and sortable headers.
 * What: Renders lead rows, selection state, bulk status/assignee toolbar, and page controls.
 * Why: Core daily-use directory view for sales teams in Phase 8A.
 * Returns: Memoized Card JSX element.
 */
export const LeadsTable = memo(function LeadsTable({
  leads = [],
  pagination = { page: 1, limit: 20, total: 0, totalPages: 1 },
  sort = 'newest',
  onSortChange,
  onPageChange,
  onSelectLead,
  users = [],
  canBulk = true,
  onBulkUpdate,
  bulkPending = false,
  latestHighlightId = null,
  isLoading = false,
  isFetching = false,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkAssignee, setBulkAssignee] = useState('');

  const pageIds = useMemo(() => leads.map((l) => l.id), [leads]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const activeSelectedIds = useMemo(
    () => pageIds.filter((id) => selectedSet.has(id)),
    [pageIds, selectedSet]
  );

  const allOnPageSelected = pageIds.length > 0 && activeSelectedIds.length === pageIds.length;

  const toggleAll = () => {
    if (allOnPageSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pageIds);
    }
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyBulk = async () => {
    if (activeSelectedIds.length === 0) return;
    const payload = { leadIds: activeSelectedIds };
    if (bulkStatus) payload.status = bulkStatus;
    if (bulkAssignee) {
      payload.assigned_to = bulkAssignee === 'unassigned' ? null : bulkAssignee;
    }
    if (!payload.status && payload.assigned_to === undefined) return;

    await onBulkUpdate(payload);
    setSelectedIds([]);
    setBulkStatus('');
    setBulkAssignee('');
  };

  const handleToggleNameSort = () => {
    onSortChange(sort === 'name_asc' ? 'name_desc' : 'name_asc');
  };

  const handleToggleDateSort = () => {
    onSortChange(sort === 'newest' ? 'oldest' : 'newest');
  };

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <Card className="p-0 overflow-hidden">
      {/* Bulk Action Bar */}
      {canBulk && activeSelectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Bulk lead actions"
          className="px-4 py-3 bg-indigoPrimary/8 border-b border-lavender/60 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-indigoPrimary">
            <CheckSquare className="w-4 h-4" aria-hidden="true" />
            <span>{activeSelectedIds.length} selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk change status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="bg-white border border-trackGrey rounded-full px-3 py-1.5 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30"
            >
              <option value="">Set status...</option>
              {STATUS_KEYS.map((key) => (
                <option key={key} value={key}>
                  {STATUS_META[key].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Bulk assign owner"
              value={bulkAssignee}
              onChange={(e) => setBulkAssignee(e.target.value)}
              className="bg-white border border-trackGrey rounded-full px-3 py-1.5 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30"
            >
              <option value="">Assign to...</option>
              <option value="unassigned">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>

            <Button
              size="sm"
              disabled={bulkPending || (!bulkStatus && !bulkAssignee)}
              onClick={handleApplyBulk}
            >
              {bulkPending ? 'Applying...' : 'Apply'}
            </Button>

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              aria-label="Clear selection"
              className="p-1.5 rounded-full text-muted hover:text-ink hover:bg-white/80 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="p-5 space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full rounded-2xl" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No matching leads found"
          description="Try broadening your search term or clearing active filters."
          className="py-12"
        />
      ) : (
        <div
          className={clsx(
            'overflow-x-auto transition-opacity duration-150',
            isFetching ? 'opacity-75' : 'opacity-100'
          )}
        >
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-trackGrey/80 bg-surface/60">
                {canBulk && (
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all leads on page"
                      checked={allOnPageSelected}
                      onChange={toggleAll}
                      className="rounded border-trackGrey text-indigoPrimary focus:ring-indigoPrimary"
                    />
                  </th>
                )}
                <th className="py-3 px-3">
                  <SortHeader
                    label="Lead"
                    activeDir={sort === 'name_asc' ? 'asc' : sort === 'name_desc' ? 'desc' : null}
                    onClick={handleToggleNameSort}
                  />
                </th>
                <th className="py-3 px-3 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Contact
                </th>
                <th className="py-3 px-3 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Source
                </th>
                <th className="py-3 px-3 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Status
                </th>
                <th className="py-3 px-3 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Score
                </th>
                <th className="py-3 px-3 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Assignee
                </th>
                <th className="py-3 pl-3 pr-5 text-right">
                  <SortHeader
                    label="Submitted"
                    activeDir={sort === 'oldest' ? 'asc' : sort === 'newest' ? 'desc' : null}
                    onClick={handleToggleDateSort}
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-trackGrey/55 text-xs">
              {leads.map((lead) => {
                const isSelected = selectedSet.has(lead.id);
                const isHighlighted = Boolean(latestHighlightId && lead.id === latestHighlightId);
                return (
                  <tr
                    key={lead.id}
                    onClick={() => onSelectLead(lead.id)}
                    className={clsx(
                      'cursor-pointer transition-colors hover:bg-surface/75',
                      isSelected && 'bg-indigoPrimary/[0.04]',
                      isHighlighted && 'bg-accentGreen/15'
                    )}
                  >
                    {canBulk && (
                      <td
                        className="py-3 pl-4 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${lead.full_name}`}
                          checked={isSelected}
                          onChange={() => toggleOne(lead.id)}
                          className="rounded border-trackGrey text-indigoPrimary focus:ring-indigoPrimary"
                        />
                      </td>
                    )}

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={lead.full_name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-ink truncate max-w-[180px]">
                              {lead.full_name}
                            </span>
                            {Number(lead.merged_count) > 0 && (
                              <span
                                title={`Merged ${lead.merged_count} duplicate submission(s)`}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-lavender/35 text-indigoPrimary text-[10px] font-bold shrink-0"
                              >
                                <GitMerge className="w-2.5 h-2.5" aria-hidden="true" />
                                {lead.merged_count}
                              </span>
                            )}
                          </div>
                          {lead.message && (
                            <p className="text-[11px] text-muted truncate max-w-[220px]">
                              {lead.message}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="space-y-0.5">
                        <p className="font-medium text-ink truncate max-w-[190px]">
                          {lead.email || '—'}
                        </p>
                        <p className="text-[11px] text-muted">
                          {lead.phone_e164 || lead.phone_raw || '—'}
                        </p>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <p className="font-semibold text-ink">{lead.source_name || 'Direct'}</p>
                      {lead.campaign && (
                        <p className="text-[11px] text-muted truncate max-w-[140px]">
                          {lead.campaign}
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <StatusBadge status={lead.status} />
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex flex-col items-start gap-1">
                        <ScoreBadge
                          score={lead.score ?? 0}
                          temperature={lead.temperature || 'cold'}
                          breakdown={lead.score_breakdown}
                        />
                        <SlaBadge
                          slaDueAt={lead.sla_due_at}
                          firstContactedAt={lead.first_contacted_at}
                          slaBreached={lead.sla_breached}
                          createdAt={lead.submitted_at || lead.created_at}
                        />
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={lead.assignee_name || 'Unassigned'}
                          src={lead.assignee_avatar}
                          size="sm"
                          className="w-6 h-6 text-[10px]"
                        />
                        <span className="font-medium text-ink truncate max-w-[120px]">
                          {lead.assignee_name || 'Unassigned'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 pl-3 pr-5 text-right font-medium text-muted whitespace-nowrap">
                      {formatShortDate(lead.submitted_at || lead.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {!isLoading && pagination.total > 0 && (
        <div className="px-4 py-3 border-t border-trackGrey/70 bg-white/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-muted font-medium">
            Showing <span className="font-bold text-ink">{startItem}</span>–
            <span className="font-bold text-ink">{endItem}</span> of{' '}
            <span className="font-bold text-ink">{pagination.total.toLocaleString()}</span>
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Prev
            </Button>

            <span className="px-2 font-bold text-ink">
              {pagination.page} / {pagination.totalPages}
            </span>

            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              aria-label="Next page"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
});
