/**
 * FILE: client/src/pages/tasks.test.jsx
 * PURPOSE (plain English): Verifies that TasksPage renders Today/Upcoming/Overdue tabs, switches to Calendar view, and SlaBadge renders SLA Met and SLA Breached states.
 * TECHNICAL NOTES: Uses Vitest + Testing Library with mocked `apiFetch`.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SlaBadge, ToastProvider } from '../components/ui/index.js';
import { TasksPage } from './TasksPage.jsx';

vi.mock('../api/authContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Aarav Mehta', role: 'admin', features: { TASKS_CALENDAR: true } },
  }),
}));

const mockFetch = vi.fn();
vi.mock('../api/client.js', () => ({
  apiFetch: (...args) => mockFetch(...args),
}));

describe('Feature 2 & 3 — TasksPage & SlaBadge', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('renders SlaBadge breached and met indicators with text labels', () => {
    const { rerender } = render(
      <SlaBadge slaDueAt={new Date(Date.now() - 60_000).toISOString()} slaBreached />
    );
    expect(screen.getByText('SLA Breached')).toBeInTheDocument();

    const now = Date.now();
    rerender(
      <SlaBadge
        createdAt={new Date(now - 300_000).toISOString()}
        firstContactedAt={new Date(now - 60_000).toISOString()}
        slaDueAt={new Date(now + 300_000).toISOString()}
      />
    );
    expect(screen.getByText(/SLA Met/i)).toBeInTheDocument();
  });

  it('renders task queues and switches between Queue List and Calendar view', async () => {
    mockFetch.mockImplementation((path) => {
      if (path.startsWith('/tasks/calendar')) {
        return { tasks: [] };
      }
      if (path.startsWith('/tasks')) {
        return {
          tasks: [
            {
              id: 't1',
              title: 'Call Elena Gilbert',
              type: 'call',
              priority: 'high',
              status: 'pending',
              due_at: new Date(Date.now() + 3_600_000).toISOString(),
              lead_id: 'l1',
              lead_name: 'Elena Gilbert',
              assignee_name: 'Aarav Mehta',
            },
          ],
          counts: { today: 1, overdue: 0, upcoming: 2, completed: 3, all: 6 },
        };
      }
      if (path === '/users') return { users: [] };
      if (path.startsWith('/leads')) return { leads: [] };
      return {};
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter>
            <TasksPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Call Elena Gilbert')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /today/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Month' })).toBeInTheDocument();
    });
  });
});
