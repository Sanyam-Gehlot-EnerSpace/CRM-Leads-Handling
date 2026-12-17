/**
 * FILE: client/src/components/layout/AppShell.jsx
 * PURPOSE (plain English): Wraps every authenticated page in the signature pastel frosted-glass dashboard frame with the floating left sidebar, top bar, and live SSE listener.
 * TECHNICAL NOTES: Connects `useLeadStream` once at the authenticated shell level so live lead toasts work on any page.
 */

import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../api/authContext.jsx';
import { isFeatureEnabled } from '../../config/features.js';
import { useLeadStream } from '../../hooks/useLeadStream.js';
import { useTheme } from '../../styles/themeContext.jsx';
import { useToast } from '../ui/index.js';
import { playSubtleChime } from '../ui/CelebrationEffects.jsx';
import { CommandPalette } from './CommandPalette.jsx';
import { FloatingSidebar } from './FloatingSidebar.jsx';
import { OnboardingTour, WhatsNewModal } from './OnboardingTour.jsx';
import { TopBar } from './TopBar.jsx';

/**
 * Resolves a human-friendly page title from the current browser path.
 * What: Maps pathname/query to TopBar heading text.
 * Why: Keeps TopBar title synchronized automatically on route navigation.
 * Returns: Title string.
 */
function getPageTitle(pathname, search) {
  if (pathname === '/') return 'Dashboard';
  if (pathname === '/leads') {
    return search.includes('view=kanban') ? 'Pipeline Board' : 'Leads Directory';
  }
  if (pathname === '/sources') return 'Lead Sources';
  if (pathname === '/tasks') return 'Tasks & Calendar';
  if (pathname === '/duplicates') return 'Duplicate Review';
  if (pathname === '/templates') return 'Message Templates';
  if (pathname === '/import') return 'Bulk Import';
  if (pathname === '/analytics') return 'Analytics';
  if (pathname === '/reports') return 'Reports Builder';
  if (pathname === '/audit') return 'Audit Logs';
  if (pathname === '/notifications') return 'Notifications';
  if (pathname === '/settings') return 'Workspace Settings';
  return 'LeadPulse';
}

/**
 * Authenticated application shell layout.
 * What: Renders the outer gradient frame, frosted panel, FloatingSidebar, TopBar, and `<Outlet />`.
 * Why: Provides consistent navigation and live SSE toast notifications across all private routes.
 * Returns: Layout JSX tree.
 */
export function AppShell() {
  const location = useLocation();
  const { user } = useAuth({ optional: true }) || {};
  const { addToast } = useToast();
  const { theme } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const commandEnabled = isFeatureEnabled(user, 'COMMAND_PALETTE');
  const tourEnabled = isFeatureEnabled(user, 'ONBOARDING_TOUR');

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch('/settings'),
    staleTime: 60_000,
  });

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiFetch('/notifications/unread-count'),
    staleTime: 15_000,
  });

  const handleStreamEvent = useCallback(
    (eventName, payload) => {
      const lead = payload?.lead;
      if (!lead) return;

      if (eventName === 'lead.created') {
        playSubtleChime();
        addToast({
          title: `New lead: ${lead.full_name}`,
          description: `Captured via ${lead.source_name || lead.source_key || 'Webhook'}`,
          tone: 'success',
        });
      } else if (eventName === 'lead.merged') {
        addToast({
          title: `Duplicate merged: ${lead.full_name}`,
          description: `Updated from ${lead.source_name || 'channel'} (${lead.merged_count} merges)`,
          tone: 'info',
        });
      }
    },
    [addToast]
  );

  const { connected, latestHighlightId } = useLeadStream({
    enabled: true,
    onEvent: handleStreamEvent,
  });

  const title = getPageTitle(location.pathname, location.search);
  const unreadCount = unreadData?.unreadCount ?? 0;

  return (
    <div className="relative min-h-screen overflow-x-hidden p-2 sm:p-4 lg:p-6 pb-20 lg:pb-6 flex justify-center">
      {theme !== 'high-contrast' && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div className="parallax-orb absolute -top-24 -left-24 w-96 h-96 rounded-full bg-indigoPrimary/15 blur-3xl" />
          <div
            className="parallax-orb absolute -bottom-24 -right-24 w-[420px] h-[420px] rounded-full bg-accentGreen/20 blur-3xl"
            style={{ animationDelay: '-6s' }}
          />
        </div>
      )}
      <div className="relative z-10 w-full max-w-[1440px] glass-panel rounded-panel shadow-depth-4 border border-white/70 p-4 sm:p-6 flex gap-5">
        <FloatingSidebar unreadCount={unreadCount} onClearUnread={() => {}} />

        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar
            title={title}
            workspaceName={settingsData?.settings?.workspace_name}
            streamConnected={connected}
            unreadCount={unreadCount}
            onOpenPalette={commandEnabled ? () => setPaletteOpen(true) : undefined}
            onOpenShortcuts={commandEnabled ? () => setShortcutsOpen(true) : undefined}
            onOpenWhatsNew={tourEnabled ? () => setWhatsNewOpen(true) : undefined}
          />
          <main className="flex-1 min-w-0">
            <Outlet context={{ latestHighlightId }} />
          </main>
        </div>
      </div>
      {commandEnabled && (
        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          shortcutsOpen={shortcutsOpen}
          onShortcutsOpenChange={setShortcutsOpen}
        />
      )}
      {tourEnabled && (
        <>
          <OnboardingTour />
          <WhatsNewModal open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />
        </>
      )}
    </div>
  );
}
