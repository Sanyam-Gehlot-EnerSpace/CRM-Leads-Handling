/**
 * FILE: client/src/components/leads/Filters.jsx
 * PURPOSE (plain English): Displays the search bar, Table/Kanban view switcher, filter dropdowns (source, status, assignee, date range, sort order), clear button, and CSV export button at the top of the Leads workspace.
 * TECHNICAL NOTES: Memoized with `React.memo`. Uses existing UI kit (`Card`, `Button`, `Segmented`) and keeps filter controls compact and responsive.
 */

import { memo } from 'react';
import { Download, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Button, Card, Segmented } from '../ui/index.js';
import { STATUS_META } from '../../styles/tokens.js';
import { MIN_DATE_STR, validateFilterDateRange } from '../../validators/schemas.js';

const VIEW_OPTIONS = [
  { value: 'table', label: 'Table' },
  { value: 'kanban', label: 'Kanban' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'score_desc', label: 'Highest score' },
  { value: 'sla_due', label: 'Urgent SLA' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'name_desc', label: 'Name Z–A' },
];

const STATUS_KEYS = Object.keys(STATUS_META);

const compactSelectClass =
  'bg-surface/90 border border-trackGrey/90 rounded-full px-3 py-1.5 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30 focus:border-indigoPrimary transition-colors';

/**
 * Leads workspace toolbar with search, filters, view toggle, and CSV export.
 * What: Controls `view`, `q`, `source`, `status`, `assignee`, `from`, `to`, and `sort` state.
 * Why: Lets sales teams narrow down leads instantly and export the exact filtered set.
 * Returns: Memoized filter Card JSX.
 */
export const Filters = memo(function Filters({
  view = 'table',
  onViewChange,
  search = '',
  onSearchChange,
  filters,
  onFilterChange,
  onResetFilters,
  sources = [],
  tags = [],
  users = [],
  canAssign = true,
  totalCount = 0,
  exporting = false,
  onExportCsv,
}) {
  const hasActiveFilters = Boolean(
    search.trim() ||
      filters.source ||
      filters.status ||
      filters.temperature ||
      filters.tag ||
      filters.assignee ||
      filters.from ||
      filters.to ||
      (filters.sort && filters.sort !== 'newest')
  );
  const dateRangeError = validateFilterDateRange(filters.from, filters.to);

  return (
    <Card className="p-4 space-y-3.5">
      {/* Top row: Search + View Switcher + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, email, phone, or inquiry..."
            aria-label="Search leads"
            className="w-full bg-surface/90 border border-trackGrey rounded-full pl-9 pr-4 py-2 text-xs font-medium text-ink placeholder:text-muted/80 focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30 focus:border-indigoPrimary transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-muted hidden sm:inline">
            {Number(totalCount).toLocaleString()} leads
          </span>

          <Segmented options={VIEW_OPTIONS} value={view} onChange={onViewChange} />

          <Button
            variant="secondary"
            size="sm"
            onClick={onExportCsv}
            disabled={exporting || Boolean(dateRangeError)}
            aria-label="Export filtered leads as CSV"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
          </Button>
        </div>
      </div>

      {/* Filter row: Source, Status, Assignee, Date Range, Sort, Clear */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-trackGrey/60">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted uppercase tracking-wider mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          Filters
        </span>

        <select
          aria-label="Filter by source"
          value={filters.source}
          onChange={(e) => onFilterChange('source', e.target.value)}
          className={compactSelectClass}
        >
          <option value="">All Sources</option>
          {sources.map((src) => (
            <option key={src.id} value={src.key}>
              {src.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) => onFilterChange('status', e.target.value)}
          className={compactSelectClass}
        >
          <option value="">All Statuses</option>
          {STATUS_KEYS.map((key) => (
            <option key={key} value={key}>
              {STATUS_META[key].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by temperature"
          value={filters.temperature || ''}
          onChange={(e) => onFilterChange('temperature', e.target.value)}
          className={compactSelectClass}
        >
          <option value="">All Temperatures</option>
          <option value="hot">Hot Leads (70+)</option>
          <option value="warm">Warm Leads (40–69)</option>
          <option value="cold">Cold Leads (&lt;40)</option>
        </select>

        {tags.length > 0 && (
          <select
            aria-label="Filter by tag"
            value={filters.tag || ''}
            onChange={(e) => onFilterChange('tag', e.target.value)}
            className={compactSelectClass}
          >
            <option value="">All Tags</option>
            {tags.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name} ({t.lead_count ?? 0})
              </option>
            ))}
          </select>
        )}

        {canAssign && (
          <select
            aria-label="Filter by assignee"
            value={filters.assignee}
            onChange={(e) => onFilterChange('assignee', e.target.value)}
            className={compactSelectClass}
          >
            <option value="">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {users.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        )}

        <div className="inline-flex items-center gap-1.5">
          <input
            type="date"
            aria-label="From date"
            min={MIN_DATE_STR}
            max={filters.to || undefined}
            value={filters.from}
            onChange={(e) => onFilterChange('from', e.target.value)}
            className={compactSelectClass}
          />
          <span className="text-[11px] text-muted font-semibold">to</span>
          <input
            type="date"
            aria-label="To date"
            min={filters.from || MIN_DATE_STR}
            value={filters.to}
            onChange={(e) => onFilterChange('to', e.target.value)}
            className={compactSelectClass}
          />
        </div>

        <select
          aria-label="Sort leads"
          value={filters.sort}
          onChange={(e) => onFilterChange('sort', e.target.value)}
          className={compactSelectClass}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={onResetFilters} className="ml-auto">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Clear
          </Button>
        )}
      </div>

      {dateRangeError && (
        <p role="alert" className="text-xs font-semibold text-rose-600">
          {dateRangeError}
        </p>
      )}
    </Card>
  );
});
