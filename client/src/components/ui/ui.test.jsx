/**
 * FILE: client/src/components/ui/ui.test.jsx
 * PURPOSE (plain English): Automated browser-simulation tests verifying that core UI components (badges, segmented toggles, avatars, drawers, and login validation) render and behave properly.
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom. Wraps LoginPage in MemoryRouter, AuthProvider, and QueryClientProvider.
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Avatar, Card, Drawer, ScoreBadge, Segmented, StatusBadge, Surface3D } from './index.js';
import { AuthProvider } from '../../api/authContext.jsx';
import { ThemeProvider, useTheme } from '../../styles/themeContext.jsx';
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

  it('switches themes (light, dark, high-contrast) and large-font accessibility flag', () => {
    function ThemeProbe() {
      const { theme, setTheme, largeFont, toggleLargeFont } = useTheme();
      return (
        <div>
          <span data-testid="theme-val">{theme}</span>
          <span data-testid="font-val">{String(largeFont)}</span>
          <button type="button" onClick={() => setTheme('high-contrast')}>
            Set HC
          </button>
          <button type="button" onClick={toggleLargeFont}>
            Toggle Font
          </button>
        </div>
      );
    }

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByText('Set HC'));
    expect(screen.getByTestId('theme-val')).toHaveTextContent('high-contrast');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');

    fireEvent.click(screen.getByText('Toggle Font'));
    expect(screen.getByTestId('font-val')).toHaveTextContent('true');
    expect(document.documentElement.getAttribute('data-large-font')).toBe('true');
  });

  it('renders ScoreBadge tier and expands score breakdown popover on click', () => {
    render(
      <ScoreBadge
        score={84}
        temperature="hot"
        breakdown={{
          factors: [
            { key: 'source', label: 'Source Quality', points: 25, maxPoints: 25, reason: 'Website form' },
            { key: 'completeness', label: 'Contact Info', points: 20, maxPoints: 20, reason: 'Email + phone present' },
          ],
        }}
      />
    );
    expect(screen.getByText('84')).toBeInTheDocument();
    expect(screen.getByText(/Hot/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /score 84 out of 100/i }));
    expect(screen.getByText('Why this score?')).toBeInTheDocument();
    expect(screen.getByText('Source Quality')).toBeInTheDocument();
  });

  it('renders Surface3D with depth elevation class', () => {
    render(
      <Surface3D elevation={4} data-testid="depth-card">
        <span>Elevated content</span>
      </Surface3D>
    );
    const el = screen.getByTestId('depth-card');
    expect(el.className).toContain('shadow-depth-4');
    expect(el).toHaveTextContent('Elevated content');
  });

  it('keeps Surface3D glare overlay click-through and disables tilt in high-contrast theme', () => {
    window.localStorage.setItem('leadpulse_theme', 'light');
    const onInnerClick = vi.fn();
    function SurfaceProbe() {
      const { setTheme } = useTheme();
      return (
        <div>
          <button type="button" onClick={() => setTheme('high-contrast')}>
            HC Mode
          </button>
          <Surface3D tilt data-testid="tilt-card">
            <button type="button" onClick={onInnerClick}>
              Inner Action
            </button>
          </Surface3D>
        </div>
      );
    }

    render(
      <ThemeProvider>
        <SurfaceProbe />
      </ThemeProvider>
    );

    const card = screen.getByTestId('tilt-card');
    fireEvent.mouseMove(card, { clientX: 80, clientY: 40 });
    const glareLayer = card.querySelector('.pointer-events-none[aria-hidden="true"]');
    expect(glareLayer).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Inner Action' }));
    expect(onInnerClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'HC Mode' }));
    fireEvent.mouseMove(card, { clientX: 80, clientY: 40 });
    expect(card.style.transform).toBe('');
    expect(card.querySelector('.pointer-events-none[aria-hidden="true"]')).toBeNull();
  });

  it('renders ScoreBadge in readOnly mode without nested interactive button', () => {
    render(<ScoreBadge score={72} temperature="warm" readOnly />);
    expect(screen.getByText('72')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('applies CSS variable z-index layer token to Drawer dialog container', () => {
    render(
      <Drawer open={true} onClose={vi.fn()} title="Z-Index Inspector">
        <p>Layer check</p>
      </Drawer>
    );
    const dialog = screen.getByRole('dialog', { name: 'Z-Index Inspector' });
    expect(dialog.className).toContain('z-[var(--z-drawer)]');
  });
});
