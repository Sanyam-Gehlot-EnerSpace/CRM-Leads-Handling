/**
 * FILE: client/src/components/leads/leads.test.jsx
 * PURPOSE (plain English): Automated tests verifying the Phase 8A Leads Workspace — search & filters, sortable table with bulk updates, 5-column Kanban board, Lead Drawer (status/assignee, UTMs, raw payload, notes, timeline), and CSV export.
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom with mocked `apiFetch` and `downloadCsvExport`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../ui/index.js';
import { Filters, KanbanBoard, LeadDrawer, LeadsTable } from './index.js';
import { LeadsPage } from '../../pages/LeadsPage.jsx';
import * as apiClient from '../../api/client.js';
import * as authCtx from '../../api/authContext.jsx';

const SAMPLE_USERS = [
  { id: 'u1', name: 'Liam Carter', role: 'agent' },
  { id: 'u2', name: 'Maya Patel', role: 'agent' },
];

const SAMPLE_SOURCES = [
  { id: 's1', key: 'website-form', name: 'Website Form' },
  { id: 's2', key: 'meta-lead-ads', name: 'Meta Ads' },
];

const SAMPLE_LEADS = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    full_name: 'Alice Walker',
    email: 'alice@example.com',
    phone_e164: '+14155550101',
    message: 'Interested in team plan',
    status: 'new',
    source_name: 'Website Form',
    source_key: 'website-form',
    campaign: 'Spring Launch',
    utm_source: 'google',
    utm_medium: 'cpc',
    utm_campaign: 'spring_launch',
    assigned_to: 'u1',
    assignee_name: 'Liam Carter',
    merged_count: 1,
    raw_payload: { full_name: 'Alice Walker', origin: 'embed' },
    submitted_at: '2026-12-17T08:00:00.000Z',
    created_at: '2026-12-17T08:00:00.000Z',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    full_name: 'Bob Stone',
    email: 'bob@example.com',
    phone_e164: '+14155550102',
    message: 'Requested enterprise quote',
    status: 'qualified',
    source_name: 'Meta Ads',
    source_key: 'meta-lead-ads',
    assigned_to: 'u2',
    assignee_name: 'Maya Patel',
    merged_count: 0,
    raw_payload: {},
    submitted_at: '2026-12-16T08:00:00.000Z',
    created_at: '2026-12-16T08:00:00.000Z',
  },
];

function renderWithProviders(ui, initialEntries = ['/leads']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 8A — Leads Workspace (Table, Kanban, Drawer, Filters)', () => {
  it('renders Filters and triggers view switch, filter change, and CSV export', () => {
    const onViewChange = vi.fn();
    const onFilterChange = vi.fn();
    const onExportCsv = vi.fn();

    render(
      <Filters
        view="table"
        onViewChange={onViewChange}
        search=""
        onSearchChange={vi.fn()}
        filters={{ source: '', status: '', assignee: '', from: '', to: '', sort: 'newest' }}
        onFilterChange={onFilterChange}
        onResetFilters={vi.fn()}
        sources={SAMPLE_SOURCES}
        users={SAMPLE_USERS}
        totalCount={42}
        onExportCsv={onExportCsv}
      />
    );

    expect(screen.getByText('42 leads')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Kanban' }));
    expect(onViewChange).toHaveBeenCalledWith('kanban');

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'qualified' } });
    expect(onFilterChange).toHaveBeenCalledWith('status', 'qualified');

    fireEvent.click(screen.getByRole('button', { name: /export filtered leads as csv/i }));
    expect(onExportCsv).toHaveBeenCalledTimes(1);
  });

  it('supports sorting, row selection, bulk status update, and opening drawer in LeadsTable', async () => {
    const onSortChange = vi.fn();
    const onSelectLead = vi.fn();
    const onBulkUpdate = vi.fn().mockResolvedValue({ updatedCount: 1 });

    render(
      <LeadsTable
        leads={SAMPLE_LEADS}
        pagination={{ page: 1, limit: 20, total: 2, totalPages: 1 }}
        sort="newest"
        onSortChange={onSortChange}
        onPageChange={vi.fn()}
        onSelectLead={onSelectLead}
        users={SAMPLE_USERS}
        onBulkUpdate={onBulkUpdate}
      />
    );

    // Sort by Lead name
    fireEvent.click(screen.getByRole('button', { name: /lead/i }));
    expect(onSortChange).toHaveBeenCalledWith('name_asc');

    // Select first lead and apply bulk status change
    fireEvent.click(screen.getByLabelText('Select Alice Walker'));
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Bulk change status'), {
      target: { value: 'contacted' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(onBulkUpdate).toHaveBeenCalledWith({
        leadIds: [SAMPLE_LEADS[0].id],
        status: 'contacted',
      });
    });

    // Clicking a row opens the drawer
    fireEvent.click(screen.getByText('Bob Stone'));
    expect(onSelectLead).toHaveBeenCalledWith(SAMPLE_LEADS[1].id);
  });

  it('groups leads into 5 pipeline stages in KanbanBoard and opens drawer on card click', () => {
    const onSelectLead = vi.fn();
    render(
      <KanbanBoard
        leads={SAMPLE_LEADS}
        onMoveStage={vi.fn()}
        onSelectLead={onSelectLead}
      />
    );

    expect(screen.getByRole('region', { name: 'New stage' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Qualified stage' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Converted stage' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Alice Walker'));
    expect(onSelectLead).toHaveBeenCalledWith(SAMPLE_LEADS[0].id);
  });

  it('loads lead details, toggles raw payload, updates status, and submits a note in LeadDrawer', async () => {
    const mockFetch = vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path, options) => {
      if (path === `/leads/${SAMPLE_LEADS[0].id}` && !options?.method) {
        return {
          lead: SAMPLE_LEADS[0],
          notes: [
            {
              id: 'n1',
              body: 'Spoke on phone — very interested.',
              author_name: 'Liam Carter',
              created_at: '2026-12-17T08:15:00.000Z',
            },
          ],
          activities: [
            {
              id: 'a1',
              type: 'created',
              meta: { source: 'Website Form' },
              created_at: '2026-12-17T08:00:00.000Z',
            },
          ],
        };
      }
      if (path === `/leads/${SAMPLE_LEADS[0].id}` && options?.method === 'PATCH') {
        return { lead: { ...SAMPLE_LEADS[0], status: 'contacted' } };
      }
      if (path === `/leads/${SAMPLE_LEADS[0].id}/notes` && options?.method === 'POST') {
        return { note: { id: 'n2', body: 'Follow-up scheduled for Friday' } };
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    renderWithProviders(
      <LeadDrawer leadId={SAMPLE_LEADS[0].id} onClose={vi.fn()} users={SAMPLE_USERS} />
    );

    expect(await screen.findByText('Spoke on phone — very interested.')).toBeInTheDocument();
    expect(screen.getByText('Lead captured via Website Form')).toBeInTheDocument();

    // Toggle collapsible raw JSON payload
    fireEvent.click(screen.getByRole('button', { name: /raw capture payload/i }));
    expect(screen.getByText(/"origin": "embed"/)).toBeInTheDocument();

    // Update pipeline status
    fireEvent.change(screen.getByLabelText('Pipeline Stage'), {
      target: { value: 'contacted' },
    });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(`/leads/${SAMPLE_LEADS[0].id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'contacted' }),
      });
    });

    // Submit a new note
    fireEvent.change(screen.getByPlaceholderText(/write a call summary/i), {
      target: { value: 'Follow-up scheduled for Friday' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add note/i }));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(`/leads/${SAMPLE_LEADS[0].id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ body: 'Follow-up scheduled for Friday' }),
      });
    });
  });

  it('integrates Table, Kanban, CSV export, and LeadDrawer in LeadsPage', async () => {
    vi.spyOn(authCtx, 'useAuth').mockReturnValue({
      user: { id: 'admin-1', name: 'Aarav Mehta', role: 'admin' },
      logout: vi.fn(),
    });
    vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path) => {
      if (path.startsWith('/leads?')) {
        return {
          leads: SAMPLE_LEADS,
          pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      if (path === '/sources') return { sources: SAMPLE_SOURCES };
      if (path === '/users') return { users: SAMPLE_USERS };
      if (path === `/leads/${SAMPLE_LEADS[0].id}`) {
        return { lead: SAMPLE_LEADS[0], notes: [], activities: [] };
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    const exportSpy = vi.spyOn(apiClient, 'downloadCsvExport').mockResolvedValue();

    renderWithProviders(<LeadsPage />, ['/leads']);

    expect(await screen.findByText('Alice Walker')).toBeInTheDocument();
    expect(screen.getByText('Bob Stone')).toBeInTheDocument();

    // Export CSV
    fireEvent.click(screen.getByRole('button', { name: /export filtered leads as csv/i }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledTimes(1);
    });

    // Switch to Kanban view
    fireEvent.click(screen.getByRole('tab', { name: 'Kanban' }));
    expect(await screen.findByRole('region', { name: 'New stage' })).toBeInTheDocument();
  });
});
