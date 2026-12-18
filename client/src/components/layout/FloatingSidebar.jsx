/**
 * FILE: client/src/components/layout/FloatingSidebar.jsx
 * PURPOSE (plain English): Displays the floating pill-shaped icon navigation bar on the left side of the screen (with Notifications and Settings pinned at the bottom), just like the reference design.
 * TECHNICAL NOTES: Highlights the active route with a filled `#3B3F9E` indigo circle. Also renders a responsive mobile bottom bar below `lg` breakpoint.
 */

import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';

const MotionSpan = motion.span;
import {
  BarChart3,
  Bell,
  Bookmark,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  GitMerge,
  KanbanSquare,
  LayoutGrid,
  MessageSquareText,
  Settings,
  ShieldCheck,
  UploadCloud,
  Users,
  Webhook,
} from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../api/authContext.jsx';
import { PERMISSIONS, can } from '../../config/permissions.js';
import { isFeatureEnabled } from '../../config/features.js';
import { SPRING_SNAPPY } from '../../styles/motion.js';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid, match: (loc) => loc.pathname === '/' },
  {
    to: '/leads',
    label: 'Leads',
    icon: Users,
    match: (loc) => loc.pathname === '/leads' && !loc.search.includes('view=kanban'),
  },
  {
    to: '/leads?view=kanban',
    label: 'Pipeline',
    icon: KanbanSquare,
    match: (loc) => loc.pathname === '/leads' && loc.search.includes('view=kanban'),
  },
  {
    to: '/tasks',
    label: 'Tasks',
    icon: CalendarCheck2,
    feature: 'TASKS_CALENDAR',
    match: (loc) => loc.pathname === '/tasks',
  },
  {
    to: '/duplicates',
    label: 'Duplicates',
    icon: GitMerge,
    permission: PERMISSIONS.DUPLICATES_REVIEW,
    feature: 'DUPLICATE_REVIEW',
    match: (loc) => loc.pathname === '/duplicates',
  },
  {
    to: '/templates',
    label: 'Templates',
    icon: MessageSquareText,
    permission: PERMISSIONS.TEMPLATES_READ,
    feature: 'MESSAGE_TEMPLATES',
    match: (loc) => loc.pathname === '/templates',
  },
  {
    to: '/sources',
    label: 'Sources',
    icon: Webhook,
    permission: PERMISSIONS.SOURCES_READ,
    match: (loc) => loc.pathname === '/sources',
  },
  {
    to: '/import',
    label: 'Import',
    icon: UploadCloud,
    permission: PERMISSIONS.IMPORT_RUN,
    match: (loc) => loc.pathname === '/import',
  },
  {
    to: '/analytics',
    label: 'Analytics',
    icon: BarChart3,
    match: (loc) => loc.pathname === '/analytics',
  },
  {
    to: '/reports',
    label: 'Reports',
    icon: FileSpreadsheet,
    permission: PERMISSIONS.REPORTS_RUN,
    feature: 'REPORTS_BUILDER',
    match: (loc) => loc.pathname === '/reports',
  },
  {
    to: '/audit',
    label: 'Audit Logs',
    icon: ShieldCheck,
    permission: PERMISSIONS.AUDIT_READ,
    match: (loc) => loc.pathname === '/audit',
  },
];

/**
 * Renders the floating pill sidebar on desktop and compact bottom nav on mobile/tablet.
 * What: Maps role-filtered navigation links plus bottom-pinned notifications and settings buttons.
 * Why: Matches the floating capsule sidebar geometry while hiding unauthorized routes per role.
 * Returns: Fragment with desktop `<aside>` and mobile `<nav>`.
 */
export function FloatingSidebar({ unreadCount = 0, onClearUnread }) {
  const location = useLocation();
  const { user } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const viewsQuery = useQuery({
    queryKey: ['views'],
    queryFn: () => apiFetch('/views'),
    enabled: Boolean(user) && isFeatureEnabled(user, 'TAGS_SAVED_VIEWS'),
    staleTime: 30_000,
  });

  const pinnedViews = (viewsQuery.data?.views || []).filter((v) => v.is_pinned).slice(0, 4);

  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      (!item.permission || can(user, item.permission)) &&
      (!item.feature || isFeatureEnabled(user, item.feature))
  );

  return (
    <>
      {/* Desktop Floating Pill Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={clsx(
          'hidden lg:flex flex-col justify-between shrink-0 py-4 px-2.5 bg-white/90 rounded-[36px] shadow-pill border border-white/80 self-stretch transition-all duration-200',
          expanded ? 'w-[184px] items-stretch' : 'w-[68px] items-center'
        )}
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className="w-8 h-8 mx-auto rounded-full bg-surface hover:bg-trackGrey/70 flex items-center justify-center text-muted hover:text-indigoPrimary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            {expanded ? (
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <nav className="flex flex-col gap-2">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = item.match(location);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'relative h-11 rounded-full flex items-center gap-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
                    expanded ? 'px-3.5 justify-start' : 'w-11 justify-center',
                    active ? 'text-white' : 'text-muted hover:text-indigoPrimary hover:bg-surface'
                  )}
                >
                  {active && (
                    <MotionSpan
                      layoutId="sidebar-active-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-indigoPrimary shadow-depth-3"
                    />
                  )}
                  <Icon className="relative z-10 w-[19px] h-[19px] shrink-0" strokeWidth={2} />
                  {expanded && (
                    <span className="relative z-10 text-xs font-bold truncate">{item.label}</span>
                  )}
                </Link>
              );
            })}

            {pinnedViews.map((pv) => {
              const targetUrl = `/leads?viewId=${pv.id}`;
              const active = location.search.includes(`viewId=${pv.id}`);
              return (
                <Link
                  key={pv.id}
                  to={targetUrl}
                  title={`Pinned view: ${pv.name}`}
                  aria-label={`Pinned view: ${pv.name}`}
                  className={clsx(
                    'relative h-9 rounded-full flex items-center gap-2 transition-colors text-xs font-semibold',
                    expanded ? 'px-3.5 justify-start' : 'w-11 justify-center',
                    active
                      ? 'bg-indigoPrimary/15 text-indigoPrimary'
                      : 'text-muted hover:text-indigoPrimary hover:bg-surface'
                  )}
                >
                  <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {expanded && <span className="truncate">{pv.name}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2.5 pt-4 border-t border-trackGrey/60">
          <Link
            to="/notifications"
            onClick={onClearUnread}
            title="Notifications"
            aria-label={`Notifications (${unreadCount} unread)`}
            aria-current={location.pathname === '/notifications' ? 'page' : undefined}
            className={clsx(
              'relative w-11 h-11 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
              location.pathname === '/notifications'
                ? 'bg-indigoPrimary text-white shadow-md'
                : 'text-muted hover:text-indigoPrimary hover:bg-surface'
            )}
          >
            <Bell className="w-[19px] h-[19px]" strokeWidth={2} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accentGreen text-[#1E2140] text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>

          <Link
            to="/settings"
            title="Settings"
            aria-label="Settings"
            aria-current={location.pathname === '/settings' ? 'page' : undefined}
            className={clsx(
              'w-11 h-11 rounded-full flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
              location.pathname === '/settings'
                ? 'bg-indigoPrimary text-white shadow-md'
                : 'text-muted hover:text-indigoPrimary hover:bg-surface'
            )}
          >
            <Settings className="w-[19px] h-[19px]" strokeWidth={2} />
          </Link>
        </div>
      </aside>

      {/* Mobile / Tablet Bottom Floating Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-[var(--z-popover)] bg-white/95 backdrop-blur-md rounded-full shadow-pill border border-white px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = item.match(location);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'w-10 h-10 shrink-0 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
                active ? 'bg-indigoPrimary text-white' : 'text-muted'
              )}
            >
              <Icon className="w-[18px] h-[18px]" />
            </Link>
          );
        })}
        <Link
          to="/settings"
          aria-label="Settings"
          aria-current={location.pathname === '/settings' ? 'page' : undefined}
          className={clsx(
            'w-10 h-10 shrink-0 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
            location.pathname === '/settings' ? 'bg-indigoPrimary text-white' : 'text-muted'
          )}
        >
          <Settings className="w-[18px] h-[18px]" />
        </Link>
      </nav>
    </>
  );
}
