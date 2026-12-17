/**
 * FILE: client/src/components/layout/TopBar.jsx
 * PURPOSE (plain English): Displays the app logo, the current page title, live connection status indicator, and the logged-in user's workspace profile menu.
 * TECHNICAL NOTES: Reads workspace name from `/api/settings` (cached via TanStack Query) and user info from `useAuth()`.
 */

import { useState } from 'react';
import { ChevronDown, LogOut, Radio, Sparkles } from 'lucide-react';
import { useAuth } from '../../api/authContext.jsx';
import { Avatar } from '../ui/index.js';

/**
 * Top navigation header inside the frosted AppShell panel.
 * What: Shows LeadPulse emblem, page title, live SSE pill, and user workspace dropdown.
 * Why: Replicates the clean top bar layout from the reference dashboard.
 * Returns: `<header>` JSX element.
 */
export function TopBar({ title, workspaceName = 'EnerSpace Growth Team', streamConnected = false }) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 pb-5">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-indigoPrimary text-white flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-sm font-extrabold tracking-tight text-indigoPrimary hidden sm:inline">
            LeadPulse
          </span>
        </div>

        <div className="h-5 w-px bg-trackGrey hidden sm:block" aria-hidden="true" />

        <h1 className="text-xl sm:text-2xl font-extrabold text-ink tracking-tight">{title}</h1>
      </div>

      <div className="flex items-center gap-3">
        <div
          title={streamConnected ? 'Real-time SSE stream active' : 'Reconnecting live stream...'}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-white text-xs font-semibold text-muted shadow-xs"
        >
          <Radio
            className={`w-3.5 h-3.5 ${streamConnected ? 'text-emerald-500 animate-pulse' : 'text-amber-500'}`}
          />
          <span>{streamConnected ? 'Live' : 'Syncing'}</span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            className="flex items-center gap-2.5 bg-white/90 hover:bg-white rounded-full pl-1.5 pr-3.5 py-1.5 shadow-card border border-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Avatar name={user?.name} src={user?.avatar_url} size="sm" />
            <div className="text-left hidden md:block">
              <p className="text-xs font-bold text-ink leading-tight">{workspaceName}</p>
              <p className="text-[11px] text-muted leading-tight">
                {user?.name} · {user?.role}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-muted" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-pill border border-trackGrey/60 p-2 z-30"
            >
              <div className="px-3 py-2 border-b border-trackGrey/60 mb-1">
                <p className="text-xs font-bold text-ink truncate">{user?.name}</p>
                <p className="text-[11px] text-muted truncate">{user?.email}</p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
