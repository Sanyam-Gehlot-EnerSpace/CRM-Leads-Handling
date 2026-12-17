/**
 * FILE: client/src/pages/NotificationsPage.jsx
 * PURPOSE (plain English): Full Notifications Center where each user can view unread or all alerts, click through directly to the related lead, mark single or all notifications as read, or delete dismissed alerts.
 * TECHNICAL NOTES: Queries `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`, and `DELETE /api/notifications/:id` via TanStack Query. Adapts to Light, Dark, and High Contrast themes.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow, isValid } from 'date-fns';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  GitMerge,
  RefreshCw,
  Trash2,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '../api/client.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Segmented,
  Skeleton,
  useToast,
} from '../components/ui/index.js';

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
];

const TYPE_META = {
  lead_assigned: { label: 'Assigned', icon: UserCheck, tone: 'indigo' },
  lead_reassigned: { label: 'Reassigned', icon: UserCheck, tone: 'indigo' },
  status_changed: { label: 'Stage Update', icon: RefreshCw, tone: 'green' },
  lead_merged: { label: 'Merged', icon: GitMerge, tone: 'peach' },
  import_completed: { label: 'Import Done', icon: UploadCloud, tone: 'green' },
  import_failed: { label: 'Import Warning', icon: AlertCircle, tone: 'peach' },
  follow_up_due: { label: 'Follow-up Due', icon: Clock, tone: 'peach' },
};

/**
 * Formats a notification timestamp into a human-friendly relative time string.
 * What: Parses ISO string safely and formats via `formatDistanceToNow`.
 * Why: Keeps alert timestamps readable (`5 minutes ago`).
 * Returns: Relative time string.
 */
function formatRelative(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isValid(d) ? formatDistanceToNow(d, { addSuffix: true }) : '';
}

/**
 * Notifications Center page.
 * What: Displays paginated personal notifications with All/Unread toggle, mark-read, mark-all-read, delete, and lead click-through.
 * Why: Replaces the broken bell redirect with a full persistent notification inbox.
 * Returns: Notifications page JSX.
 */
export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);

  const listQuery = useQuery({
    queryKey: ['notifications', 'list', filter, page],
    queryFn: () => apiFetch(`/notifications?filter=${filter}&page=${page}&limit=20`),
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => {
      addToast({ title: 'Action failed', description: err.message, tone: 'error' });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      addToast({
        title: `Marked ${res.updatedCount ?? 0} notifications as read`,
        tone: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Action failed', description: err.message, tone: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiFetch(`/notifications/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      addToast({ title: 'Notification removed', tone: 'info' });
    },
    onError: (err) => {
      addToast({ title: 'Delete failed', description: err.message, tone: 'error' });
    },
  });

  const handleOpenNotification = (notif) => {
    if (!notif.is_read) {
      markReadMutation.mutate(notif.id);
    }
    if (notif.lead_id) {
      navigate(`/leads?lead=${notif.lead_id}`);
    }
  };

  const notifications = listQuery.data?.notifications || [];
  const unreadCount = listQuery.data?.unreadCount || 0;
  const pagination = listQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-indigoPrimary/10 text-indigoPrimary flex items-center justify-center">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-ink">Notifications</h2>
            <p className="text-xs text-muted">
              {unreadCount} unread · {pagination.total} total alerts
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Segmented
            options={FILTER_OPTIONS}
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setPage(1);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={unreadCount === 0 || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Mark all read
          </Button>
        </div>
      </Card>

      {listQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50/95 border border-rose-200 px-4 py-3 text-xs text-rose-700"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Unable to load notifications.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => listQuery.refetch()}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      <Card className="p-0 overflow-hidden">
        {listQuery.isLoading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
            description={
              filter === 'unread'
                ? 'You have zero unread notifications right now.'
                : 'New lead assignments, merges, stage updates, and follow-ups will appear here.'
            }
          />
        ) : (
          <ul className="divide-y divide-trackGrey/60" aria-label="Notification inbox">
            {notifications.map((notif) => {
              const meta = TYPE_META[notif.type] || TYPE_META.lead_assigned;
              const IconComp = meta.icon;
              return (
                <li
                  key={notif.id}
                  className={clsx(
                    'px-5 py-4 flex flex-wrap items-center justify-between gap-3 transition-colors',
                    !notif.is_read ? 'bg-indigoPrimary/[0.04]' : 'hover:bg-surface/60'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(notif)}
                    className="flex items-start gap-3 flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary rounded-xl p-1 -m-1"
                  >
                    <div
                      className={clsx(
                        'w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 mt-0.5',
                        !notif.is_read
                          ? 'bg-indigoPrimary text-white'
                          : 'bg-surface text-muted'
                      )}
                    >
                      <IconComp className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={clsx(
                            'text-sm truncate',
                            !notif.is_read ? 'font-extrabold text-ink' : 'font-semibold text-ink/90'
                          )}
                        >
                          {notif.title}
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {!notif.is_read && (
                          <span
                            aria-label="Unread"
                            className="w-2 h-2 rounded-full bg-accentGreen shrink-0"
                          />
                        )}
                      </div>
                      {notif.body && <p className="text-xs text-muted">{notif.body}</p>}
                      <p className="text-[11px] font-medium text-muted">
                        {formatRelative(notif.created_at)}
                        {notif.lead_name ? ` · Click to view ${notif.lead_name}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!notif.is_read && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Mark "${notif.title}" as read`}
                        disabled={markReadMutation.isPending}
                        onClick={() => markReadMutation.mutate(notif.id)}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark read
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete "${notif.title}"`}
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(notif.id)}
                      className="text-muted hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="px-5 py-3 border-t border-trackGrey/60 flex items-center justify-between text-xs text-muted">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
