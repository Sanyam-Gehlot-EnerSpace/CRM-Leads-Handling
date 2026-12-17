/**
 * FILE: client/src/pages/workspacePages.test.jsx
 * PURPOSE (plain English): Automated tests verifying all Phase 8B workspace pages — Sources (list/create/one-time key/snippet), Import (JSON batch + error report + job history), Analytics (funnel + channel table), and Settings (profile + team + editable rules).
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom with mocked `apiFetch` and `useAuth`.
 */

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../components/ui/index.js';
import { SourcesPage } from './SourcesPage.jsx';
import { ImportPage } from './ImportPage.jsx';
import { AnalyticsPage } from './AnalyticsPage.jsx';
import { SettingsPage } from './SettingsPage.jsx';
import * as apiClient from '../api/client.js';
import * as authCtx from '../api/authContext.jsx';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function renderPage(ui) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 8B — Sources, Import, Analytics & Settings Pages', () => {
  it('lists sources, creates a source revealing the one-time API key, and loads snippets in SourcesPage', async () => {
    vi.spyOn(authCtx, 'useAuth').mockReturnValue({
      user: { id: 'u1', name: 'Aarav Mehta', email: 'admin@leadpulse.io', role: 'admin' },
      logout: vi.fn(),
    });

    vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path, options) => {
      if (path === '/sources' && !options?.method) {
        return {
          sources: [
            {
              id: 's1',
              key: 'website-form',
              name: 'Website Form',
              type: 'form',
              api_key_prefix: 'lp_demo_web',
              is_active: true,
              lead_count: 102,
            },
          ],
        };
      }
      if (path === '/users') return { users: [{ id: 'u1', name: 'Aarav Mehta' }] };
      if (path === '/sources' && options?.method === 'POST') {
        return {
          source: { id: 's2', key: 'webinar-form', name: 'Webinar Form', type: 'landing', is_active: true },
          apiKey: 'lp_live_secret_once_12345',
        };
      }
      if (path === '/sources/s1/snippet') {
        return {
          source: { name: 'Website Form' },
          endpointUrl: 'http://localhost:4000/api/capture/website-form',
          curlSnippet: 'curl -X POST http://localhost:4000/api/capture/website-form',
          htmlSnippet: '<form></form>',
        };
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderPage(<SourcesPage />);

    expect(await screen.findByText('Website Form')).toBeInTheDocument();

    // Create a new source and check one-time API key reveal
    fireEvent.click(screen.getByRole('button', { name: /new source/i }));
    fireEvent.change(screen.getByLabelText('Channel Name'), {
      target: { value: 'Webinar Form' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create & generate api key/i }));

    expect(await screen.findByText('lp_live_secret_once_12345')).toBeInTheDocument();

    // Open Embed & Curl snippet drawer
    fireEvent.click(screen.getByRole('button', { name: /embed & curl/i }));
    expect(
      await screen.findByText('curl -X POST http://localhost:4000/api/capture/website-form')
    ).toBeInTheDocument();
  });

  it('runs a JSON import and renders job summary and per-row error report in ImportPage', async () => {
    vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path, options) => {
      if (path === '/sources') return { sources: [] };
      if (path === '/import/jobs') return { jobs: [] };
      if (path === '/import/json' && options?.method === 'POST') {
        return {
          job: {
            id: 'j1',
            type: 'json',
            status: 'completed',
            total: 2,
            created: 1,
            merged: 0,
            failed: 1,
            errors: [{ row: 2, message: 'Lead full name is required' }],
          },
        };
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderPage(<ImportPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'JSON Import' }));
    fireEvent.click(screen.getByRole('button', { name: /load sample json/i }));
    fireEvent.click(screen.getByRole('button', { name: /run json import/i }));

    expect(await screen.findByText('Import Result Summary')).toBeInTheDocument();
    expect(screen.getByText(/lead full name is required/i)).toBeInTheDocument();
  });

  it('renders pipeline funnel and channel performance table in AnalyticsPage', async () => {
    vi.spyOn(apiClient, 'apiFetch').mockResolvedValue({
      funnel: [
        { status: 'new', count: 80 },
        { status: 'contacted', count: 60 },
        { status: 'qualified', count: 40 },
        { status: 'converted', count: 50 },
        { status: 'lost', count: 20 },
      ],
      channels: [
        {
          id: 's1',
          key: 'meta-lead-ads',
          name: 'Meta Ads',
          type: 'meta',
          volume: 100,
          qualified: 20,
          converted: 30,
          lost: 10,
          conversionRate: 30,
          avg_contact_hours: 2.5,
        },
      ],
    });

    renderPage(<AnalyticsPage />);

    expect(await screen.findByText('Meta Ads')).toBeInTheDocument();
    expect(screen.getByText('Pipeline Funnel')).toBeInTheDocument();
    expect(screen.getAllByText('30%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2.5h').length).toBeGreaterThanOrEqual(1);
  });

  it('displays profile, team list, and saves workspace settings in SettingsPage', async () => {
    vi.spyOn(authCtx, 'useAuth').mockReturnValue({
      user: { id: 'u1', name: 'Aarav Mehta', email: 'admin@leadpulse.io', role: 'admin' },
      logout: vi.fn(),
    });

    const mockFetch = vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path, options) => {
      if (path === '/settings' && !options?.method) {
        return {
          settings: {
            workspace_name: 'EnerSpace Growth Team',
            dedup_window_days: 30,
            default_country: 'US',
          },
        };
      }
      if (path === '/users') {
        return {
          users: [
            { id: 'u1', name: 'Aarav Mehta', email: 'admin@leadpulse.io', role: 'admin', is_active: true },
            { id: 'u2', name: 'Liam Carter', email: 'liam@leadpulse.io', role: 'agent', is_active: true },
          ],
        };
      }
      if (path === '/settings' && options?.method === 'PATCH') {
        return { settings: JSON.parse(options.body) };
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderPage(<SettingsPage />);

    expect(await screen.findByDisplayValue('EnerSpace Growth Team')).toBeInTheDocument();
    expect(screen.getByText('Liam Carter')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Deduplication Window (Days)'), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByLabelText('Default Phone Country (ISO-2)'), {
      target: { value: 'IN' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          workspace_name: 'EnerSpace Growth Team',
          dedup_window_days: 45,
          default_country: 'IN',
        }),
      });
    });
  });
});
