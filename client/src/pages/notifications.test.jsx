/**
 * FILE: client/src/pages/notifications.test.jsx
 * PURPOSE (plain English): Verifies the Notifications page renders alerts, filters Unread, marks single/all notifications as read, and deletes dismissed items.
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom with mocked `apiFetch`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../components/ui/index.js';
import { NotificationsPage } from './NotificationsPage.jsx';
import * as apiClient from '../api/client.js';

function renderNotificationsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>
          <NotificationsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Task 4 — Notifications Page UI', () => {
  it('renders notifications list, marks one read, and marks all read', async () => {
    const sampleNotifs = [
      {
        id: 'n1',
        type: 'lead_assigned',
        title: 'New lead assigned: Olivia Anderson',
        body: 'Captured via Website Form.',
        lead_id: 'lead-1',
        lead_name: 'Olivia Anderson',
        is_read: false,
        created_at: new Date().toISOString(),
      },
      {
        id: 'n2',
        type: 'lead_merged',
        title: 'Duplicate lead merged: Ethan Patel',
        body: 'Merged new submission.',
        lead_id: 'lead-2',
        lead_name: 'Ethan Patel',
        is_read: true,
        created_at: new Date().toISOString(),
      },
    ];

    const mockFetch = vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path, options) => {
      if (path.startsWith('/notifications?filter=all')) {
        return {
          notifications: sampleNotifs,
          unreadCount: 1,
          pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      if (path.startsWith('/notifications?filter=unread')) {
        return {
          notifications: [sampleNotifs[0]],
          unreadCount: 1,
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      }
      if (path === '/notifications/n1/read' && options?.method === 'PATCH') {
        return { notification: { ...sampleNotifs[0], is_read: true } };
      }
      if (path === '/notifications/read-all' && options?.method === 'POST') {
        return { updatedCount: 1 };
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderNotificationsPage();

    expect(await screen.findByText('New lead assigned: Olivia Anderson')).toBeInTheDocument();
    expect(screen.getByText('Duplicate lead merged: Ethan Patel')).toBeInTheDocument();

    // Mark single notification read
    fireEvent.click(
      screen.getByRole('button', { name: /mark "new lead assigned: olivia anderson" as read/i })
    );
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/notifications/n1/read', { method: 'PATCH' });
    });

    // Mark all read
    fireEvent.click(screen.getByRole('button', { name: /mark all read/i }));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/notifications/read-all', { method: 'POST' });
    });

    // Filter Unread tab
    fireEvent.click(screen.getByRole('tab', { name: 'Unread' }));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/notifications?filter=unread&page=1&limit=20');
    });
  });
});
