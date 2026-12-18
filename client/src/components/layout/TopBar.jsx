/**
 * FILE: client/src/components/layout/TopBar.jsx
 * PURPOSE (plain English): Displays the app logo, page title, theme switcher (Light / Dark / High Contrast), live SSE indicator, interactive notifications bell dropdown, and user workspace profile menu.
 * TECHNICAL NOTES: Fetches latest 5 notifications lazily when the Bell popover is opened, supports quick mark-read + click-through, and adapts cleanly across all themes.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Contrast,
  Gift,
  Keyboard,
  LogOut,
  Moon,
  Radio,
  Search,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../api/authContext.jsx';
import { useTheme } from '../../styles/themeContext.jsx';
import { isSoundEnabled, setSoundEnabled } from '../ui/CelebrationEffects.jsx';
import { Avatar } from '../ui/index.js';

const THEME_LABELS = {
  light: { label: 'Light', icon: Sun },
  dark: { label: 'Dark', icon: Moon },
  'high-contrast': { label: 'High Contrast', icon: Contrast },
};

/**
 * Top navigation header inside the frosted AppShell panel.
 * What: Shows LeadPulse emblem, page title, theme switcher, Bell notification dropdown, live SSE pill, and user menu.
 * Why: Gives one-click access to theme accessibility and live notification previews from every page.
 * Returns: `<header>` JSX element.
 */
export function TopBar({
  title,
  workspaceName = 'EnerSpace Growth Team',
  streamConnected = false,
  unreadCount = 0,
  onOpenPalette,
  onOpenShortcuts,
  onOpenWhatsNew,
}) {
  const { user, logout } = useAuth();
  const { theme, cycleTheme } = useTheme();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  const previewQuery = useQuery({
    queryKey: ['notifications', 'preview'],
    queryFn: () => apiFetch('/notifications?filter=all&page=1&limit=5'),
    enabled: bellOpen,
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const currentTheme = THEME_LABELS[theme] || THEME_LABELS.light;
  const ThemeIcon = currentTheme.icon;
  const recentNotifications = previewQuery.data?.notifications || [];

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] flex flex-wrap items-center justify-between gap-4 pb-4 mb-2 backdrop-blur-md">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-indigoPrimary text-white flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-sm font-extrabold tracking-tight text-indigoPrimary hidden sm:inline">
            LeadPulse
          </span>
        </div>

        <div className="h-5 w-px bg-trackGrey hidden sm:block" aria-hidden="true" />

        <h1 className="text-xl sm:text-2xl font-extrabold text-ink tracking-tight">{title}</h1>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {onOpenPalette && (
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette (Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 border border-white text-xs font-semibold text-muted hover:text-indigoPrimary hover:bg-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Search className="w-3.5 h-3.5 text-indigoPrimary" aria-hidden="true" />
            <span>Search</span>
            <kbd className="px-1.5 py-0.5 rounded bg-surface text-[10px] font-mono font-bold text-ink">
              ⌘K
            </kbd>
          </button>
        )}

        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="hidden md:inline-flex w-9 h-9 rounded-full bg-white/85 border border-white items-center justify-center text-muted hover:text-indigoPrimary hover:bg-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Keyboard className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {onOpenWhatsNew && (
          <button
            type="button"
            onClick={onOpenWhatsNew}
            title="What's New in LeadPulse"
            aria-label="What's New in LeadPulse"
            className="hidden lg:inline-flex w-9 h-9 rounded-full bg-white/85 border border-white items-center justify-center text-muted hover:text-indigoPrimary hover:bg-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Gift className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setSoundOn((prev) => setSoundEnabled(!prev))}
          title={soundOn ? 'Mute alert sounds' : 'Enable subtle alert chime'}
          aria-label={soundOn ? 'Mute alert sounds' : 'Enable subtle alert chime'}
          className="hidden sm:inline-flex w-9 h-9 rounded-full bg-white/85 border border-white items-center justify-center text-muted hover:text-indigoPrimary hover:bg-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
        >
          {soundOn ? (
            <Volume2 className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
          ) : (
            <VolumeX className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={cycleTheme}
          title={`Switch theme (current: ${currentTheme.label})`}
          aria-label={`Switch theme, current theme is ${currentTheme.label}`}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full bg-white/85 border border-white text-xs font-semibold text-ink shadow-xs hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
        >
          <ThemeIcon className="w-3.5 h-3.5 text-indigoPrimary" aria-hidden="true" />
          <span className="hidden md:inline">{currentTheme.label}</span>
        </button>

        {/* Bell Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setBellOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            aria-expanded={bellOpen}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative w-9 h-9 rounded-full bg-white/85 border border-white flex items-center justify-center text-ink hover:bg-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Bell className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accentGreen text-[#1E2140] text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {bellOpen && (
            <div
              role="dialog"
              aria-label="Recent notifications"
              className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-pill border border-trackGrey/60 p-3 z-[var(--z-popover)] space-y-2"
            >
              <div className="flex items-center justify-between px-1 pb-2 border-b border-trackGrey/60">
                <span className="text-xs font-extrabold text-ink">
                  Notifications ({unreadCount})
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllMutation.mutate()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigoPrimary hover:underline"
                  >
                    <CheckCheck className="w-3 h-3" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </div>

              {previewQuery.isLoading ? (
                <p className="text-xs text-muted py-4 text-center">Loading alerts...</p>
              ) : recentNotifications.length === 0 ? (
                <p className="text-xs text-muted py-4 text-center">No notifications yet.</p>
              ) : (
                <ul className="space-y-1 max-h-64 overflow-y-auto">
                  {recentNotifications.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!item.is_read) markReadMutation.mutate(item.id);
                          setBellOpen(false);
                          navigate(item.lead_id ? `/leads?lead=${item.lead_id}` : '/notifications');
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors ${
                          !item.is_read
                            ? 'bg-indigoPrimary/8 hover:bg-indigoPrimary/12'
                            : 'hover:bg-surface'
                        }`}
                      >
                        <p className="font-bold text-ink truncate">{item.title}</p>
                        {item.body && <p className="text-[11px] text-muted truncate">{item.body}</p>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-2 border-t border-trackGrey/60 text-center">
                <Link
                  to="/notifications"
                  onClick={() => setBellOpen(false)}
                  className="text-xs font-bold text-indigoPrimary hover:underline"
                >
                  View all notifications
                </Link>
              </div>
            </div>
          )}
        </div>

        <div
          title={streamConnected ? 'Real-time SSE stream active' : 'Reconnecting live stream...'}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-white text-xs font-semibold text-muted shadow-xs"
        >
          <Radio
            className={`w-3.5 h-3.5 ${streamConnected ? 'text-emerald-500 animate-pulse' : 'text-amber-500'}`}
            aria-hidden="true"
          />
          <span>{streamConnected ? 'Live' : 'Syncing'}</span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setBellOpen(false);
            }}
            aria-expanded={menuOpen}
            aria-label="Open workspace account menu"
            className="flex items-center gap-2.5 bg-white/90 hover:bg-white rounded-full pl-1.5 pr-3.5 py-1.5 shadow-card border border-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Avatar name={user?.name} src={user?.avatar_url} size="sm" />
            <div className="text-left hidden md:block">
              <p className="text-xs font-bold text-ink leading-tight">{workspaceName}</p>
              <p className="text-[11px] text-muted leading-tight">
                {user?.name} · {user?.role}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-pill border border-trackGrey/60 p-2 z-[var(--z-popover)]"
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
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
