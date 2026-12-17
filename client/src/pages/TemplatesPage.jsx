/**
 * FILE: client/src/pages/TemplatesPage.jsx
 * PURPOSE (plain English): Manages reusable Email, WhatsApp, and SMS message templates with live variable placeholders ({{name}}, {{source}}, {{agent}}) used inside Quick Outreach.
 * TECHNICAL NOTES: Managers and Admins can create, edit, and delete templates; Sales Staff can view and copy templates.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, MessageSquare, Plus, Smartphone, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Surface3D,
  Textarea,
  useToast,
} from '../components/ui/index.js';

const CHANNEL_META = {
  email: { label: 'Email', icon: Mail, tone: 'indigo' },
  whatsapp: { label: 'WhatsApp', icon: MessageSquare, tone: 'green' },
  sms: { label: 'SMS', icon: Smartphone, tone: 'amber' },
};

/**
 * Reusable Message Templates Library page.
 * What: Lists, creates, and deletes outreach templates across Email, WhatsApp, and SMS.
 * Why: Enables rapid personalized first responses across every rep without rewriting copy.
 * Returns: TemplatesPage JSX.
 */
export function TemplatesPage() {
  const { user } = useAuth();
  const canManage = can(user, PERMISSIONS.TEMPLATES_MANAGE);
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [channel, setChannel] = useState('email');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState(
    'Hi {{first_name}}, thanks for reaching out via {{source}}! Would tomorrow work for a quick 15-min chat? Best, {{agent}}'
  );

  const templatesQuery = useQuery({
    queryKey: ['templates'],
    queryFn: () => apiFetch('/templates'),
  });

  const createMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/templates', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      setName('');
      setSubject('');
      setShowCreate(false);
      addToast({ title: 'Message template saved', tone: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Could not save template', description: err.message, tone: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiFetch(`/templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      addToast({ title: 'Template deleted', tone: 'info' });
    },
  });

  const templates = templatesQuery.data?.templates || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink tracking-tight">
            Message Templates
          </h2>
          <p className="text-xs text-muted">
            Use variables like{' '}
            <code className="font-mono text-indigoPrimary">{'{{name}}'}</code>,{' '}
            <code className="font-mono text-indigoPrimary">{'{{first_name}}'}</code>,{' '}
            <code className="font-mono text-indigoPrimary">{'{{source}}'}</code>, and{' '}
            <code className="font-mono text-indigoPrimary">{'{{agent}}'}</code>.
          </p>
        </div>

        {canManage && (
          <Button onClick={() => setShowCreate((p) => !p)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            {showCreate ? 'Close' : 'New Template'}
          </Button>
        )}
      </div>

      {showCreate && canManage && (
        <Surface3D elevation={2} className="p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !body.trim()) return;
              createMutation.mutate({
                name: name.trim(),
                channel,
                subject: channel === 'email' ? subject.trim() || null : null,
                body: body.trim(),
              });
            }}
            className="space-y-4"
          >
            <h3 className="text-sm font-extrabold text-ink">Create Outreach Template</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                id="tpl-name"
                label="Template Name"
                placeholder="e.g. Warm Inbound First Touch"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Select
                id="tpl-channel"
                label="Channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
              </Select>
            </div>

            {channel === 'email' && (
              <Input
                id="tpl-subject"
                label="Email Subject"
                placeholder="Quick follow-up on your {{source}} inquiry"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            )}

            <Textarea
              id="tpl-body"
              label="Message Body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving...' : 'Save Template'}
              </Button>
            </div>
          </form>
        </Surface3D>
      )}

      {templatesQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-36 w-full rounded-card" />
          <Skeleton className="h-36 w-full rounded-card" />
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={MessageSquare}
            title="No templates created yet"
            description="Create personalized Email or WhatsApp scripts so reps respond in one click."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => {
            const meta = CHANNEL_META[tpl.channel] || CHANNEL_META.email;
            const Icon = meta.icon;
            return (
              <Surface3D key={tpl.id} elevation={2} hover className="p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-indigoPrimary shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-extrabold text-ink truncate">{tpl.name}</h3>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </div>

                  {canManage && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete template ${tpl.name}`}
                      onClick={() => deleteMutation.mutate(tpl.id)}
                      className="text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>

                {tpl.subject && (
                  <p className="text-xs font-bold text-ink">Subject: {tpl.subject}</p>
                )}
                <p className="text-xs text-muted whitespace-pre-line bg-surface/80 rounded-2xl p-3">
                  {tpl.body}
                </p>
              </Surface3D>
            );
          })}
        </div>
      )}
    </div>
  );
}
