/**
 * FILE: client/src/components/leads/LeadDrawer.jsx
 * PURPOSE (plain English): Slide-over inspector showing everything about one lead — contact details, pipeline status & owner controls, UTM attribution, raw webhook JSON, team notes, and the full audit timeline.
 * TECHNICAL NOTES: Fetches `GET /api/leads/:id` on demand via TanStack Query and executes `PATCH /api/leads/:id` and `POST /api/leads/:id/notes` mutations with toast feedback and cache invalidation.
 */

import { memo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isValid } from 'date-fns';
import {
  Activity,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  GitMerge,
  Globe,
  Mail,
  MessageSquarePlus,
  Phone,
  Plus,
  Send,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../api/authContext.jsx';
import { PERMISSIONS, can } from '../../config/permissions.js';
import { isFeatureEnabled } from '../../config/features.js';
import {
  Avatar,
  Button,
  Card,
  Drawer,
  ScoreBadge,
  Select,
  Skeleton,
  SlaBadge,
  StatusBadge,
  Textarea,
  useToast,
} from '../ui/index.js';
import { triggerConfetti } from '../ui/CelebrationEffects.jsx';
import { STATUS_META } from '../../styles/tokens.js';

const STATUS_KEYS = Object.keys(STATUS_META);

/**
 * Formats an ISO timestamp for drawer metadata, notes, and activity items.
 * What: Parses timestamp and renders `MMM d, yyyy · h:mm a`.
 * Why: Handles missing or malformed dates safely.
 * Returns: Human-readable timestamp string.
 */
function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isValid(d) ? format(d, 'MMM d, yyyy · h:mm a') : '—';
}

/**
 * Converts a database activity type and metadata payload into a readable sentence.
 * What: Maps `created`, `merged`, `status_changed`, `assigned`, `note_added`, and `updated` into clear descriptions.
 * Why: Makes the audit log immediately understandable to non-technical sales reps.
 * Returns: Descriptive string.
 */
function describeActivity(activity) {
  const meta = activity.meta || {};
  switch (activity.type) {
    case 'created':
      return `Lead captured${meta.source ? ` via ${meta.source}` : ''}`;
    case 'merged':
      return `Duplicate submission merged${meta.matchedOn ? ` (matched on ${meta.matchedOn})` : ''}`;
    case 'status_changed':
      return `Status changed from ${meta.from || '—'} to ${meta.to || '—'}`;
    case 'assigned':
      return 'Lead owner updated';
    case 'note_added':
      return 'Added a team note';
    case 'task_created':
      return `Scheduled task: ${meta.title || 'Follow-up'}`;
    case 'task_completed':
      return `Completed task: ${meta.title || 'Follow-up'}`;
    case 'tag_added':
      return `Added tag "${meta.name || ''}"`;
    case 'tag_removed':
      return `Removed tag "${meta.name || ''}"`;
    case 'outreach_sent':
      return `Sent ${meta.channel || 'email'} outreach (${meta.templateName || 'Custom'})`;
    case 'updated':
      return 'Updated lead details';
    default:
      return activity.type?.replace(/_/g, ' ') || 'Activity recorded';
  }
}

/**
 * Lead detail slide-over drawer.
 * What: Renders editable status/assignee controls, contact info, UTMs, collapsible raw payload, team notes, and activity timeline.
 * Why: Completes the full lead lifecycle without leaving the Leads table or Kanban board.
 * Returns: Memoized Drawer JSX element.
 */
export const LeadDrawer = memo(function LeadDrawer({
  leadId,
  onClose,
  users = [],
  canAssign = true,
  canDelete = false,
}) {
  const authCtx = useAuth({ optional: true });
  const user = authCtx?.user || null;
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [noteBody, setNoteBody] = useState('');
  const [rawOpen, setRawOpen] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [selectedTagId, setSelectedTagId] = useState('');
  const [newTagName, setNewTagName] = useState('');
  const [outreachChannel, setOutreachChannel] = useState('email');
  const [outreachTplId, setOutreachTplId] = useState('');
  const [outreachBody, setOutreachBody] = useState('');
  const [quickTaskDue, setQuickTaskDue] = useState(() => {
    const d = new Date(Date.now() + 3_600_000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  });
  const tasksEnabled = isFeatureEnabled(user, 'TASKS_CALENDAR');
  const tagsEnabled = isFeatureEnabled(user, 'TAGS_SAVED_VIEWS');
  const outreachEnabled = isFeatureEnabled(user, 'MESSAGE_TEMPLATES');
  const canCreateGlobalTag = can(user, PERMISSIONS.TAGS_MANAGE);

  const detailQuery = useQuery({
    queryKey: ['leads', 'detail', leadId],
    queryFn: () => apiFetch(`/leads/${leadId}`),
    enabled: Boolean(leadId),
  });

  const leadTasksQuery = useQuery({
    queryKey: ['tasks', 'lead', leadId],
    queryFn: () => apiFetch(`/tasks?lead_id=${leadId}&scope=all&limit=10`),
    enabled: Boolean(leadId) && tasksEnabled,
  });

  const quickTaskMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['leads', 'detail', leadId] });
      setQuickTaskTitle('');
      addToast({ title: 'Follow-up task added', tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Could not add task', description: err.message, tone: 'error' });
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ id, status }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['leads', 'detail', leadId] });
    },
  });

  const allTagsQuery = useQuery({
    queryKey: ['tags'],
    queryFn: () => apiFetch('/tags'),
    enabled: Boolean(leadId) && tagsEnabled,
    staleTime: 60_000,
  });

  const attachTagMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/leads/${leadId}/tags`, { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      setSelectedTagId('');
      setNewTagName('');
      addToast({ title: 'Tag added', tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Could not add tag', description: err.message, tone: 'error' });
    },
  });

  const detachTagMutation = useMutation({
    mutationFn: (tagId) =>
      apiFetch(`/leads/${leadId}/tags/${tagId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const templatesQuery = useQuery({
    queryKey: ['templates'],
    queryFn: () => apiFetch('/templates'),
    enabled: Boolean(leadId) && outreachEnabled,
    staleTime: 60_000,
  });

  const outreachMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/leads/${leadId}/outreach`, { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setOutreachBody('');
      setOutreachTplId('');
      addToast({
        title: `${res.delivery?.channel?.toUpperCase() || 'Outreach'} sent & logged`,
        description: res.delivery?.preview || 'First contact SLA updated',
        tone: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Outreach failed', description: err.message, tone: 'error' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (patch) =>
      apiFetch(`/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: (_res, patch) => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (patch?.status === 'converted') {
        triggerConfetti();
      }
      addToast({ title: 'Lead updated', tone: 'success' });
    },
    onError: (err) => {
      addToast({
        title: 'Update failed',
        description: err.message || 'Could not update lead',
        tone: 'error',
      });
    },
  });

  const noteMutation = useMutation({
    mutationFn: (body) =>
      apiFetch(`/leads/${leadId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setNoteBody('');
      queryClient.invalidateQueries({ queryKey: ['leads', 'detail', leadId] });
      addToast({ title: 'Note added', tone: 'success' });
    },
    onError: (err) => {
      addToast({
        title: 'Could not save note',
        description: err.message || 'Please try again',
        tone: 'error',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/leads/${leadId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      addToast({ title: 'Lead deleted', tone: 'info' });
      onClose();
    },
    onError: (err) => {
      addToast({
        title: 'Could not delete lead',
        description: err.message || 'Permission denied',
        tone: 'error',
      });
    },
  });

  const lead = detailQuery.data?.lead || null;
  const notes = detailQuery.data?.notes || [];
  const activities = detailQuery.data?.activities || [];

  const handleNoteSubmit = (e) => {
    e.preventDefault();
    const trimmed = noteBody.trim();
    if (!trimmed) return;
    noteMutation.mutate(trimmed);
  };

  return (
    <Drawer
      open={Boolean(leadId)}
      onClose={onClose}
      title={lead?.full_name || 'Lead Details'}
      subtitle={lead ? `${lead.source_name || 'Direct'} · ${formatDateTime(lead.submitted_at)}` : ''}
    >
      {detailQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-card" />
          <Skeleton className="h-36 w-full rounded-card" />
          <Skeleton className="h-40 w-full rounded-card" />
        </div>
      ) : detailQuery.isError || !lead ? (
        <Card className="text-center py-8 space-y-3">
          <p className="text-sm font-bold text-ink">Unable to load lead details</p>
          <p className="text-xs text-muted">
            {detailQuery.error?.message || 'This lead may have been removed.'}
          </p>
          <Button variant="secondary" size="sm" onClick={() => detailQuery.refetch()}>
            Retry
          </Button>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Quick Status & Assignee Controls */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={lead.full_name} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink truncate">{lead.full_name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusBadge status={lead.status} />
                    <ScoreBadge
                      score={lead.score ?? 0}
                      temperature={lead.temperature || 'cold'}
                      breakdown={lead.score_breakdown}
                    />
                    <SlaBadge
                      slaDueAt={lead.sla_due_at}
                      firstContactedAt={lead.first_contacted_at}
                      slaBreached={lead.sla_breached}
                      createdAt={lead.submitted_at || lead.created_at}
                    />
                    {Number(lead.merged_count) > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-lavender/35 text-indigoPrimary text-[11px] font-bold">
                        <GitMerge className="w-3 h-3" aria-hidden="true" />
                        {lead.merged_count} merged
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {canDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Delete lead"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete lead "${lead.full_name}" permanently?`)) {
                      deleteMutation.mutate();
                    }
                  }}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Delete
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-trackGrey/60">
              <Select
                id="drawer-status"
                label="Pipeline Stage"
                value={lead.status}
                disabled={updateMutation.isPending}
                onChange={(e) => updateMutation.mutate({ status: e.target.value })}
              >
                {STATUS_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {STATUS_META[key].label}
                  </option>
                ))}
              </Select>

              <Select
                id="drawer-assignee"
                label="Assigned Owner"
                value={lead.assigned_to || ''}
                disabled={!canAssign || updateMutation.isPending}
                onChange={(e) =>
                  updateMutation.mutate({ assigned_to: e.target.value || null })
                }
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="pt-2 border-t border-trackGrey/60">
              <label htmlFor="drawer-followup" className="block text-xs font-semibold text-ink mb-1">
                Follow-up Reminder Date
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="drawer-followup"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={lead.follow_up_at ? String(lead.follow_up_at).slice(0, 10) : ''}
                  disabled={updateMutation.isPending}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateMutation.mutate({
                      follow_up_at: val ? `${val}T09:00:00.000Z` : null,
                    });
                  }}
                  className="bg-white border border-trackGrey rounded-2xl px-3 py-1.5 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30"
                />
                {lead.follow_up_at && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => updateMutation.mutate({ follow_up_at: null })}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {/* Contact & Inquiry Details */}
          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
              Contact &amp; Inquiry
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                {lead.email ? (
                  <a
                    href={`mailto:${lead.email}`}
                    className="font-semibold text-indigoPrimary hover:underline truncate"
                  >
                    {lead.email}
                  </a>
                ) : (
                  <span className="text-muted">No email provided</span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                {lead.phone_e164 || lead.phone_raw ? (
                  <a
                    href={`tel:${lead.phone_e164 || lead.phone_raw}`}
                    className="font-semibold text-ink hover:text-indigoPrimary"
                  >
                    {lead.phone_e164 || lead.phone_raw}
                  </a>
                ) : (
                  <span className="text-muted">No phone provided</span>
                )}
              </div>
            </div>

            {lead.message && (
              <div className="mt-2 rounded-2xl bg-surface p-3 text-xs text-ink/90 whitespace-pre-line leading-relaxed">
                {lead.message}
              </div>
            )}
          </Card>

          {/* Attribution & UTM Details */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
              <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                Attribution &amp; UTM
              </h3>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <dt className="text-[11px] font-semibold text-muted">Source</dt>
                <dd className="font-bold text-ink">{lead.source_name || 'Direct'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold text-muted">Campaign</dt>
                <dd className="font-semibold text-ink truncate">{lead.campaign || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold text-muted">UTM Source</dt>
                <dd className="font-semibold text-ink truncate">{lead.utm_source || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold text-muted">UTM Medium</dt>
                <dd className="font-semibold text-ink truncate">{lead.utm_medium || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold text-muted">UTM Campaign</dt>
                <dd className="font-semibold text-ink truncate">{lead.utm_campaign || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold text-muted">UTM Content / Term</dt>
                <dd className="font-semibold text-ink truncate">
                  {[lead.utm_content, lead.utm_term].filter(Boolean).join(' / ') || '—'}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Collapsible Raw Payload Viewer */}
          <Card className="p-4">
            <button
              type="button"
              onClick={() => setRawOpen((prev) => !prev)}
              aria-expanded={rawOpen}
              className="w-full flex items-center justify-between text-xs font-extrabold text-ink uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary rounded"
            >
              <span className="inline-flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                Raw Capture Payload
              </span>
              {rawOpen ? (
                <ChevronDown className="w-4 h-4 text-muted" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-4 h-4 text-muted" aria-hidden="true" />
              )}
            </button>

            {rawOpen && (
              <pre className="mt-3 p-3 rounded-2xl bg-ink text-white/90 text-[11px] overflow-x-auto max-h-60 leading-relaxed">
                {JSON.stringify(lead.raw_payload || {}, null, 2)}
              </pre>
            )}
          </Card>

          {/* Tags */}
          {tagsEnabled && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                  Lead Tags ({lead.tags?.length || 0})
                </h3>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(lead.tags || []).map((t) => (
                  <span
                    key={t.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-surface border border-trackGrey text-ink"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: t.color || '#3B3F9E' }}
                      aria-hidden="true"
                    />
                    <span>{t.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove tag ${t.name}`}
                      onClick={() => detachTagMutation.mutate(t.id)}
                      className="text-muted hover:text-rose-600"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                {(!lead.tags || lead.tags.length === 0) && (
                  <span className="text-xs text-muted">No tags assigned yet.</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <select
                  aria-label="Choose existing tag"
                  value={selectedTagId}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (!id) return;
                    setSelectedTagId(id);
                    attachTagMutation.mutate({ tag_id: id });
                  }}
                  className="bg-surface border border-trackGrey rounded-xl px-2.5 py-1.5 text-xs font-semibold text-ink"
                >
                  <option value="">+ Add existing tag...</option>
                  {(allTagsQuery.data?.tags || [])
                    .filter((t) => !(lead.tags || []).some((lt) => lt.id === t.id))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>

                {canCreateGlobalTag && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newTagName.trim()) return;
                      attachTagMutation.mutate({ name: newTagName.trim() });
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      placeholder="New tag name"
                      aria-label="Create new tag name"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      className="w-32 bg-surface border border-trackGrey rounded-xl px-2.5 py-1.5 text-xs text-ink"
                    />
                    <Button type="submit" size="sm" variant="secondary" disabled={!newTagName.trim()}>
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      Create
                    </Button>
                  </form>
                )}
              </div>
            </Card>
          )}

          {/* Lead Tasks & Reminders */}
          {tasksEnabled && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                  <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                    Follow-up Tasks ({leadTasksQuery.data?.tasks?.length || 0})
                  </h3>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickTaskTitle.trim()) return;
                  quickTaskMutation.mutate({
                    lead_id: lead.id,
                    title: quickTaskTitle.trim(),
                    type: 'call',
                    priority: 'medium',
                    due_at: new Date(quickTaskDue).toISOString(),
                  });
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  placeholder="Schedule next call or demo..."
                  aria-label="New task title for this lead"
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                  className="flex-1 min-w-[160px] bg-surface border border-trackGrey rounded-xl px-3 py-1.5 text-xs text-ink"
                />
                <input
                  type="datetime-local"
                  aria-label="Task due date"
                  value={quickTaskDue}
                  onChange={(e) => setQuickTaskDue(e.target.value)}
                  className="bg-surface border border-trackGrey rounded-xl px-2.5 py-1.5 text-xs text-ink"
                />
                <Button type="submit" size="sm" disabled={!quickTaskTitle.trim() || quickTaskMutation.isPending}>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add
                </Button>
              </form>

              {leadTasksQuery.data?.tasks?.length > 0 && (
                <ul className="space-y-1.5">
                  {leadTasksQuery.data.tasks.map((t) => {
                    const done = t.status === 'completed';
                    return (
                      <li
                        key={t.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface/80 px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            toggleTaskMutation.mutate({
                              id: t.id,
                              status: done ? 'pending' : 'completed',
                            })
                          }
                          className="flex items-center gap-2 min-w-0 text-left"
                        >
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              done
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-trackGrey bg-white'
                            }`}
                          >
                            {done && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
                          </span>
                          <span className={`font-semibold truncate ${done ? 'line-through text-muted' : 'text-ink'}`}>
                            {t.title}
                          </span>
                        </button>
                        <span className="text-[11px] text-muted shrink-0">
                          {formatDateTime(t.due_at)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}

          {/* Quick Outreach Composer */}
          {outreachEnabled && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Send className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                  <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                    Quick Outreach
                  </h3>
                </div>
                <select
                  aria-label="Outreach channel"
                  value={outreachChannel}
                  onChange={(e) => setOutreachChannel(e.target.value)}
                  className="bg-surface border border-trackGrey rounded-xl px-2.5 py-1 text-xs font-semibold text-ink"
                >
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                </select>
              </div>

              <select
                aria-label="Choose message template"
                value={outreachTplId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOutreachTplId(id);
                  const found = (templatesQuery.data?.templates || []).find((t) => t.id === id);
                  if (found) {
                    setOutreachChannel(found.channel);
                    setOutreachBody(found.body);
                  }
                }}
                className="w-full bg-surface border border-trackGrey rounded-xl px-3 py-1.5 text-xs font-semibold text-ink"
              >
                <option value="">Write custom message or pick template...</option>
                {(templatesQuery.data?.templates || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.channel.toUpperCase()}] {t.name}
                  </option>
                ))}
              </select>

              <Textarea
                id="outreach-body"
                rows={3}
                value={outreachBody}
                onChange={(e) => setOutreachBody(e.target.value)}
                placeholder="Hi {{first_name}}, thanks for reaching out via {{source}}!"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={!outreachBody.trim()}
                    onClick={async () => {
                      const rendered = outreachBody
                        .replace(/\{\{\s*name\s*\}\}/gi, lead.full_name || '')
                        .replace(/\{\{\s*first_name\s*\}\}/gi, (lead.full_name || '').split(/\s+/)[0] || '')
                        .replace(/\{\{\s*source\s*\}\}/gi, lead.source_name || 'Direct')
                        .replace(/\{\{\s*agent\s*\}\}/gi, user?.name || 'our team');
                      if (navigator?.clipboard?.writeText) {
                        await navigator.clipboard.writeText(rendered).catch(() => {});
                      }
                      addToast({ title: 'Message copied to clipboard', tone: 'info' });
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </Button>
                  {lead.email && (
                    <a
                      href={`mailto:${lead.email}?body=${encodeURIComponent(
                        outreachBody
                          .replace(/\{\{\s*name\s*\}\}/gi, lead.full_name || '')
                          .replace(/\{\{\s*first_name\s*\}\}/gi, (lead.full_name || '').split(/\s+/)[0] || '')
                          .replace(/\{\{\s*source\s*\}\}/gi, lead.source_name || 'Direct')
                          .replace(/\{\{\s*agent\s*\}\}/gi, user?.name || 'our team')
                      )}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-indigoPrimary hover:bg-indigoPrimary/10"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      Mailto
                    </a>
                  )}
                  {(lead.phone_e164 || lead.phone_raw) && (
                    <a
                      href={`https://wa.me/${String(lead.phone_e164 || lead.phone_raw).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                        outreachBody
                          .replace(/\{\{\s*name\s*\}\}/gi, lead.full_name || '')
                          .replace(/\{\{\s*first_name\s*\}\}/gi, (lead.full_name || '').split(/\s+/)[0] || '')
                          .replace(/\{\{\s*source\s*\}\}/gi, lead.source_name || 'Direct')
                          .replace(/\{\{\s*agent\s*\}\}/gi, user?.name || 'our team')
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      WhatsApp
                    </a>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={(!outreachBody.trim() && !outreachTplId) || outreachMutation.isPending}
                  onClick={() =>
                    outreachMutation.mutate({
                      template_id: outreachTplId || undefined,
                      channel: outreachChannel,
                      body: outreachBody.trim() || undefined,
                    })
                  }
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {outreachMutation.isPending ? 'Sending...' : `Log & Send (${outreachChannel})`}
                </Button>
              </div>
            </Card>
          )}

          {/* Team Notes */}
          <Card className="p-4 space-y-3.5">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
              <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                Team Notes ({notes.length})
              </h3>
            </div>

            <form onSubmit={handleNoteSubmit} className="space-y-2.5">
              <Textarea
                id="new-lead-note"
                rows={3}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write a call summary, follow-up reminder, or qualification note..."
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={!noteBody.trim() || noteMutation.isPending}
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {noteMutation.isPending ? 'Saving...' : 'Add Note'}
                </Button>
              </div>
            </form>

            {notes.length === 0 ? (
              <p className="text-xs text-muted">No notes yet. Add the first update above.</p>
            ) : (
              <ul className="space-y-2.5 pt-2 border-t border-trackGrey/60">
                {notes.map((note) => (
                  <li key={note.id} className="rounded-2xl bg-surface p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={note.author_name || 'Team'}
                          src={note.author_avatar}
                          size="sm"
                          className="w-5 h-5 text-[9px]"
                        />
                        <span className="font-bold text-ink">{note.author_name || 'Team Member'}</span>
                      </div>
                      <span className="text-muted">{formatDateTime(note.created_at)}</span>
                    </div>
                    <p className="text-xs text-ink/90 whitespace-pre-line leading-relaxed">
                      {note.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Activity Timeline */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
              <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                Activity Timeline
              </h3>
            </div>

            {activities.length === 0 ? (
              <p className="text-xs text-muted">No recorded activity yet.</p>
            ) : (
              <ol className="space-y-3 border-l-2 border-trackGrey pl-4 ml-1.5">
                {activities.map((act) => (
                  <li key={act.id} className="relative text-xs">
                    <span
                      className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-indigoPrimary ring-4 ring-white"
                      aria-hidden="true"
                    />
                    <p className="font-semibold text-ink">{describeActivity(act)}</p>
                    <p className="text-[11px] text-muted mt-0.5">
                      {act.actor_name ? `${act.actor_name} · ` : ''}
                      {formatDateTime(act.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}
    </Drawer>
  );
});
