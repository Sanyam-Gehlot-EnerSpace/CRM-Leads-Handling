/**
 * FILE: client/src/components/layout/FloatingSidebar.jsx
 * PURPOSE (plain English): Displays the floating pill-shaped icon navigation bar on the left side of the screen (with Notifications and Settings pinned at the bottom), just like the reference design.
 * TECHNICAL NOTES: Highlights the active route with a filled `#3B3F9E` indigo circle. Also renders a responsive mobile bottom bar below `lg` breakpoint.
 */

import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  KanbanSquare,
  LayoutGrid,
  Settings,
  ShieldCheck,
  UploadCloud,
  Users,
  Webhook,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../api/authContext.jsx';
import { PERMISSIONS, can } from '../../config/permissions.js';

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
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.permission || can(user, item.permission)
  );

  return (
    <>
      {/* Desktop Floating Pill Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className="hidden lg:flex flex-col items-center justify-between w-[68px] shrink-0 py-4 px-2 bg-white/90 rounded-[36px] shadow-pill border border-white/80 self-stretch"
      >
        <nav className="flex flex-col items-center gap-2.5">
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
                  'w-11 h-11 rounded-full flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
                  active
                    ? 'bg-indigoPrimary text-white shadow-md scale-105'
                    : 'text-muted hover:text-indigoPrimary hover:bg-surface'
                )}
              >
                <Icon className="w-[19px] h-[19px]" strokeWidth={2} />
              </Link>
            );
          })}
        </nav>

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
        className="lg:hidden fixed bottom-3 left-3 right-3 z-30 bg-white/95 backdrop-blur-md rounded-full shadow-pill border border-white px-3 py-2 flex items-center justify-around"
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
                'w-9 h-9 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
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
            'w-9 h-9 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
            location.pathname === '/settings' ? 'bg-indigoPrimary text-white' : 'text-muted'
          )}
        >
          <Settings className="w-[18px] h-[18px]" />
        </Link>
      </nav>
    </>
  );
}
