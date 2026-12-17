/**
 * FILE: client/src/components/ui/SlaBadge.jsx
 * PURPOSE (plain English): Displays first-response SLA status as a compact countdown or compliance badge (SLA Met, Xm left, or SLA Breached) without relying on color alone.
 * TECHNICAL NOTES: Supports Light, Dark, and High Contrast themes using explicit `[data-theme=...]` classes and accessible icons.
 */

import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import clsx from 'clsx';

/**
 * Computes human-readable minutes/hours difference label.
 * What: Formats minute delta cleanly (`14m`, `2h`, `3d`).
 * Why: Keeps SLA badges scannable in narrow table columns and drawer headers.
 * Returns: Short duration string.
 */
function formatDuration(minutes) {
  const abs = Math.max(1, Math.round(Math.abs(minutes)));
  if (abs < 60) return `${abs}m`;
  if (abs < 1440) return `${Math.round(abs / 60)}h`;
  return `${Math.round(abs / 1440)}d`;
}

/**
 * First-response SLA pill indicator.
 * What: Shows whether SLA was met on initial contact, how much time remains, or if breached.
 * Why: Keeps reps accountable for rapid first outreach on new leads.
 * Returns: Badge JSX or null when SLA data is absent.
 */
export function SlaBadge({
  slaDueAt,
  firstContactedAt,
  slaBreached = false,
  createdAt,
}) {
  if (!slaDueAt && !firstContactedAt && !slaBreached) return null;

  if (firstContactedAt) {
    const contactedMs = new Date(firstContactedAt).getTime();
    const dueMs = slaDueAt ? new Date(slaDueAt).getTime() : contactedMs;
    const met = contactedMs <= dueMs;
    const respMins = createdAt
      ? Math.max(0, (contactedMs - new Date(createdAt).getTime()) / 60_000)
      : null;

    return (
      <span
        className={clsx(
          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold',
          met
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 [data-theme=dark]_&:bg-emerald-950/70 [data-theme=dark]_&:text-emerald-300 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#6DFF7A] [data-theme=high-contrast]_&:border-white'
            : 'bg-surface text-muted border-trackGrey [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-white [data-theme=high-contrast]_&:border-white'
        )}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>
          {met ? 'SLA Met' : 'Contacted'}
          {respMins !== null ? ` · ${formatDuration(respMins)}` : ''}
        </span>
      </span>
    );
  }

  const nowMs = Date.now();
  const dueMs = slaDueAt ? new Date(slaDueAt).getTime() : 0;
  const remainingMins = (dueMs - nowMs) / 60_000;

  if (slaBreached || (slaDueAt && remainingMins <= 0)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-700 border-rose-200 [data-theme=dark]_&:bg-rose-950/70 [data-theme=dark]_&:text-rose-300 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFE600] [data-theme=high-contrast]_&:border-white">
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>SLA Breached</span>
      </span>
    );
  }

  const atRisk = remainingMins <= 10;
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold',
        atRisk
          ? 'bg-amber-50 text-amber-800 border-amber-200 [data-theme=dark]_&:bg-amber-950/70 [data-theme=dark]_&:text-amber-300 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFBE5C] [data-theme=high-contrast]_&:border-white'
          : 'bg-indigoPrimary/10 text-indigoPrimary border-indigoPrimary/20 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-white [data-theme=high-contrast]_&:border-white'
      )}
    >
      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>SLA: {formatDuration(remainingMins)} left</span>
    </span>
  );
}
