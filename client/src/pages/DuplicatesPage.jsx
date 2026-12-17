/**
 * FILE: client/src/pages/DuplicatesPage.jsx
 * PURPOSE (plain English): Provides Managers and Admins with a side-by-side Duplicate Review Center to merge overlapping leads cleanly, dismiss false positives, or undo recent merges within 14 days.
 * TECHNICAL NOTES: Fetches `GET /api/duplicates` and triggers `POST /api/duplicates/merge`, `POST /api/duplicates/:id/unmerge`, and `POST /api/duplicates/dismiss`.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, GitMerge, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '../api/client.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ScoreBadge,
  Segmented,
  Skeleton,
  StatusBadge,
  Surface3D,
  useToast,
} from '../components/ui/index.js';

/**
 * Renders one side-by-side candidate pair with selectable winning fields.
 * What: Compares `leadA` vs `leadB`, letting reviewers pick winner side and individual field overrides.
 * Why: Prevents silent data loss when merging leads captured across separate channels.
 * Returns: Pair review Surface3D card JSX.
 */
function DuplicatePairCard({ item, onMerge, onDismiss, busy }) {
  const { leadA, leadB, reason } = item;
  const [winnerSide, setWinnerSide] = useState('A');
  const [fieldChoices, setFieldChoices] = useState({
    full_name: 'A',
    email: leadA.email ? 'A' : 'B',
    phone_raw: leadA.phone_e164 || leadA.phone_raw ? 'A' : 'B',
    campaign: leadA.campaign ? 'A' : 'B',
  });

  const winner = winnerSide === 'A' ? leadA : leadB;
  const loser = winnerSide === 'A' ? leadB : leadA;

  const pickVal = (field) => {
    const side = fieldChoices[field] || winnerSide;
    const src = side === 'A' ? leadA : leadB;
    if (field === 'phone_raw') {
      return { phone_raw: src.phone_raw, phone_e164: src.phone_e164 };
    }
    return src[field];
  };

  const handleMergeClick = () => {
    const phonePicked = pickVal('phone_raw');
    onMerge({
      winner_id: winner.id,
      loser_id: loser.id,
      fields: {
        full_name: pickVal('full_name'),
        email: pickVal('email'),
        phone_raw: phonePicked.phone_raw,
        phone_e164: phonePicked.phone_e164,
        campaign: pickVal('campaign'),
      },
    });
  };

  return (
    <Surface3D elevation={2} className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-trackGrey/60 pb-3">
        <div className="flex items-center gap-2">
          <GitMerge className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
          <span className="text-xs font-extrabold text-ink uppercase tracking-wider">
            Potential Duplicate Pair
          </span>
          <Badge tone="amber">{reason}</Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onDismiss({ lead_a_id: leadA.id, lead_b_id: leadB.id })}
          >
            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
            Not a Duplicate
          </Button>
          <Button size="sm" disabled={busy} onClick={handleMergeClick}>
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Merge into {winnerSide === 'A' ? 'Lead A' : 'Lead B'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { side: 'A', data: leadA },
          { side: 'B', data: leadB },
        ].map(({ side, data }) => {
          const isWinner = winnerSide === side;
          return (
            <div
              key={data.id}
              onClick={() => setWinnerSide(side)}
              className={clsx(
                'rounded-2xl border p-4 cursor-pointer transition-all space-y-3',
                isWinner
                  ? 'border-indigoPrimary bg-indigoPrimary/[0.04] ring-2 ring-indigoPrimary/20'
                  : 'border-trackGrey bg-surface/60 hover:border-indigoPrimary/40'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone={isWinner ? 'indigo' : 'neutral'}>
                    {isWinner ? `Primary Winner (Lead ${side})` : `Merge & Archive (Lead ${side})`}
                  </Badge>
                </div>
                <ScoreBadge score={data.score ?? 0} temperature={data.temperature || 'cold'} compact />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={data.status} />
                <span className="text-xs text-muted">
                  Source: <strong className="text-ink">{data.source_name || 'Direct'}</strong>
                </span>
                <span className="text-xs text-muted">
                  Owner: <strong className="text-ink">{data.assignee_name || 'Unassigned'}</strong>
                </span>
              </div>

              <div className="space-y-2 pt-1 text-xs">
                {[
                  { key: 'full_name', label: 'Name', value: data.full_name },
                  { key: 'email', label: 'Email', value: data.email || '—' },
                  { key: 'phone_raw', label: 'Phone', value: data.phone_e164 || data.phone_raw || '—' },
                  { key: 'campaign', label: 'Campaign', value: data.campaign || '—' },
                ].map((row) => {
                  const chosen = fieldChoices[row.key] === side;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFieldChoices((prev) => ({ ...prev, [row.key]: side }));
                      }}
                      className={clsx(
                        'w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-left transition-colors',
                        chosen
                          ? 'bg-white border-indigoPrimary/70 text-ink font-bold'
                          : 'bg-white/60 border-trackGrey/60 text-muted hover:text-ink'
                      )}
                    >
                      <span>{row.label}: {row.value}</span>
                      <span className="text-[10px] uppercase tracking-wider text-indigoPrimary">
                        {chosen ? 'Keep' : 'Use'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Surface3D>
  );
}

/**
 * Duplicate Review Center page.
 * What: Lists candidate duplicate pairs and recently merged pairs with reversible undo.
 * Why: Keeps CRM data clean without risking irreversible auto-merges on fuzzy matches.
 * Returns: DuplicatesPage JSX.
 */
export function DuplicatesPage() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [tab, setTab] = useState('candidates');

  const dupQuery = useQuery({
    queryKey: ['duplicates'],
    queryFn: () => apiFetch('/duplicates'),
  });

  const mergeMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/duplicates/merge', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['duplicates'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      addToast({
        title: `Merged into "${res.winner?.full_name || 'winner'}"`,
        description: 'Notes, tasks, and tags transferred safely (14-day undo available).',
        tone: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Merge failed', description: err.message, tone: 'error' });
    },
  });

  const unmergeMutation = useMutation({
    mutationFn: (archivedId) =>
      apiFetch(`/duplicates/${archivedId}/unmerge`, { method: 'POST' }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['duplicates'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      addToast({
        title: `Restored "${res.restoredLead?.full_name || 'lead'}"`,
        tone: 'info',
      });
    },
    onError: (err) => {
      addToast({ title: 'Could not undo merge', description: err.message, tone: 'error' });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/duplicates/dismiss', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['duplicates'] });
      addToast({ title: 'Pair dismissed', tone: 'info' });
    },
  });

  const candidates = dupQuery.data?.candidates || [];
  const recentMerges = dupQuery.data?.recentMerges || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink tracking-tight">
            Duplicate Review Center
          </h2>
          <p className="text-xs text-muted">
            Fuzzy-matched names, emails, and phones awaiting human confirmation or 14-day undo.
          </p>
        </div>

        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'candidates', label: `Candidates (${candidates.length})` },
            { value: 'recent', label: `Recent Merges (${recentMerges.length})` },
          ]}
        />
      </div>

      {dupQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-48 w-full rounded-card" />
          <Skeleton className="h-48 w-full rounded-card" />
        </div>
      ) : tab === 'candidates' ? (
        candidates.length === 0 ? (
          <Card>
            <EmptyState
              icon={ShieldCheck}
              title="Zero duplicate candidates pending"
              description="Your pipeline is deduplicated and clean."
            />
          </Card>
        ) : (
          <div className="space-y-4">
            {candidates.map((item) => (
              <DuplicatePairCard
                key={item.pairKey}
                item={item}
                busy={mergeMutation.isPending || dismissMutation.isPending}
                onMerge={(payload) => mergeMutation.mutate(payload)}
                onDismiss={(payload) => dismissMutation.mutate(payload)}
              />
            ))}
          </div>
        )
      ) : recentMerges.length === 0 ? (
        <Card>
          <EmptyState
            icon={GitMerge}
            title="No manual merges in the last 14 days"
            description="Completed merges appear here so you can undo them safely if needed."
          />
        </Card>
      ) : (
        <div className="space-y-2.5">
          {recentMerges.map((m) => (
            <Card key={m.archived_id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-ink">
                  &ldquo;{m.archived_name}&rdquo; merged into &ldquo;{m.winner_name}&rdquo;
                </p>
                <p className="text-muted">
                  Merged {new Date(m.merged_at).toLocaleString()}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={unmergeMutation.isPending}
                onClick={() => unmergeMutation.mutate(m.archived_id)}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Undo Merge
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
