/**
 * FILE: client/src/pages/LeadsPage.jsx
 * PURPOSE (plain English): Full Leads Workspace combining debounced search, multi-filter toolbar, CSV export, paginated Leads Table with bulk actions, drag-and-drop Kanban Pipeline Board, and the Lead Detail Drawer.
 * TECHNICAL NOTES: Syncs `view`, `status`, and `lead` URL query parameters with `useSearchParams`, uses `keepPreviousData` for flicker-free pagination/filtering, and implements optimistic Kanban stage moves with automatic rollback on failure.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BookmarkPlus, Pin, RefreshCw, Share2, Trash2 } from 'lucide-react';
import { apiFetch, downloadCsvExport } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import { isFeatureEnabled } from '../config/features.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { validateFilterDateRange } from '../validators/schemas.js';
import { Button, Card, useToast } from '../components/ui/index.js';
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
function buildLeadsQueryString({ page, limit, q, source, status, temperature, tag, assignee, from, to, sort }) {
  const params = new URLSearchParams();
  if (page) params.set('page', String(page));
  if (limit) params.set('limit', String(limit));
  if (q) params.set('q', q);
  if (source) params.set('source', source);
  if (status) params.set('status', status);
  if (temperature) params.set('temperature', temperature);
  if (tag) params.set('tag', tag);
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
  const canShareViews = can(user, PERMISSIONS.VIEWS_SHARE);
  const tagsViewsEnabled = isFeatureEnabled(user, 'TAGS_SAVED_VIEWS');

  const outletContext = useOutletContext() || {};
  const latestHighlightId = outletContext.latestHighlightId || null;
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const view = searchParams.get('view') === 'kanban' ? 'kanban' : 'table';
  const activeLeadId = searchParams.get('lead') || null;
  const urlStatus = searchParams.get('status') || '';
  const urlTemp = searchParams.get('temperature') || '';
  const urlSort = searchParams.get('sort') || '';
  const urlViewId = searchParams.get('viewId') || '';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [showSaveView, setShowSaveView] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [pinView, setPinView] = useState(false);
  const [shareView, setShareView] = useState(false);

  const [filters, setFilters] = useState({
    source: '',
    status: urlStatus,
    temperature: urlTemp,
    tag: '',
    assignee: '',
    from: '',
    to: '',
    sort: urlSort || 'newest',
  });

  // Keep status/temperature/sort synchronized when navigating via shortcuts
  const effectiveStatus = urlStatus || filters.status;
  const effectiveTemp = urlTemp || filters.temperature;
  const effectiveSort = urlSort || filters.sort;
  const effectiveFilters = useMemo(
    () => ({ ...filters, status: effectiveStatus, temperature: effectiveTemp, sort: effectiveSort }),
    [filters, effectiveStatus, effectiveTemp, effectiveSort]
  );

  const queryParams = useMemo(
    () => ({
      page: view === 'kanban' ? 1 : page,
      limit: view === 'kanban' ? KANBAN_LIMIT : TABLE_LIMIT,
      q: debouncedSearch,
      source: effectiveFilters.source,
      status: effectiveFilters.status,
      temperature: effectiveFilters.temperature,
      tag: effectiveFilters.tag,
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

  const tagsQuery = useQuery({
    queryKey: ['tags'],
    queryFn: () => apiFetch('/tags'),
    enabled: tagsViewsEnabled,
    staleTime: 60_000,
  });

  const viewsQuery = useQuery({
    queryKey: ['views'],
    queryFn: () => apiFetch('/views'),
    enabled: tagsViewsEnabled,
    staleTime: 30_000,
  });

  const createViewMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/views', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['views'] });
      setNewViewName('');
      setPinView(false);
      setShareView(false);
      setShowSaveView(false);
      addToast({ title: 'Saved view created', tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Could not save view', description: err.message, tone: 'error' });
    },
  });

  const deleteViewMutation = useMutation({
    mutationFn: (id) => apiFetch(`/views/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['views'] }),
  });

  const applySavedView = useCallback((savedView) => {
    const f = savedView.filters || {};
    setSearch(f.q || '');
    setFilters({
      source: f.source || '',
      status: f.status || '',
      temperature: f.temperature || '',
      tag: f.tag || '',
      assignee: f.assignee || '',
      from: f.from || '',
      to: f.to || '',
      sort: savedView.sort || 'newest',
    });
    setPage(1);
  }, []);

  useEffect(() => {
    if (!urlViewId || !viewsQuery.data?.views) return;
    const match = viewsQuery.data.views.find((v) => v.id === urlViewId);
    if (match) applySavedView(match);
  }, [urlViewId, viewsQuery.data, applySavedView]);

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
      tag: '',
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
        temperature: effectiveFilters.temperature,
        tag: effectiveFilters.tag,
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
  const tags = tagsQuery.data?.tags || [];
  const savedViews = viewsQuery.data?.views || [];
  const users = usersQuery.data?.users || [];

  return (
    <div className="space-y-4">
      {tagsViewsEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {savedViews.map((sv) => (
              <div
                key={sv.id}
                className="inline-flex items-center rounded-full bg-white/90 border border-trackGrey/70 pl-1 pr-1 py-0.5 text-xs font-semibold text-ink shadow-depth-1"
              >
                <button
                  type="button"
                  onClick={() => applySavedView(sv)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 hover:text-indigoPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary rounded-full"
                >
                  {sv.is_pinned && <Pin className="w-3 h-3 text-indigoPrimary" aria-hidden="true" />}
                  {sv.is_shared && <Share2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />}
                  <span>{sv.name}</span>
                </button>
                {(sv.owner_id === user?.id || user?.role === 'admin') && (
                  <button
                    type="button"
                    aria-label={`Delete view ${sv.name}`}
                    onClick={() => deleteViewMutation.mutate(sv.id)}
                    className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-[24px] sm:min-h-[24px] rounded-full text-muted hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <Button variant="secondary" size="sm" onClick={() => setShowSaveView((p) => !p)}>
            <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Save View
          </Button>
        </div>
      )}

      {showSaveView && (
        <Card className="p-3.5 flex flex-wrap items-center gap-3">
          <input
            type="text"
            placeholder="Saved view name (e.g. Hot Meta Leads)"
            value={newViewName}
            onChange={(e) => setNewViewName(e.target.value)}
            className="flex-1 min-w-[200px] bg-surface border border-trackGrey rounded-xl px-3 py-1.5 text-xs text-ink"
          />
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <input type="checkbox" checked={pinView} onChange={(e) => setPinView(e.target.checked)} />
            Pin to sidebar
          </label>
          {canShareViews && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <input type="checkbox" checked={shareView} onChange={(e) => setShareView(e.target.checked)} />
              Share team-wide
            </label>
          )}
          <Button
            size="sm"
            disabled={newViewName.trim().length < 2 || createViewMutation.isPending}
            onClick={() =>
              createViewMutation.mutate({
                name: newViewName.trim(),
                filters: { ...effectiveFilters, q: debouncedSearch },
                sort: effectiveFilters.sort || 'newest',
                is_pinned: pinView,
                is_shared: canShareViews && shareView,
              })
            }
          >
            Save Preset
          </Button>
        </Card>
      )}

      <Filters
        view={view}
        onViewChange={handleViewChange}
        search={search}
        onSearchChange={handleSearchChange}
        filters={effectiveFilters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        sources={sources}
        tags={tags}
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
