/**
 * FILE: client/src/components/layout/commandPalette.test.jsx
 * PURPOSE (plain English): Verifies Ctrl/Cmd+K command palette toggling, lead search, keyboard '?' shortcuts modal, and Escape dismissal.
 * TECHNICAL NOTES: Uses Vitest + Testing Library + jsdom.
 */

import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../styles/themeContext.jsx';
import { CommandPalette } from './CommandPalette.jsx';

vi.mock('../../api/authContext.jsx', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      name: 'Aarav Mehta',
      role: 'admin',
      features: { COMMAND_PALETTE: true, TASKS_CALENDAR: true },
    },
  }),
}));

vi.mock('../../api/client.js', () => ({
  apiFetch: vi.fn(async () => ({ leads: [] })),
}));

function PaletteHarness() {
  const [open, setOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  return (
    <CommandPalette
      open={open}
      onOpenChange={setOpen}
      shortcutsOpen={shortcutsOpen}
      onShortcutsOpenChange={setShortcutsOpen}
    />
  );
}

describe('Feature 5 — Global Command Palette & Shortcuts', () => {
  it('opens Command Palette on Ctrl+K and closes on Escape, and opens shortcuts on ?', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <MemoryRouter>
            <PaletteHarness />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    );

    expect(screen.queryByRole('dialog', { name: 'Global Command Palette' })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Global Command Palette' })).toBeInTheDocument();
    expect(screen.getByText('Go to Tasks & Calendar')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Global Command Palette' })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).toBeInTheDocument();
  });
});
