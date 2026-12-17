/**
 * FILE: client/src/pages/LeadsPage.jsx
 * PURPOSE (plain English): Full Leads Workspace combining debounced search, multi-filter toolbar, CSV export, paginated Leads Table with bulk actions, drag-and-drop Kanban Pipeline Board, and the Lead Detail Drawer.
 * TECHNICAL NOTES: Syncs `view`, `status`, and `lead` URL query parameters with `useSearchParams`, uses `keepPreviousData` for flicker-free pagination/filtering, and implements optimistic Kanban stage moves with automatic rollback on failure.
 */

import { useCallback, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { apiFetch, downloadCsvExport } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { validateFilterDateRange } from '../validators/schemas.js';
import { Button, useToast } from '../components/ui/index.js';
import { Filters, KanbanBoard, LeadDrawer, LeadsTable } from '../components/leads/index.js';
import { STATUS_META } from '../styles/tokens.js';

const TABLE_LIMIT = 20;
const KANBAN_LIMIT = 100;

/**
 * Builds a clean URLSearchParams string for `/api/leads` and `/api/leads/export.csv`.
 * What: Includes only populated filter fields and expands end-date `to` to end-of-day UTC.
 * Why: Keeps query strings clean and ensures leads created on the `to` date are included.
 * Returns: Query string (without leading `?`).
 */
function buildLeadsQueryString({ page, limit, q, source, status, assignee, from, to, sort }) {
  const params = new URLSearchParams();
  if (page) params.set('page', String(page));
  if (limit) params.set('limit', String(limit));
  if (q) params.set('q', q);
  if (source) params.set('source', source);
  if (status) params.set('status', status);
  if (assignee) params.set('assignee', assignee);
  if (from) params.set('from', `${from}T00:00:00.000Z`);
  if (to) params.set('to', `${to}T23:59:59.999Z`);
  if (sort) params.set('sort', sort);
  return params.toString();
}

/**
 * Phase 8A Leads Workspace page.
 * What: Orchestrates Table/Kanban views, debounced filtering, bulk updates, CSV export, optimistic drag-and-drop moves, and the slide-over Lead Drawer.
 * Why: Enables complete daily lead management (triage, assign, move stages, add notes, export) in one unified workspace.
 * Returns: Leads workspace JSX.
 */
export function LeadsPage() {
  const { user } = useAuth();
  const canReadSources = can(user, PERMISSIONS.SOURCES_READ);
  const canAssign = can(user, PERMISSIONS.LEADS_ASSIGN);
  const canBulk = can(user, PERMISSIONS.LEADS_BULK);
  const canDelete = can(user, PERMISSIONS.LEADS_DELETE);

  const outletContext = useOutletContext() || {};
  const latestHighlightId = outletContext.latestHighlightId || null;
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const view = searchParams.get('view') === 'kanban' ? 'kanban' : 'table';
  const activeLeadId = searchParams.get('lead') || null;
  const urlStatus = searchParams.get('status') || '';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const [filters, setFilters] = useState({
    source: '',
    status: urlStatus,
    temperature: '',
    assignee: '',
    from: '',
    to: '',
    sort: 'newest',
  });

  // Keep status filter synchronized when navigating via sidebar Bell (`/leads?status=new`)
  const effectiveStatus = urlStatus || filters.status;
  const effectiveFilters = useMemo(
    () => ({ ...filters, status: effectiveStatus }),
    [filters, effectiveStatus]
  );

  const queryParams = useMemo(
    () => ({
      page: view === 'kanban' ? 1 : page,
      limit: view === 'kanban' ? KANBAN_LIMIT : TABLE_LIMIT,
      q: debouncedSearch,
      source: effectiveFilters.source,
      status: effectiveFilters.status,
      temperature: effectiveFilters.temperature,
      assignee: effectiveFilters.assignee,
      from: effectiveFilters.from,
      to: effectiveFilters.to,
      sort: effectiveFilters.sort,
    }),
    [view, page, debouncedSearch, effectiveFilters]
  );

  const listQueryKey = useMemo(() => ['leads', 'list', queryParams], [queryParams]);
  const dateRangeError = validateFilterDateRange(effectiveFilters.from, effectiveFilters.to);

  const leadsQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: () => apiFetch(`/leads?${buildLeadsQueryString(queryParams)}`),
    enabled: !dateRangeError,
    placeholderData: keepPreviousData,
  });

  const sourcesQuery = useQuery({
    queryKey: [canReadSources ? 'sources' : 'dashboard', 'filter-sources'],
    queryFn: () => apiFetch(canReadSources ? '/sources' : '/dashboard/sources'),
    staleTime: 60_000,
  });

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch('/users'),
    staleTime: 60_000,
  });

  const bulkMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/leads/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      addToast({
        title: `Updated ${res.updatedCount ?? 'selected'} leads`,
        tone: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Bulk update failed',
        description: err.message || 'Could not update selected leads',
        tone: 'error',
      });
    },
  });

  const moveStageMutation = useMutation({
    mutationFn: ({ leadId, status }) =>
      apiFetch(`/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onMutate: async ({ leadId, status }) => {
      await queryClient.cancelQueries({ queryKey: listQueryKey });
      const previous = queryClient.getQueryData(listQueryKey);

      queryClient.setQueryData(listQueryKey, (old) => {
        if (!old?.leads) return old;
        return {
          ...old,
          leads: old.leads.map((lead) =>
            lead.id === leadId ? { ...lead, status } : lead
          ),
        };
      });

      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(listQueryKey, context.previous);
      }
      addToast({
        title: 'Could not move lead',
        description: err.message || 'Reverted to previous stage',
        tone: 'error',
      });
    },
    onSuccess: (_data, { status }) => {
      const label = STATUS_META[status]?.label || status;
      addToast({ title: `Moved to ${label}`, tone: 'success' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const handleViewChange = useCallback(
    (nextView) => {
      const next = new URLSearchParams(searchParams);
      if (nextView === 'kanban') {
        next.set('view', 'kanban');
      } else {
        next.delete('view');
      }
      setSearchParams(next, { replace: true });
      setPage(1);
    },
    [searchParams, setSearchParams]
  );

  const handleSearchChange = useCallback((value) => {
    setSearch(value);
    setPage(1);
  }, []);

  const handleFilterChange = useCallback(
    (key, value) => {
      if (key === 'status' && searchParams.has('status')) {
        const next = new URLSearchParams(searchParams);
        if (value) next.set('status', value);
        else next.delete('status');
        setSearchParams(next, { replace: true });
      }
      setFilters((prev) => ({ ...prev, [key]: value }));
      setPage(1);
    },
    [searchParams, setSearchParams]
  );

  const handleResetFilters = useCallback(() => {
    setSearch('');
    setFilters({
      source: '',
      status: '',
      temperature: '',
      assignee: '',
      from: '',
      to: '',
      sort: 'newest',
    });
    setPage(1);
    if (searchParams.has('status')) {
      const next = new URLSearchParams(searchParams);
      next.delete('status');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleSelectLead = useCallback(
    (leadId) => {
      const next = new URLSearchParams(searchParams);
      next.set('lead', leadId);
      setSearchParams(next, { replace: false });
    },
    [searchParams, setSearchParams]
  );

  const handleCloseDrawer = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('lead');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleMoveStage = useCallback(
    (leadId, status) => {
      moveStageMutation.mutate({ leadId, status });
    },
    [moveStageMutation]
  );

  const handleExportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const qs = buildLeadsQueryString({
        q: debouncedSearch,
        source: effectiveFilters.source,
        status: effectiveFilters.status,
        assignee: effectiveFilters.assignee,
        from: effectiveFilters.from,
        to: effectiveFilters.to,
        sort: effectiveFilters.sort,
      });
      await downloadCsvExport(qs);
      addToast({ title: 'CSV export downloaded', tone: 'success' });
    } catch (err) {
      addToast({
        title: 'Export failed',
        description: err.message || 'Unable to download CSV',
        tone: 'error',
      });
    } finally {
      setExporting(false);
    }
  }, [debouncedSearch, effectiveFilters, addToast]);

  const leads = leadsQuery.data?.leads || [];
  const pagination = leadsQuery.data?.pagination || {
    page: 1,
    limit: TABLE_LIMIT,
    total: 0,
    totalPages: 1,
  };
  const sources = sourcesQuery.data?.sources || [];
  const users = usersQuery.data?.users || [];

  return (
    <div className="space-y-4">
      <Filters
        view={view}
        onViewChange={handleViewChange}
        search={search}
        onSearchChange={handleSearchChange}
        filters={effectiveFilters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        sources={sources}
        users={users}
        canAssign={canAssign}
        totalCount={pagination.total}
        exporting={exporting}
        onExportCsv={handleExportCsv}
      />

      {leadsQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50/95 border border-rose-200 px-4 py-3 text-xs text-rose-700"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Unable to load leads. Check your API connection and try again.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => leadsQuery.refetch()}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {view === 'kanban' ? (
        <KanbanBoard
          leads={leads}
          onMoveStage={handleMoveStage}
          onSelectLead={handleSelectLead}
          latestHighlightId={latestHighlightId}
          isLoading={leadsQuery.isLoading}
        />
      ) : (
        <LeadsTable
          leads={leads}
          pagination={pagination}
          sort={effectiveFilters.sort}
          onSortChange={(nextSort) => handleFilterChange('sort', nextSort)}
          onPageChange={setPage}
          onSelectLead={handleSelectLead}
          users={users}
          canBulk={canBulk}
          onBulkUpdate={(payload) => bulkMutation.mutateAsync(payload)}
          bulkPending={bulkMutation.isPending}
          latestHighlightId={latestHighlightId}
          isLoading={leadsQuery.isLoading}
          isFetching={leadsQuery.isFetching}
        />
      )}

      <LeadDrawer
        leadId={activeLeadId}
        onClose={handleCloseDrawer}
        users={users}
        canAssign={canAssign}
        canDelete={canDelete}
      />
    </div>
  );
}
