/**
 * FILE: client/src/pages/SourcesPage.jsx
 * PURPOSE (plain English): Manages all lead capture channels (website forms, Meta, Google, WhatsApp, QR, etc.) — create sources, pause/activate them, rotate API keys (shown once), and copy ready-to-use curl and HTML embed snippets.
 * TECHNICAL NOTES: Uses TanStack Query for `/api/sources`, `/api/users`, and on-demand `/api/sources/:id/snippet`. Enforces admin/manager write controls cleanly in the UI.
 */

import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Check,
  Code2,
  Copy,
  KeyRound,
  Plus,
  Power,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Webhook,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import { isFeatureEnabled } from '../config/features.js';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Input,
  Segmented,
  Select,
  Skeleton,
  useToast,
} from '../components/ui/index.js';

const SOURCE_TYPES = [
  { value: 'form', label: 'Website Form' },
  { value: 'landing', label: 'Landing Page' },
  { value: 'meta', label: 'Meta Lead Ads' },
  { value: 'google', label: 'Google Lead Form' },
  { value: 'chatbot', label: 'Chatbot' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'qr', label: 'QR Code Form' },
  { value: 'csv', label: 'CSV Import' },
  { value: 'json', label: 'JSON Import' },
];

/**
 * Copies text to the clipboard safely with fallback feedback.
 * What: Calls `navigator.clipboard.writeText` when available.
 * Why: Enables one-click copying of API keys, curl commands, and HTML snippets.
 * Returns: Promise<boolean>.
 */
async function copyText(text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Phase 8B Lead Sources management page.
 * What: Lists sources with lead counts, creates new sources, toggles active state, rotates API keys (shown once), and displays copyable integration snippets.
 * Why: Lets teams connect new channels and grab integration code without touching the database.
 * Returns: Sources page JSX.
 */
export function SourcesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const canManage = can(user, PERMISSIONS.SOURCES_WRITE);
  const canRotate = can(user, PERMISSIONS.SOURCES_ROTATE_KEY);
  const canReadWebhooks = can(user, PERMISSIONS.WEBHOOKS_READ) && isFeatureEnabled(user, 'WEBHOOK_LOGS');
  const canRetryWebhooks = can(user, PERMISSIONS.WEBHOOKS_RETRY);

  const [activeTab, setActiveTab] = useState('channels');
  const [logStatusFilter, setLogStatusFilter] = useState('');
  const [logSourceFilter, setLogSourceFilter] = useState('');
  const [expandedLogId, setExpandedLogId] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState('form');
  const [defaultAssigneeId, setDefaultAssigneeId] = useState('');
  const [slaMinutes, setSlaMinutes] = useState(15);
  const [revealedKey, setRevealedKey] = useState(null);
  const [snippetSourceId, setSnippetSourceId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const sourcesQuery = useQuery({
    queryKey: ['sources'],
    queryFn: () => apiFetch('/sources'),
  });

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch('/users'),
    staleTime: 60_000,
  });

  const snippetQuery = useQuery({
    queryKey: ['sources', 'snippet', snippetSourceId],
    queryFn: () => apiFetch(`/sources/${snippetSourceId}/snippet`),
    enabled: Boolean(snippetSourceId),
  });

  const webhookHealthQuery = useQuery({
    queryKey: ['webhooks', 'health'],
    queryFn: () => apiFetch('/webhooks/health'),
    enabled: canReadWebhooks && activeTab === 'webhooks',
  });

  const webhookLogsQuery = useQuery({
    queryKey: ['webhooks', 'logs', logStatusFilter, logSourceFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (logStatusFilter) qs.set('status', logStatusFilter);
      if (logSourceFilter) qs.set('sourceId', logSourceFilter);
      qs.set('limit', '30');
      return apiFetch(`/webhooks/logs?${qs.toString()}`);
    },
    enabled: canReadWebhooks && activeTab === 'webhooks',
  });

  const retryWebhookMutation = useMutation({
    mutationFn: (logId) => apiFetch(`/webhooks/logs/${logId}/retry`, { method: 'POST' }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['webhooks'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      addToast({
        title: 'Webhook retried cleanly',
        description: `Lead ${res.result?.lead?.full_name || ''} processed (${res.result?.action || 'ok'})`,
        tone: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Retry failed', description: err.message, tone: 'error' });
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/sources', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sources'] });
      setRevealedKey({ sourceName: res.source.name, apiKey: res.apiKey });
      setName('');
      setType('form');
      setDefaultAssigneeId('');
      setSlaMinutes(15);
      setShowCreate(false);
      addToast({ title: `Created source "${res.source.name}"`, tone: 'success' });
    },
    onError: (err) => {
      addToast({
        title: 'Could not create source',
        description: err.message || 'Check inputs and try again',
        tone: 'error',
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }) =>
      apiFetch(`/sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sources'] });
      addToast({
        title: res.source.is_active ? 'Source activated' : 'Source paused',
        tone: 'info',
      });
    },
    onError: (err) => {
      addToast({ title: 'Update failed', description: err.message, tone: 'error' });
    },
  });

  const rotateMutation = useMutation({
    mutationFn: (id) =>
      apiFetch(`/sources/${id}/rotate-key`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sources'] });
      setRevealedKey({ sourceName: res.source.name, apiKey: res.apiKey });
      addToast({ title: 'API key rotated', tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Key rotation failed', description: err.message, tone: 'error' });
    },
  });

  const handleCopy = useCallback(
    async (id, text, label = 'Copied to clipboard') => {
      const ok = await copyText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      addToast({
        title: ok ? label : 'Copy manually from the box',
        tone: ok ? 'success' : 'info',
      });
    },
    [addToast]
  );

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate({
      name: name.trim(),
      type,
      default_assignee_id: defaultAssigneeId || null,
      sla_minutes: Math.max(1, Math.min(10080, Number(slaMinutes) || 15)),
    });
  };

  const sources = sourcesQuery.data?.sources || [];
  const users = usersQuery.data?.users || [];

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink tracking-tight">Connected Channels</h2>
          <p className="text-xs text-muted">
            Authenticate external forms, Meta/Google webhooks, and chatbots with per-source API keys.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canReadWebhooks && (
            <Segmented
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'channels', label: 'Channels' },
                { value: 'webhooks', label: 'Health & Logs' },
              ]}
            />
          )}
          {canManage && activeTab === 'channels' && (
            <Button onClick={() => setShowCreate((prev) => !prev)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              {showCreate ? 'Close Form' : 'New Source'}
            </Button>
          )}
        </div>
      </div>

      {/* One-time API Key Reveal Banner */}
      {revealedKey && (
        <Card className="border-amber-200 bg-amber-50/90 p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-900">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <p className="text-xs font-extrabold">
                One-time API Key for &ldquo;{revealedKey.sourceName}&rdquo; — copy it now!
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss API key banner"
              onClick={() => setRevealedKey(null)}
              className="text-amber-800 hover:text-amber-950 p-1 rounded-full"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-amber-800">
            For security, LeadPulse only stores a SHA-256 hash of this key. You will not be able to view it again after closing this banner.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-[200px] bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-ink break-all">
              {revealedKey.apiKey}
            </code>
            <Button
              size="sm"
              onClick={() => handleCopy('revealed-key', revealedKey.apiKey, 'API key copied')}
            >
              {copiedId === 'revealed-key' ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Copy Key
            </Button>
          </div>
        </Card>
      )}

      {/* Create Source Form */}
      {activeTab === 'channels' && showCreate && canManage && (
        <Card className="p-5">
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <h3 className="text-sm font-extrabold text-ink">Create Lead Source</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Input
                id="source-name"
                label="Channel Name"
                placeholder="e.g. Pricing Page Form"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <Select
                id="source-type"
                label="Channel Type"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {SOURCE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>

              <Select
                id="source-assignee"
                label="Default Owner (Optional)"
                value={defaultAssigneeId}
                onChange={(e) => setDefaultAssigneeId(e.target.value)}
              >
                <option value="">Round-robin (automatic)</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>

              <Input
                id="source-sla"
                label="First-Response SLA (min)"
                type="number"
                min={1}
                max={10080}
                value={slaMinutes}
                onChange={(e) => setSlaMinutes(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create & Generate API Key'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Sources Grid or Webhook Health & Logs */}
      {activeTab === 'webhooks' && canReadWebhooks ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(webhookHealthQuery.data?.sources || []).map((h) => (
              <Card key={h.source_id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink truncate">{h.source_name}</span>
                  <Badge tone={h.failed_7d > 0 ? 'amber' : 'green'}>
                    {h.successRate}% healthy
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>7d OK: {h.success_7d}</span>
                  <span>7d Failed: {h.failed_7d}</span>
                </div>
              </Card>
            ))}
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-trackGrey/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                <h3 className="text-sm font-extrabold text-ink">Inbound Webhook Delivery Logs</h3>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter logs by source"
                  value={logSourceFilter}
                  onChange={(e) => setLogSourceFilter(e.target.value)}
                  className="bg-surface border border-trackGrey rounded-xl px-2.5 py-1 text-xs font-semibold text-ink"
                >
                  <option value="">All Sources</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter logs by status"
                  value={logStatusFilter}
                  onChange={(e) => setLogStatusFilter(e.target.value)}
                  className="bg-surface border border-trackGrey rounded-xl px-2.5 py-1 text-xs font-semibold text-ink"
                >
                  <option value="">All Statuses</option>
                  <option value="success">Success</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>

            {webhookLogsQuery.isLoading ? (
              <div className="p-5 space-y-2">
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            ) : (webhookLogsQuery.data?.logs || []).length === 0 ? (
              <EmptyState
                icon={Webhook}
                title="No webhook deliveries logged yet"
                description="Send a capture request to any channel endpoint to monitor payload logs here."
              />
            ) : (
              <div className="divide-y divide-trackGrey/60">
                {(webhookLogsQuery.data?.logs || []).map((log) => (
                  <div key={log.id} className="px-5 py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={log.status === 'success' ? 'green' : 'rose'}>
                          {log.status} ({log.http_status})
                        </Badge>
                        <span className="font-bold text-ink">{log.source_name || log.source_key}</span>
                        <span className="text-muted">{log.payload_size} bytes</span>
                        {log.error_reason && (
                          <span className="text-rose-600 font-semibold">{log.error_reason}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setExpandedLogId((prev) => (prev === log.id ? null : log.id))
                          }
                        >
                          Payload
                        </Button>
                        {canRetryWebhooks && log.status === 'failed' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={retryWebhookMutation.isPending}
                            onClick={() => retryWebhookMutation.mutate(log.id)}
                          >
                            <RotateCw className="w-3 h-3" aria-hidden="true" />
                            Retry
                          </Button>
                        )}
                      </div>
                    </div>
                    {expandedLogId === log.id && (
                      <pre className="p-3 rounded-xl bg-ink text-white/90 text-[11px] overflow-x-auto">
                        {JSON.stringify(log.sanitized_payload || {}, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : sourcesQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-9 w-full rounded-full" />
            </Card>
          ))}
        </div>
      ) : sources.length === 0 ? (
        <Card>
          <EmptyState
            icon={Webhook}
            title="No lead sources configured"
            description="Create your first form, webhook, or ad channel to start capturing leads."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sources.map((src) => (
            <Card key={src.id} hover className="flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold text-ink truncate">{src.name}</h3>
                    <Badge tone={src.is_active ? 'green' : 'neutral'}>
                      {src.is_active ? 'Active' : 'Paused'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted font-mono truncate">
                    key: {src.key} · type: {src.type}
                  </p>
                </div>

                <span className="text-xs font-extrabold text-indigoPrimary bg-surface px-2.5 py-1 rounded-full shrink-0">
                  {Number(src.lead_count || 0).toLocaleString()} leads
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-surface/80 rounded-2xl px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-muted font-medium">
                  <KeyRound className="w-3.5 h-3.5 text-indigoPrimary" aria-hidden="true" />
                  Prefix: <code className="font-mono font-bold text-ink">{src.api_key_prefix}•••</code>
                </span>
                <span className="text-[11px] font-semibold text-muted">
                  SLA: {src.sla_minutes ?? 15}m · Owner: {src.default_assignee_name || 'Round-robin'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSnippetSourceId(src.id)}
                >
                  <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Embed &amp; Curl
                </Button>

                {canManage && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={toggleMutation.isPending}
                      onClick={() =>
                        toggleMutation.mutate({ id: src.id, is_active: !src.is_active })
                      }
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" />
                      {src.is_active ? 'Pause' : 'Activate'}
                    </Button>

                    {canRotate && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={rotateMutation.isPending}
                        onClick={() => rotateMutation.mutate(src.id)}
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Rotate Key
                      </Button>
                    )}
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Integration Snippet Drawer */}
      <Drawer
        open={Boolean(snippetSourceId)}
        onClose={() => setSnippetSourceId(null)}
        title={snippetQuery.data?.source?.name || 'Integration Snippets'}
        subtitle={snippetQuery.data?.endpointUrl || ''}
      >
        {snippetQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-48 w-full rounded-2xl" />
          </div>
        ) : snippetQuery.data ? (
          <div className="space-y-5">
            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                  cURL Webhook Test
                </h3>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    handleCopy('curl', snippetQuery.data.curlSnippet, 'cURL snippet copied')
                  }
                >
                  {copiedId === 'curl' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Copy cURL
                </Button>
              </div>
              <pre className="p-3 rounded-2xl bg-ink text-white/90 text-[11px] overflow-x-auto leading-relaxed">
                {snippetQuery.data.curlSnippet}
              </pre>
            </Card>

            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
                  Embeddable HTML Form
                </h3>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    handleCopy('html', snippetQuery.data.htmlSnippet, 'HTML snippet copied')
                  }
                >
                  {copiedId === 'html' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Copy HTML
                </Button>
              </div>
              <pre className="p-3 rounded-2xl bg-ink text-white/90 text-[11px] overflow-x-auto max-h-80 leading-relaxed">
                {snippetQuery.data.htmlSnippet}
              </pre>
            </Card>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
