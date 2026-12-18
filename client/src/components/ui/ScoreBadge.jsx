/**
 * FILE: client/src/components/ui/ScoreBadge.jsx
 * PURPOSE (plain English): Displays a lead's 0–100 quality score ring and Hot/Warm/Cold temperature badge, plus a hover/click breakdown explaining why that score was awarded.
 * TECHNICAL NOTES: Accessible tooltip/popover using semantic Flame, Sun, and Snowflake icons so temperature never relies on color alone.
 */

import { useState } from 'react';
import { Flame, Snowflake, Sun } from 'lucide-react';
import clsx from 'clsx';

const TEMP_META = {
  hot: {
    label: 'Hot',
    icon: Flame,
    ringColor: '#EF4444',
    pillClass:
      'bg-rose-50 text-rose-700 border-rose-200 [data-theme=dark]_&:bg-rose-950/70 [data-theme=dark]_&:text-rose-300 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFE600] [data-theme=high-contrast]_&:border-white',
  },
  warm: {
    label: 'Warm',
    icon: Sun,
    ringColor: '#F59E0B',
    pillClass:
      'bg-amber-50 text-amber-800 border-amber-200 [data-theme=dark]_&:bg-amber-950/70 [data-theme=dark]_&:text-amber-300 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFBE5C] [data-theme=high-contrast]_&:border-white',
  },
  cold: {
    label: 'Cold',
    icon: Snowflake,
    ringColor: '#60A5FA',
    pillClass:
      'bg-sky-50 text-sky-700 border-sky-200 [data-theme=dark]_&:bg-sky-950/70 [data-theme=dark]_&:text-sky-300 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#7AD7FF] [data-theme=high-contrast]_&:border-white',
  },
};

/**
 * Circular SVG score ring + Hot/Warm/Cold badge with "Why this score?" popover.
 * What: Renders numeric score ring and expandable factor breakdown tooltip.
 * Why: Helps sales reps prioritize hot leads immediately and trust how scores are calculated.
 * Returns: Interactive score badge JSX.
 */
export function ScoreBadge({
  score = 0,
  temperature = 'cold',
  breakdown = null,
  compact = false,
  readOnly = false,
}) {
  const [open, setOpen] = useState(false);
  const numericScore = Math.max(0, Math.min(100, Number(score) || 0));
  const meta = TEMP_META[temperature] || TEMP_META.cold;
  const IconComp = meta.icon;

  const r = 11;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - numericScore / 100);
  const factors = breakdown?.factors || [];

  const ringAndLabel = (
    <>
      <svg viewBox="0 0 28 28" className="w-4 h-4 -rotate-90 shrink-0" aria-hidden="true">
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="3.5"
        />
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke={meta.ringColor}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span>{numericScore}</span>
      {!compact && (
        <>
          <IconComp className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{meta.label}</span>
        </>
      )}
    </>
  );

  if (readOnly) {
    return (
      <span
        aria-label={`Score ${numericScore} out of 100 (${meta.label})`}
        className={clsx(
          'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold',
          meta.pillClass
        )}
      >
        {ringAndLabel}
      </span>
    );
  }

  return (
    <div
      className="relative inline-flex items-center gap-1.5"
      onMouseEnter={() => factors.length > 0 && setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => factors.length > 0 && setOpen((prev) => !prev)}
        aria-label={`Score ${numericScore} out of 100 (${meta.label})`}
        className={clsx(
          'inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 rounded-full border px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] font-bold transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
          meta.pillClass
        )}
      >
        {ringAndLabel}
      </button>

      {open && factors.length > 0 && (
        <div
          role="tooltip"
          className="absolute left-0 bottom-full mb-2 w-64 bg-white rounded-2xl shadow-depth-4 border border-trackGrey/80 p-3 z-[var(--z-popover)] text-left space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-extrabold text-ink border-b border-trackGrey/60 pb-1.5">
            <span>Why this score?</span>
            <span>{numericScore} / 100</span>
          </div>
          <ul className="space-y-1.5">
            {factors.map((f) => (
              <li key={f.key} className="text-[11px] space-y-0.5">
                <div className="flex items-center justify-between font-bold text-ink">
                  <span>{f.label}</span>
                  <span className="text-indigoPrimary">
                    +{f.points}/{f.maxPoints}
                  </span>
                </div>
                <p className="text-muted text-[10px]">{f.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
