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
  UploadCloud,
  Users,
  Webhook,
} from 'lucide-react';
import clsx from 'clsx';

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
    match: (loc) => loc.pathname === '/sources',
  },
  {
    to: '/import',
    label: 'Import',
    icon: UploadCloud,
    match: (loc) => loc.pathname === '/import',
  },
  {
    to: '/analytics',
    label: 'Analytics',
    icon: BarChart3,
    match: (loc) => loc.pathname === '/analytics',
  },
];

/**
 * Renders the floating pill sidebar on desktop and compact bottom nav on mobile/tablet.
 * What: Maps primary navigation links plus bottom-pinned notifications and settings buttons.
 * Why: Matches the floating capsule sidebar geometry of the reference dashboard.
 * Returns: Fragment with desktop `<aside>` and mobile `<nav>`.
 */
export function FloatingSidebar({ unreadCount = 0, onClearUnread }) {
  const location = useLocation();

  return (
    <>
      {/* Desktop Floating Pill Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className="hidden lg:flex flex-col items-center justify-between w-[68px] shrink-0 py-4 px-2 bg-white/90 rounded-[36px] shadow-pill border border-white/80 self-stretch"
      >
        <nav className="flex flex-col items-center gap-2.5">
          {NAV_ITEMS.map((item) => {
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
            to="/leads?status=new"
            onClick={onClearUnread}
            title="New Lead Alerts"
            aria-label={`New Lead Alerts (${unreadCount} new)`}
            className="relative w-11 h-11 rounded-full flex items-center justify-center text-muted hover:text-indigoPrimary hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Bell className="w-[19px] h-[19px]" strokeWidth={2} />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-accentGreen ring-2 ring-white" />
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
        {NAV_ITEMS.map((item) => {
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
