/**
 * FILE: client/src/components/dashboard/dashboard.test.jsx
 * PURPOSE (plain English): Automated tests verifying that all Phase 7 Hero Dashboard widgets (KPI cards, timeline bar chart, source donut, insight banner, recent leads carousel, and DashboardPage data fetching) render and respond accurately.
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom. Mocks `ResizeObserver` for Recharts `ResponsiveContainer` and stubs `apiFetch` for full `DashboardPage` integration tests.
 */

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  InsightBanner,
  KpiCard,
  LeadsBarChart,
  RecentLeadsCarousel,
  SourceDonut,
} from './index.js';
import { DashboardPage } from '../../pages/DashboardPage.jsx';
import * as apiClient from '../../api/client.js';

beforeAll(() => {
  // Recharts ResponsiveContainer relies on ResizeObserver in jsdom
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 7 — Hero Dashboard Widgets', () => {
  it('renders KpiCard with formatted value, positive/negative trend, and gauge variant', () => {
    const { rerender } = render(
      <KpiCard
        title="Total Leads"
        value={312}
        trend={14.2}
        trendLabel="this month"
        variant="bars"
        series={[
          { label: 'W1', value: 12 },
          { label: 'W2', value: 18 },
        ]}
      />
    );

    expect(screen.getByText('Total Leads')).toBeInTheDocument();
    expect(screen.getByText('312')).toBeInTheDocument();
    expect(screen.getByText('14.2%')).toBeInTheDocument();
    expect(screen.getByText('this month')).toBeInTheDocument();

    rerender(
      <KpiCard
        title="Lead Quality"
        value={68.4}
        suffix="%"
        decimals={1}
        trend={-2.5}
        trendLabel="win quality"
        variant="gauge"
        subtitle="73 won"
      />
    );

    expect(screen.getByText('Lead Quality')).toBeInTheDocument();
    expect(screen.getByText('68.4%')).toBeInTheDocument();
    expect(screen.getByText('2.5%')).toBeInTheDocument();
    expect(screen.getByText('73 won')).toBeInTheDocument();
  });

  it('switches range in LeadsBarChart and shows empty state when no captures exist', () => {
    const onRangeChange = vi.fn();
    const { rerender } = render(
      <LeadsBarChart
        range="year"
        onRangeChange={onRangeChange}
        series={[
          { label: 'Nov', captured: 25, converted: 8 },
          { label: 'Dec', captured: 34, converted: 11 },
        ]}
      />
    );

    expect(screen.getByText('Total Leads')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Week' }));
    expect(onRangeChange).toHaveBeenCalledWith('week');

    rerender(
      <LeadsBarChart
        range="week"
        onRangeChange={onRangeChange}
        series={[{ label: 'Mon', captured: 0, converted: 0 }]}
      />
    );
    expect(screen.getByText(/no lead activity in this period/i)).toBeInTheDocument();
  });

  it('renders SourceDonut legend percentages and InsightBanner message', () => {
    render(
      <SourceDonut
        total={300}
        sources={[
          { id: '1', key: 'website-form', name: 'Website Form', count: 120, percentage: 40, color: '#3B3F9E' },
          { id: '2', key: 'meta-lead-ads', name: 'Meta Ads', count: 90, percentage: 30, color: '#8FD18A' },
        ]}
        insight={{
          message: 'Your Meta Ads leads are climbing up by 12.5% this month!',
          growthPct: 12.5,
        }}
      />
    );

    expect(screen.getByText('Lead Source Distribution')).toBeInTheDocument();
    expect(screen.getByText('300 total')).toBeInTheDocument();
    expect(screen.getByText('Website Form')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('Meta Ads')).toBeInTheDocument();
    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(
      screen.getByText('Your Meta Ads leads are climbing up by 12.5% this month!')
    ).toBeInTheDocument();
  });

  it('renders InsightBanner cleanly and hides when message is empty', () => {
    const { container } = render(<InsightBanner message="" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders RecentLeadsCarousel cards, highlights live SSE lead, and links to /leads', () => {
    render(
      <MemoryRouter>
        <RecentLeadsCarousel
          latestHighlightId="lead-1"
          leads={[
            {
              id: 'lead-1',
              full_name: 'Olivia Anderson',
              message: 'Looking for enterprise onboarding',
              status: 'new',
              submitted_at: '2026-12-17T08:00:00.000Z',
              source_name: 'Website Form',
              assignee_name: 'Liam Carter',
            },
          ]}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Recent Leads')).toBeInTheDocument();
    expect(screen.getByText('Olivia Anderson')).toBeInTheDocument();
    expect(screen.getByText('Looking for enterprise onboarding')).toBeInTheDocument();
    expect(screen.getByText('Liam Carter')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view all/i })).toHaveAttribute('href', '/leads');
  });

  it('fetches and renders all 5 dashboard endpoints in DashboardPage and supports range switching', async () => {
    const mockFetch = vi.spyOn(apiClient, 'apiFetch').mockImplementation(async (path) => {
      if (path === '/dashboard/kpis') {
        return {
          totalLeads: { value: 300, trend: 14.2, label: 'this month', series: [{ label: 'W1', value: 12 }] },
          newToday: { value: 9, trend: 20.0, label: 'vs daily avg', series: [{ label: 'Mon', value: 3 }] },
          conversionRate: { value: 24.3, trend: 2.1, label: 'this month', series: [{ label: 'W1', value: 25 }] },
          winRate: { value: 68.4, trend: 4.0, label: 'win quality', convertedCount: 73, qualifiedCount: 42 },
        };
      }
      if (path.startsWith('/dashboard/timeline')) {
        return {
          range: path.includes('week') ? 'week' : 'year',
          series: [
            { label: 'Nov', captured: 28, converted: 9 },
            { label: 'Dec', captured: 34, converted: 11 },
          ],
        };
      }
      if (path === '/dashboard/sources') {
        return {
          total: 300,
          sources: [
            { id: 's1', key: 'website-form', name: 'Website Form', count: 150, percentage: 50, color: '#3B3F9E' },
          ],
        };
      }
      if (path === '/dashboard/recent') {
        return {
          leads: [
            {
              id: 'l1',
              full_name: 'Maya Patel',
              message: 'Need pricing details',
              status: 'qualified',
              submitted_at: '2026-12-17T08:00:00.000Z',
              source_name: 'Website Form',
              assignee_name: 'Liam Carter',
            },
          ],
        };
      }
      if (path === '/dashboard/insight') {
        return {
          message: 'Website Form leads your pipeline, driving 50% of all captured inquiries.',
          sourceName: 'Website Form',
          growthPct: 0,
        };
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('300')).toBeInTheDocument();
    expect(screen.getByText('24.3%')).toBeInTheDocument();
    expect(screen.getByText('68.4%')).toBeInTheDocument();
    expect(screen.getByText('Maya Patel')).toBeInTheDocument();
    expect(
      screen.getByText('Website Form leads your pipeline, driving 50% of all captured inquiries.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Week' }));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/dashboard/timeline?range=week');
    });
  });
});
