/**
 * FILE: client/src/components/layout/CommandPalette.jsx
 * PURPOSE (plain English): Provides a global Ctrl/Cmd+K command palette for searching leads, navigating pages, and running permission-aware quick actions, plus a '?' keyboard shortcuts guide.
 * TECHNICAL NOTES: Supports arrow-key navigation, debounced lead search (`GET /api/leads?q=...`), two-key navigation chords (`g d`, `g l`, `g t`, `g a`), and ignores typing inside inputs/textareas.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  Command,
  FileSpreadsheet,
  GitMerge,
  KanbanSquare,
  Keyboard,
  LayoutGrid,
  MessageSquareText,
  Search,
  Settings,
  ShieldCheck,
  SunMoon,
  UploadCloud,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../api/authContext.jsx';
import { useTheme } from '../../styles/themeContext.jsx';
import { PERMISSIONS, can } from '../../config/permissions.js';
import { isFeatureEnabled } from '../../config/features.js';
import { ScoreBadge } from '../ui/index.js';

const SHORTCUTS_LIST = [
  { keys: 'Ctrl / ⌘ + K', desc: 'Open Global Command Palette' },
  { keys: '?', desc: 'Open Keyboard Shortcuts guide' },
  { keys: 'g then d', desc: 'Jump to Dashboard' },
  { keys: 'g then l', desc: 'Jump to Leads Directory' },
  { keys: 'g then k', desc: 'Jump to Kanban Pipeline' },
  { keys: 'g then t', desc: 'Jump to Tasks & Calendar' },
  { keys: 'Esc', desc: 'Close Command Palette or modal' },
];

/**
 * Checks whether keyboard focus is currently inside a form field or editable region.
 * What: Inspects `event.target` tag name and `contentEditable`.
 * Why: Prevents single-key shortcuts (`?`, `g d`) from firing while the user is typing.
 * Returns: Boolean.
 */
function isTypingElement(target) {
  if (!target) return false;
  const tag = target.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Global Command Palette (`Ctrl/Cmd + K`) and Keyboard Shortcuts Modal (`?`).
 * What: Renders modal overlay when open with instant search over pages, actions, themes, and matching leads.
 * Why: Speeds up daily navigation for power users while respecting RBAC permissions and reduced motion.
 * Returns: Modal JSX (or null when closed).
 */
export function CommandPalette({ open, onOpenChange, shortcutsOpen, onShortcutsOpenChange }) {
  const navigate = useNavigate();
  const { user } = useAuth({ optional: true }) || {};
  const { setTheme } = useTheme();
  const [queryText, setQueryText] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const gChordRef = useRef(false);

  const staticCommands = useMemo(() => {
    const items = [
      { id: 'nav-dash', group: 'Pages', label: 'Go to Dashboard', icon: LayoutGrid, run: () => navigate('/') },
      { id: 'nav-leads', group: 'Pages', label: 'Go to Leads Directory', icon: Users, run: () => navigate('/leads') },
      { id: 'nav-kanban', group: 'Pages', label: 'Go to Pipeline Kanban', icon: KanbanSquare, run: () => navigate('/leads?view=kanban') },
      { id: 'nav-analytics', group: 'Pages', label: 'Go to Analytics', icon: BarChart3, run: () => navigate('/analytics') },
      { id: 'nav-settings', group: 'Pages', label: 'Go to Workspace Settings', icon: Settings, run: () => navigate('/settings') },
    ];

    if (isFeatureEnabled(user, 'TASKS_CALENDAR')) {
      items.push({
        id: 'nav-tasks',
        group: 'Pages',
        label: 'Go to Tasks & Calendar',
        icon: CalendarCheck2,
        run: () => navigate('/tasks'),
      });
    }
    if (can(user, PERMISSIONS.DUPLICATES_REVIEW) && isFeatureEnabled(user, 'DUPLICATE_REVIEW')) {
      items.push({
        id: 'nav-duplicates',
        group: 'Pages',
        label: 'Review Duplicate Candidates',
        icon: GitMerge,
        run: () => navigate('/duplicates'),
      });
    }
    if (can(user, PERMISSIONS.TEMPLATES_READ) && isFeatureEnabled(user, 'MESSAGE_TEMPLATES')) {
      items.push({
        id: 'nav-templates',
        group: 'Pages',
        label: 'Open Message Templates',
        icon: MessageSquareText,
        run: () => navigate('/templates'),
      });
    }
    if (can(user, PERMISSIONS.SOURCES_READ)) {
      items.push({
        id: 'nav-sources',
        group: 'Pages',
        label: 'Manage Lead Sources & Webhooks',
        icon: Webhook,
        run: () => navigate('/sources'),
      });
    }
    if (can(user, PERMISSIONS.IMPORT_RUN)) {
      items.push({
        id: 'nav-import',
        group: 'Actions',
        label: 'Run Bulk CSV / JSON Lead Import',
        icon: UploadCloud,
        run: () => navigate('/import'),
      });
    }
    if (can(user, PERMISSIONS.REPORTS_RUN) && isFeatureEnabled(user, 'REPORTS_BUILDER')) {
      items.push({
        id: 'nav-reports',
        group: 'Pages',
        label: 'Build CSV / PDF Reports',
        icon: FileSpreadsheet,
        run: () => navigate('/reports'),
      });
    }
    if (can(user, PERMISSIONS.AUDIT_READ)) {
      items.push({
        id: 'nav-audit',
        group: 'Pages',
        label: 'Inspect Audit Logs',
        icon: ShieldCheck,
        run: () => navigate('/audit'),
      });
    }
    if (can(user, PERMISSIONS.LEADS_READ_ALL) || can(user, PERMISSIONS.LEADS_READ_OWN)) {
      items.push({
        id: 'filter-hot',
        group: 'Actions',
        label: 'Filter Hot Leads (Score 70+)',
        icon: ArrowRight,
        run: () => navigate('/leads?temperature=hot&sort=score_desc'),
      });
    }

    items.push(
      { id: 'theme-light', group: 'Theme', label: 'Switch Theme: Light Pastel', icon: SunMoon, run: () => setTheme('light') },
      { id: 'theme-dark', group: 'Theme', label: 'Switch Theme: Dark Slate', icon: SunMoon, run: () => setTheme('dark') },
      { id: 'theme-hc', group: 'Theme', label: 'Switch Theme: High Contrast (AAA)', icon: SunMoon, run: () => setTheme('high-contrast') },
      {
        id: 'help-keys',
        group: 'Help',
        label: 'Show Keyboard Shortcuts (?)',
        icon: Keyboard,
        run: () => onShortcutsOpenChange(true),
      }
    );
    return items;
  }, [navigate, onShortcutsOpenChange, setTheme, user]);

  const trimmed = queryText.trim();
  const leadsSearchQuery = useQuery({
    queryKey: ['command-palette-leads', trimmed],
    queryFn: () => apiFetch(`/leads?q=${encodeURIComponent(trimmed)}&limit=6`),
    enabled: open && trimmed.length >= 2,
    staleTime: 10_000,
  });

  const leadCommands = useMemo(() => {
    if (trimmed.length < 2) return [];
    const list = leadsSearchQuery.data?.leads || [];
    return list.map((l) => ({
      id: `lead-${l.id}`,
      group: 'Matching Leads',
      label: l.full_name,
      sublabel: [l.email || l.phone_e164, l.source_name].filter(Boolean).join(' · '),
      score: l.score,
      temperature: l.temperature,
      icon: Users,
      run: () => navigate(`/leads?lead=${l.id}`),
    }));
  }, [leadsSearchQuery.data, navigate, trimmed]);

  const filteredCommands = useMemo(() => {
    const q = trimmed.toLowerCase();
    const matchedStatic = q
      ? staticCommands.filter(
          (item) =>
            item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
        )
      : staticCommands;
    return [...leadCommands, ...matchedStatic];
  }, [leadCommands, staticCommands, trimmed]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed, open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQueryText('');
    }
  }, [open]);

  useEffect(() => {
    let chordTimer = null;

    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onShortcutsOpenChange(false);
        onOpenChange(!open);
        return;
      }

      if (e.key === 'Escape') {
        if (open) onOpenChange(false);
        if (shortcutsOpen) onShortcutsOpenChange(false);
        return;
      }

      if (isTypingElement(e.target) || open) return;

      if ((e.key === '?' || (e.key === '/' && e.shiftKey)) && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        onShortcutsOpenChange(!shortcutsOpen);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gChordRef.current = true;
        clearTimeout(chordTimer);
        chordTimer = setTimeout(() => {
          gChordRef.current = false;
        }, 900);
        return;
      }

      if (gChordRef.current) {
        gChordRef.current = false;
        clearTimeout(chordTimer);
        if (lower === 'd') navigate('/');
        else if (lower === 'l') navigate('/leads');
        else if (lower === 'k') navigate('/leads?view=kanban');
        else if (lower === 't' && isFeatureEnabled(user, 'TASKS_CALENDAR')) navigate('/tasks');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(chordTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [navigate, onOpenChange, onShortcutsOpenChange, open, shortcutsOpen, user]);

  const handlePaletteKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredCommands.length ? (prev + 1) % filteredCommands.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredCommands.length
          ? (prev - 1 + filteredCommands.length) % filteredCommands.length
          : 0
      );
    } else if (e.key === 'Enter' && filteredCommands[activeIndex]) {
      e.preventDefault();
      const chosen = filteredCommands[activeIndex];
      onOpenChange(false);
      chosen.run();
    }
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] bg-ink/35 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
          onClick={() => onOpenChange(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Global Command Palette"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handlePaletteKeyDown}
            className="w-full max-w-xl bg-white rounded-3xl shadow-depth-5 border border-trackGrey/80 overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-trackGrey/60">
              <Search className="w-4 h-4 text-indigoPrimary shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search leads (2+ chars), jump to pages, or run an action..."
                aria-label="Command palette search"
                className="flex-1 bg-transparent text-sm font-medium text-ink placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                aria-label="Close command palette"
                onClick={() => onOpenChange(false)}
                className="p-1 rounded-full text-muted hover:text-ink hover:bg-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredCommands.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted">
                  No matching commands or leads found.
                </p>
              ) : (
                filteredCommands.map((cmd, idx) => {
                  const Icon = cmd.icon;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onOpenChange(false);
                        cmd.run();
                      }}
                      className={clsx(
                        'w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-left transition-colors',
                        active
                          ? 'bg-indigoPrimary text-white'
                          : 'text-ink hover:bg-surface/80'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={clsx('w-4 h-4 shrink-0', active ? 'text-white' : 'text-indigoPrimary')}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{cmd.label}</p>
                          {cmd.sublabel && (
                            <p
                              className={clsx(
                                'text-[11px] truncate',
                                active ? 'text-white/80' : 'text-muted'
                              )}
                            >
                              {cmd.sublabel}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {cmd.score !== undefined && (
                          <ScoreBadge compact score={cmd.score} temperature={cmd.temperature} />
                        )}
                        <span
                          className={clsx(
                            'text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full',
                            active ? 'bg-white/20 text-white' : 'bg-surface text-muted'
                          )}
                        >
                          {cmd.group}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-trackGrey/60 bg-surface/60 flex items-center justify-between text-[11px] text-muted">
              <span className="inline-flex items-center gap-1">
                <Command className="w-3 h-3" aria-hidden="true" /> Use ↑↓ arrows &amp; Enter
              </span>
              <span>Esc to close · ? for all shortcuts</span>
            </div>
          </div>
        </div>
      )}

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] bg-ink/35 backdrop-blur-xs flex items-center justify-center px-4"
          onClick={() => onShortcutsOpenChange(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard Shortcuts"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl shadow-depth-5 border border-trackGrey/80 p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-trackGrey/60 pb-3">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-ink">Keyboard Shortcuts</h2>
              </div>
              <button
                type="button"
                aria-label="Close keyboard shortcuts"
                onClick={() => onShortcutsOpenChange(false)}
                className="p-1 rounded-full text-muted hover:text-ink hover:bg-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="space-y-2">
              {SHORTCUTS_LIST.map((item) => (
                <li key={item.keys} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-ink font-medium">{item.desc}</span>
                  <kbd className="px-2 py-1 rounded-lg bg-surface border border-trackGrey font-mono text-[11px] font-bold text-indigoPrimary shrink-0">
                    {item.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
