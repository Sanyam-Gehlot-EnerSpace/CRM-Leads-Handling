/**
 * FILE: client/src/pages/SettingsPage.jsx
 * PURPOSE (plain English): Displays the signed-in user's profile, the team roster, and editable workspace settings (workspace name, deduplication window in days, and default phone country code).
 * TECHNICAL NOTES: Reads `/api/settings` and `/api/users` via TanStack Query and persists changes via `PATCH /api/settings` (admin/manager only).
 */

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Contrast, Flame, LogOut, Moon, Palette, RefreshCw, Save, Shield, Sliders, Sun, Type, Users } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../api/authContext.jsx';
import { useTheme } from '../styles/themeContext.jsx';
import { PERMISSIONS, can } from '../config/permissions.js';
import { isFeatureEnabled, DEFAULT_FEATURES } from '../config/features.js';
import { settingsFormSchema } from '../validators/schemas.js';
import { Avatar, Badge, Button, Card, Input, Skeleton, useToast } from '../components/ui/index.js';

/**
 * Phase 8B Workspace Settings & Team page.
 * What: Shows current profile, editable workspace dedup/country rules (Admin only), and team directory with Admin role/status controls.
 * Why: Allows Admins to tune lead processing rules and manage team access live.
 * Returns: Settings page JSX.
 */
export function SettingsPage() {
  const { user, logout } = useAuth();
  const { theme, setTheme, largeFont, toggleLargeFont } = useTheme();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const canEdit = can(user, PERMISSIONS.SETTINGS_MANAGE);
  const canManageUsers = can(user, PERMISSIONS.USERS_MANAGE);

  const [workspaceName, setWorkspaceName] = useState('');
  const [dedupWindowDays, setDedupWindowDays] = useState(30);
  const [defaultCountry, setDefaultCountry] = useState('US');
  const [scoringWeights, setScoringWeights] = useState({
    source: 25,
    completeness: 20,
    campaign: 10,
    speed: 20,
    engagement: 15,
    repeat: 10,
  });
  const [weightsDirty, setWeightsDirty] = useState(false);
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
    if (s.scoring_weights) {
      setScoringWeights({
        source: Number(s.scoring_weights.source ?? 25),
        completeness: Number(s.scoring_weights.completeness ?? 20),
        campaign: Number(s.scoring_weights.campaign ?? 10),
        speed: Number(s.scoring_weights.speed ?? 20),
        engagement: Number(s.scoring_weights.engagement ?? 15),
        repeat: Number(s.scoring_weights.repeat ?? 10),
      });
      setWeightsDirty(false);
    }
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setWeightsDirty(false);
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

  const recalculateMutation = useMutation({
    mutationFn: () => apiFetch('/settings/recalculate-scores', { method: 'POST' }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      addToast({
        title: `Recalculated scores for ${res.updatedCount ?? 0} leads`,
        tone: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Recalculation failed', description: err.message, tone: 'error' });
    },
  });

  const userUpdateMutation = useMutation({
    mutationFn: ({ targetId, patch }) =>
      apiFetch(`/users/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      addToast({ title: 'Team member updated', tone: 'success' });
    },
    onError: (err) => {
      addToast({
        title: 'Could not update team member',
        description: err.message || 'Permission denied',
        tone: 'error',
      });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    const parsed = settingsFormSchema.safeParse({
      workspace_name: workspaceName,
      dedup_window_days: dedupWindowDays,
      default_country: defaultCountry,
    });

    if (!parsed.success) {
      setFormError(parsed.error.errors[0]?.message || 'Check your workspace settings.');
      return;
    }

    const payload = { ...parsed.data };
    if (weightsDirty) {
      payload.scoring_weights = Object.fromEntries(
        Object.entries(scoringWeights).map(([k, v]) => [k, Math.max(0, Math.min(100, Number(v) || 0))])
      );
    }
    saveMutation.mutate(payload);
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

              {isFeatureEnabled(user, 'LEAD_SCORING') && (
                <div className="pt-3 border-t border-trackGrey/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-orange-500" aria-hidden="true" />
                      <span className="text-xs font-extrabold text-ink uppercase tracking-wider">
                        Lead Scoring Weights (Normalized to 100)
                      </span>
                    </div>
                    {canEdit && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={recalculateMutation.isPending}
                        onClick={() => recalculateMutation.mutate()}
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        {recalculateMutation.isPending ? 'Scoring...' : 'Recalculate All'}
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {[
                      ['source', 'Channel Quality'],
                      ['completeness', 'Contact Info'],
                      ['campaign', 'UTM Tracking'],
                      ['speed', 'Response Speed'],
                      ['engagement', 'Stage & Notes'],
                      ['repeat', 'Repeat Intent'],
                    ].map(([key, label]) => (
                      <Input
                        key={key}
                        id={`weight-${key}`}
                        label={label}
                        type="number"
                        min={0}
                        max={100}
                        disabled={!canEdit}
                        value={scoringWeights[key]}
                        onChange={(e) => {
                          setScoringWeights((prev) => ({
                            ...prev,
                            [key]: Number(e.target.value),
                          }));
                          setWeightsDirty(true);
                        }}
                      />
                    ))}
                  </div>
                </div>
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

      {/* Appearance & Accessibility */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider">
              Appearance &amp; Accessibility
            </h2>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={largeFont}
            onClick={toggleLargeFont}
            className="inline-flex items-center gap-2 min-h-[36px] px-3.5 py-2 rounded-full bg-surface border border-trackGrey text-xs font-semibold text-ink hover:border-indigoPrimary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <Type className="w-3.5 h-3.5 text-indigoPrimary" aria-hidden="true" />
            <span>Larger Text: {largeFont ? 'On' : 'Off'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Theme selection">
          {[
            { id: 'light', title: 'Light Pastel', desc: 'Frosted lavender & sky palette', icon: Sun },
            { id: 'dark', title: 'Dark Slate', desc: 'Low-glare night mode', icon: Moon },
            {
              id: 'high-contrast',
              title: 'High Contrast',
              desc: 'WCAG AAA contrast, crisp borders, no blur',
              icon: Contrast,
            },
          ].map((opt) => {
            const IconComp = opt.icon;
            const selected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(opt.id)}
                className={`text-left p-4 rounded-2xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary ${
                  selected
                    ? 'bg-indigoPrimary/10 border-indigoPrimary ring-2 ring-indigoPrimary/25'
                    : 'bg-surface/80 border-trackGrey hover:border-indigoPrimary/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <IconComp className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
                  <span className="text-sm font-bold text-ink">{opt.title}</span>
                </div>
                <p className="text-xs text-muted">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Feature Modules Status */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider">
            Enabled Workspace Modules
          </h2>
          <span className="text-xs text-muted">Controlled via feature flags</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.keys(DEFAULT_FEATURES).map((flag) => {
            const on = isFeatureEnabled(user, flag);
            return (
              <Badge key={flag} tone={on ? 'indigo' : 'neutral'}>
                {flag.replace(/_/g, ' ')}: {on ? 'ON' : 'OFF'}
              </Badge>
            );
          })}
        </div>
      </Card>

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
                  {canManageUsers && member.id !== user?.id ? (
                    <>
                      <select
                        aria-label={`Change role for ${member.name}`}
                        value={member.role}
                        disabled={userUpdateMutation.isPending}
                        onChange={(e) =>
                          userUpdateMutation.mutate({
                            targetId: member.id,
                            patch: { role: e.target.value },
                          })
                        }
                        className="bg-surface border border-trackGrey rounded-full px-3 py-1 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30"
                      >
                        <option value="admin">admin</option>
                        <option value="manager">manager</option>
                        <option value="agent">agent (Sales Staff)</option>
                      </select>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={userUpdateMutation.isPending}
                        onClick={() =>
                          userUpdateMutation.mutate({
                            targetId: member.id,
                            patch: { is_active: !member.is_active },
                          })
                        }
                      >
                        {member.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Badge tone="indigo">{member.role}</Badge>
                      <Badge tone={member.is_active ? 'green' : 'neutral'}>
                        {member.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
