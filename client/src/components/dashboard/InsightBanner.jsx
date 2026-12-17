/**
 * FILE: client/src/components/dashboard/InsightBanner.jsx
 * PURPOSE (plain English): Displays the plain-English growth insight sentence at the bottom of the Lead Source Distribution card (for example, highlighting which marketing channel grew fastest this month).
 * TECHNICAL NOTES: Pure presentational component memoized with `React.memo`. Supports loading skeleton state.
 */

import { memo } from 'react';
import { Sparkles, TrendingUp } from 'lucide-react';
import { Skeleton } from '../ui/index.js';

/**
 * Auto-generated growth insight pill banner.
 * What: Renders a soft pastel banner with an icon and plain-English channel growth message.
 * Why: Surfaces actionable momentum at a glance without forcing users to calculate percentages manually.
 * Returns: Memoized banner JSX element.
 */
export const InsightBanner = memo(function InsightBanner({
  message = '',
  growthPct = 0,
  isLoading = false,
}) {
  if (isLoading) {
    return <Skeleton className="h-11 w-full rounded-2xl" />;
  }

  if (!message) return null;

  const Icon = Number(growthPct) > 0 ? TrendingUp : Sparkles;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-2xl bg-surface/90 border border-lavender/45 px-3.5 py-2.5"
    >
      <div className="w-7 h-7 rounded-xl bg-indigoPrimary/10 text-indigoPrimary flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      </div>
      <p className="text-xs font-semibold text-ink leading-snug">{message}</p>
    </div>
  );
});
