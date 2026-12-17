/**
 * FILE: client/src/components/ui/ui.test.jsx
 * PURPOSE (plain English): Automated browser-simulation tests verifying that core UI components (badges, segmented toggles, avatars, drawers, and login validation) render and behave properly.
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom. Wraps LoginPage in MemoryRouter, AuthProvider, and QueryClientProvider.
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Avatar, Card, Drawer, Segmented, StatusBadge } from './index.js';
import { AuthProvider } from '../../api/authContext.jsx';
import { LoginPage } from '../../pages/LoginPage.jsx';

describe('Phase 6 — UI Kit & Login Shell', () => {
  it('renders StatusBadge with human-readable pipeline stage label', () => {
    render(<StatusBadge status="qualified" />);
    expect(screen.getByText('Qualified')).toBeInTheDocument();
  });

  it('switches active tab in Segmented control when clicked', () => {
    const onChange = vi.fn();
    render(
      <Segmented
        value="year"
        onChange={onChange}
        options={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
          { value: 'year', label: 'Year' },
        ]}
      />
    );

    const weekTab = screen.getByRole('tab', { name: 'Week' });
    fireEvent.click(weekTab);
    expect(onChange).toHaveBeenCalledWith('week');
  });

  it('renders Avatar initials fallback and Card container', () => {
    render(
      <Card data-testid="card-box">
        <Avatar name="Sanyam Gehlot" />
      </Card>
    );
    expect(screen.getByTestId('card-box')).toBeInTheDocument();
    expect(screen.getByText('SG')).toBeInTheDocument();
  });

  it('closes Drawer on Escape key press', () => {
    const onClose = vi.fn();
    render(
      <Drawer open={true} onClose={onClose} title="Lead Details">
        <p>Body content</p>
      </Drawer>
    );

    expect(screen.getByRole('dialog', { name: 'Lead Details' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows validation errors on LoginPage when submitting empty fields', async () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /sign in to dashboard/i }));
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(await screen.findByText(/password must be at least 6 characters/i)).toBeInTheDocument();
  });
});
