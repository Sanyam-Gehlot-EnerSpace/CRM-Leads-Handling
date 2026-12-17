/**
 * FILE: client/src/pages/SettingsPage.jsx
 * PURPOSE (plain English): Displays the signed-in user's profile, the team roster, and editable workspace settings (workspace name, deduplication window in days, and default phone country code).
 * TECHNICAL NOTES: Reads `/api/settings` and `/api/users` via TanStack Query and persists changes via `PATCH /api/settings` (admin/manager only).
 */

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Save, Shield, Sliders, Users } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { Avatar, Badge, Button, Card, Input, Skeleton, useToast } from '../components/ui/index.js';

/**
 * Phase 8B Workspace Settings & Team page.
 * What: Shows current profile, editable workspace dedup/country rules, and team directory.
 * Why: Allows admins/managers to tune lead processing rules live without editing environment files.
 * Returns: Settings page JSX.
 */
export function SettingsPage() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const canEdit = user?.role === 'admin' || user?.role === 'manager';

  const [workspaceName, setWorkspaceName] = useState('');
  const [dedupWindowDays, setDedupWindowDays] = useState(30);
  const [defaultCountry, setDefaultCountry] = useState('US');
  const [formError, setFormError] = useState('');

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch('/settings'),
  });

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch('/users'),
    staleTime: 60_000,
  });

  useEffect(() => {
    const s = settingsQuery.data?.settings;
    if (!s) return;
    setWorkspaceName(s.workspace_name || '');
    setDedupWindowDays(Number(s.dedup_window_days) || 30);
    setDefaultCountry((s.default_country || 'US').trim().toUpperCase());
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      addToast({ title: 'Workspace settings saved', tone: 'success' });
    },
    onError: (err) => {
      addToast({
        title: 'Could not save settings',
        description: err.message || 'Check your inputs and permissions',
        tone: 'error',
      });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = workspaceName.trim();
    const country = defaultCountry.trim().toUpperCase();
    const days = Number(dedupWindowDays);

    if (trimmedName.length < 2) {
      setFormError('Workspace name must be at least 2 characters.');
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setFormError('Dedup window must be a whole number between 1 and 365 days.');
      return;
    }
    if (!/^[A-Z]{2}$/.test(country)) {
      setFormError('Default country must be a 2-letter ISO code (e.g. US, IN, GB).');
      return;
    }

    saveMutation.mutate({
      workspace_name: trimmedName,
      dedup_window_days: days,
      default_country: country,
    });
  };

  const team = usersQuery.data?.users || [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Profile Summary */}
        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider">
              Your Profile
            </h2>
          </div>

          <div className="flex items-center gap-3.5">
            <Avatar name={user?.name} src={user?.avatar_url} size="lg" />
            <div className="min-w-0">
              <p className="text-base font-extrabold text-ink truncate">{user?.name}</p>
              <p className="text-xs text-muted truncate">{user?.email}</p>
              <div className="mt-1.5">
                <Badge tone="indigo">{user?.role}</Badge>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-trackGrey/60 flex justify-end">
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </Card>

        {/* Workspace Processing Rules */}
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
              <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider">
                Workspace Rules
              </h2>
            </div>
            {!canEdit && <Badge tone="neutral">Read-only ({user?.role})</Badge>}
          </div>

          {settingsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-11 w-full rounded-2xl" />
              <Skeleton className="h-11 w-full rounded-2xl" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                id="workspace-name"
                label="Workspace Name"
                value={workspaceName}
                disabled={!canEdit}
                onChange={(e) => setWorkspaceName(e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  id="dedup-window"
                  label="Deduplication Window (Days)"
                  type="number"
                  min={1}
                  max={365}
                  value={dedupWindowDays}
                  disabled={!canEdit}
                  onChange={(e) => setDedupWindowDays(e.target.value)}
                />

                <Input
                  id="default-country"
                  label="Default Phone Country (ISO-2)"
                  maxLength={2}
                  placeholder="US"
                  value={defaultCountry}
                  disabled={!canEdit}
                  onChange={(e) => setDefaultCountry(e.target.value.toUpperCase())}
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-semibold text-rose-600">
                  {formError}
                </p>
              )}

              {canEdit && (
                <div className="flex justify-end">
                  <Button type="submit" disabled={saveMutation.isPending}>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              )}
            </form>
          )}
        </Card>
      </div>

      {/* Team Directory */}
      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-trackGrey/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider">
              Team Directory ({team.length})
            </h2>
          </div>
          <span className="text-xs text-muted">Active agents receive round-robin assignments</span>
        </div>

        {usersQuery.isLoading ? (
          <div className="p-5 space-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-trackGrey/55">
            {team.map((member) => (
              <div
                key={member.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={member.name} src={member.avatar_url} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink truncate">{member.name}</p>
                    <p className="text-xs text-muted truncate">{member.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge tone="indigo">{member.role}</Badge>
                  <Badge tone={member.is_active ? 'green' : 'neutral'}>
                    {member.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
