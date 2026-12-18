/**
 * FILE: client/src/pages/TasksPage.jsx
 * PURPOSE (plain English): Provides reps and managers with a unified follow-up task queue (Today, Upcoming, Overdue, Completed) and an interactive Week/Month calendar view.
 * TECHNICAL NOTES: Connects to `GET /api/tasks`, `GET /api/tasks/calendar`, `POST /api/tasks`, `PATCH /api/tasks/:id`, and `DELETE /api/tasks/:id` with role-aware assignment controls.
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isValid } from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ListTodo,
  Phone,
  Mail,
  Users,
  Plus,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  ScoreBadge,
  Segmented,
  Select,
  Skeleton,
  Surface3D,
  useToast,
} from '../components/ui/index.js';
/**
 * Formats an ISO timestamp into a short readable date & time string.
 * What: Parses ISO strings safely with `date-fns`.
 * Why: Displays task due times consistently without invalid date errors.
 * Returns: Formatted date string or `—`.
 */
function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isValid(d) ? format(d, 'MMM d, yyyy · h:mm a') : '—';
}

const SCOPE_TABS = [
  { key: 'today', label: 'Today' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All Tasks' },
];

const PRIORITY_TONES = {
  urgent: 'rose',
  high: 'amber',
  medium: 'indigo',
  low: 'neutral',
};

const TYPE_ICONS = {
  call: Phone,
  email: Mail,
  meeting: Users,
  custom: Clock,
};

/**
 * Generates an ISO datetime-local default string 2 hours from now or at 10:00 AM on a chosen day.
 * What: Formats `YYYY-MM-DDTHH:mm` in local browser time for HTML datetime-local input.
 * Why: Prevents submitting past timestamps while speeding up task creation.
 * Returns: Local datetime string.
 */
function toLocalDatetimeValue(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}T${pad(
    dateObj.getHours()
  )}:${pad(dateObj.getMinutes())}`;
}

/**
 * Builds matrix of calendar days for either a Month or 7-day Week view.
 * What: Computes ordered `Date` objects starting Monday for the selected anchor date.
 * Why: Powers both Month and Week views without pulling in heavy external calendar packages.
 * Returns: Array of `{ date, key, inMonth }`.
 */
function buildCalendarDays(anchorDate, calMode) {
  const d = new Date(anchorDate);
  d.setHours(0, 0, 0, 0);

  if (calMode === 'week') {
    const dayOfWeek = (d.getDay() + 6) % 7; // Monday = 0
    const monday = new Date(d);
    monday.setDate(d.getDate() - dayOfWeek);
    return Array.from({ length: 7 }, (_, i) => {
      const cell = new Date(monday);
      cell.setDate(monday.getDate() + i);
      return {
        date: cell,
        key: cell.toISOString().slice(0, 10),
        inMonth: true,
      };
    });
  }

  const year = d.getFullYear();
  const month = d.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  return Array.from({ length: 42 }, (_, i) => {
    const cell = new Date(gridStart);
    cell.setDate(gridStart.getDate() + i);
    return {
      date: cell,
      key: cell.toISOString().slice(0, 10),
      inMonth: cell.getMonth() === month,
    };
  });
}

/**
 * Tasks & Follow-up Calendar page.
 * What: Manages personal or team tasks across List queues and interactive Month/Week calendar views.
 * Why: Gives sales reps zero-leakage follow-up execution and deadline visibility.
 * Returns: TasksPage JSX.
 */
export function TasksPage() {
  const { user } = useAuth();
  const canAssign = can(user, PERMISSIONS.TASKS_ASSIGN);
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  const [viewMode, setViewMode] = useState('list');
  const [scope, setScope] = useState('today');
  const [calMode, setCalMode] = useState('month');
  const [calAnchor, setCalAnchor] = useState(() => new Date());
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState('call');
  const [priority, setPriority] = useState('medium');
  const [dueLocal, setDueLocal] = useState(() =>
    toLocalDatetimeValue(new Date(Date.now() + 3_600_000))
  );
  const [assignedTo, setAssignedTo] = useState('');
  const [leadId, setLeadId] = useState('');

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'list', scope],
    queryFn: () => apiFetch(`/tasks?scope=${scope}&limit=50`),
  });

  const calDays = useMemo(() => buildCalendarDays(calAnchor, calMode), [calAnchor, calMode]);
  const calFrom = calDays[0]?.key;
  const calTo = calDays[calDays.length - 1]?.key;

  const calendarQuery = useQuery({
    queryKey: ['tasks', 'calendar', calFrom, calTo],
    queryFn: () => apiFetch(`/tasks/calendar?from=${calFrom}&to=${calTo}`),
    enabled: viewMode === 'calendar' && Boolean(calFrom && calTo),
  });

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch('/users'),
    enabled: canAssign,
    staleTime: 60_000,
  });

  const leadsQuery = useQuery({
    queryKey: ['leads', 'quick-list'],
    queryFn: () => apiFetch('/leads?limit=40&sort=score_desc'),
    staleTime: 30_000,
  });

  const createMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      setTitle('');
      setLeadId('');
      setShowCreate(false);
      addToast({ title: 'Follow-up task scheduled', tone: 'success' });
    },
    onError: (err) => {
      addToast({
        title: 'Could not create task',
        description: err.message || 'Check your inputs',
        tone: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      if (vars.patch.status === 'completed') {
        queryClient.invalidateQueries({ queryKey: ['leads'] });
        addToast({ title: 'Task completed', tone: 'success' });
      }
    },
    onError: (err) => {
      addToast({ title: 'Update failed', description: err.message, tone: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiFetch(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      addToast({ title: 'Task deleted', tone: 'info' });
    },
    onError: (err) => {
      addToast({ title: 'Could not delete task', description: err.message, tone: 'error' });
    },
  });

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const dueIso = new Date(dueLocal).toISOString();
    createMutation.mutate({
      title: title.trim(),
      type,
      priority,
      due_at: dueIso,
      lead_id: leadId || null,
      assigned_to: canAssign && assignedTo ? assignedTo : null,
    });
  };

  const shiftCalendar = (dir) => {
    const next = new Date(calAnchor);
    if (calMode === 'week') {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setCalAnchor(next);
  };

  const tasks = tasksQuery.data?.tasks || [];
  const counts = tasksQuery.data?.counts || {};

  const tasksByDay = useMemo(() => {
    const list = calendarQuery.data?.tasks || [];
    const map = {};
    for (const t of list) {
      const k = new Date(t.due_at).toISOString().slice(0, 10);
      if (!map[k]) map[k] = [];
      map[k].push(t);
    }
    return map;
  }, [calendarQuery.data]);

  const users = usersQuery.data?.users || [];
  const leads = leadsQuery.data?.leads || [];

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink tracking-tight">
            Tasks &amp; Follow-up Calendar
          </h2>
          <p className="text-xs text-muted">
            Never miss a callback, meeting, or SLA window across your pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Segmented
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'list', label: 'Queue List' },
              { value: 'calendar', label: 'Calendar' },
            ]}
          />
          <Button onClick={() => setShowCreate((prev) => !prev)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            {showCreate ? 'Close' : 'New Task'}
          </Button>
        </div>
      </div>

      {/* Create Task Card */}
      {showCreate && (
        <Surface3D elevation={2} className="p-5">
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <h3 className="text-sm font-extrabold text-ink">Schedule Follow-up Task</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <Input
                id="task-title"
                label="Task Title"
                placeholder="e.g. Call decision-maker about pricing"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />

              <Select
                id="task-type"
                label="Activity Type"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="call">Phone Call</option>
                <option value="email">Email Outreach</option>
                <option value="meeting">Demo / Meeting</option>
                <option value="custom">Custom Follow-up</option>
              </Select>

              <Select
                id="task-priority"
                label="Priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>

              <Input
                id="task-due"
                label="Due Date & Time"
                type="datetime-local"
                min={toLocalDatetimeValue(new Date())}
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                required
              />

              <Select
                id="task-lead"
                label="Link to Lead (Optional)"
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
              >
                <option value="">General pipeline task</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name} ({l.score ?? 0})
                  </option>
                ))}
              </Select>

              {canAssign && (
                <Select
                  id="task-assignee"
                  label="Assign To"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                >
                  <option value="">Assign to me ({user?.name})</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!title.trim() || createMutation.isPending}>
                {createMutation.isPending ? 'Scheduling...' : 'Create Task'}
              </Button>
            </div>
          </form>
        </Surface3D>
      )}

      {viewMode === 'list' ? (
        <div className="space-y-4">
          {/* Scope Tabs */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Task queue tabs">
            {SCOPE_TABS.map((tab) => {
              const active = scope === tab.key;
              const badgeCount = counts[tab.key] ?? 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setScope(tab.key)}
                  className={clsx(
                    'inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
                    active
                      ? 'bg-indigoPrimary text-white border-indigoPrimary shadow-depth-2'
                      : 'bg-white text-ink border-trackGrey hover:border-indigoPrimary/60'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={clsx(
                      'px-1.5 py-0.5 rounded-full text-[10px] font-extrabold',
                      active
                        ? 'bg-white/20 text-white'
                        : tab.key === 'overdue' && badgeCount > 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-surface text-muted'
                    )}
                  >
                    {badgeCount}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Task Rows */}
          {tasksQuery.isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-2xl" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <Card>
              <EmptyState
                icon={ListTodo}
                title={`No ${scope === 'all' ? '' : `${scope} `}tasks`}
                description="Schedule a callback, demo, or follow-up reminder to keep leads moving."
              />
            </Card>
          ) : (
            <div className="space-y-2.5">
              {tasks.map((task) => {
                const TypeIcon = TYPE_ICONS[task.type] || Clock;
                const isDone = task.status === 'completed';
                const isOverdue = !isDone && new Date(task.due_at).getTime() < Date.now();
                return (
                  <Surface3D
                    key={task.id}
                    elevation={1}
                    className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                        disabled={updateMutation.isPending}
                        onClick={() =>
                          updateMutation.mutate({
                            id: task.id,
                            patch: { status: isDone ? 'pending' : 'completed' },
                          })
                        }
                        className="w-9 h-9 -m-2 sm:m-0 sm:w-6 sm:h-6 inline-flex items-center justify-center rounded-full shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
                      >
                        <span
                          aria-hidden="true"
                          className={clsx(
                            'w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors',
                            isDone
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'border-trackGrey hover:border-indigoPrimary bg-surface'
                          )}
                        >
                          {isDone && <Check className="w-3 h-3" aria-hidden="true" />}
                        </span>
                      </button>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={clsx(
                              'text-sm font-bold text-ink',
                              isDone && 'line-through text-muted'
                            )}
                          >
                            {task.title}
                          </span>
                          <Badge tone={PRIORITY_TONES[task.priority] || 'neutral'}>
                            {task.priority}
                          </Badge>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted bg-surface px-2 py-0.5 rounded-full">
                            <TypeIcon className="w-3 h-3" aria-hidden="true" />
                            {task.type}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                          <span className={clsx(isOverdue && 'text-rose-600 font-bold')}>
                            Due: {formatDateTime(task.due_at)}
                            {isOverdue ? ' (Overdue)' : ''}
                          </span>
                          {task.assignee_name && <span>Owner: {task.assignee_name}</span>}
                          {task.lead_id && task.lead_name && (
                            <Link
                              to={`/leads?lead=${task.lead_id}`}
                              className="inline-flex items-center gap-1 font-semibold text-indigoPrimary hover:underline"
                            >
                              {task.lead_name}
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </Link>
                          )}
                          {task.lead_temperature && (
                            <ScoreBadge
                              compact
                              score={0}
                              temperature={task.lead_temperature}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete task ${task.title}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(task.id)}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </Surface3D>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Calendar View */
        <Card className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-ink">
                {calAnchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <Segmented
                value={calMode}
                onChange={setCalMode}
                options={[
                  { value: 'month', label: 'Month' },
                  { value: 'week', label: 'Week' },
                ]}
              />
              <Button variant="secondary" size="sm" onClick={() => shiftCalendar(-1)} aria-label="Previous period">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setCalAnchor(new Date())}>
                Today
              </Button>
              <Button variant="secondary" size="sm" onClick={() => shiftCalendar(1)} aria-label="Next period">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-muted uppercase tracking-wider">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calDays.map((cell) => {
              const dayTasks = tasksByDay[cell.key] || [];
              const todayKey = new Date().toISOString().slice(0, 10);
              const isToday = cell.key === todayKey;
              return (
                <div
                  key={cell.key}
                  onClick={() => {
                    const targetDate = new Date(cell.date);
                    targetDate.setHours(10, 0, 0, 0);
                    if (targetDate.getTime() >= Date.now()) {
                      setDueLocal(toLocalDatetimeValue(targetDate));
                      setShowCreate(true);
                    }
                  }}
                  className={clsx(
                    'min-h-[92px] rounded-2xl border p-2 transition-colors cursor-pointer space-y-1',
                    isToday
                      ? 'border-indigoPrimary bg-indigoPrimary/[0.06]'
                      : cell.inMonth
                      ? 'border-trackGrey/70 bg-surface/50 hover:border-indigoPrimary/40'
                      : 'border-trackGrey/40 bg-surface/20 opacity-55'
                  )}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className={isToday ? 'text-indigoPrimary' : 'text-ink'}>
                      {cell.date.getDate()}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="text-[10px] text-muted">{dayTasks.length}</span>
                    )}
                  </div>

                  <div className="space-y-1">
                    {dayTasks.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateMutation.mutate({
                            id: t.id,
                            patch: { status: t.status === 'completed' ? 'pending' : 'completed' },
                          });
                        }}
                        className={clsx(
                          'w-full text-left px-1.5 py-0.5 rounded-lg text-[10px] font-semibold truncate block',
                          t.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 line-through'
                            : new Date(t.due_at).getTime() < Date.now()
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-indigoPrimary/12 text-indigoPrimary'
                        )}
                      >
                        {t.title}
                      </button>
                    ))}
                    {dayTasks.length > 3 && (
                      <span className="text-[10px] font-semibold text-muted block px-1">
                        +{dayTasks.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
