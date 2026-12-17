/**
 * FILE: client/src/components/ui/Skeleton.jsx
 * PURPOSE (plain English): Shows soft shimmering placeholder shapes while data is loading so the layout never jumps around.
 * TECHNICAL NOTES: Uses `.shimmer-skeleton` CSS animation which automatically disables under `prefers-reduced-motion`.
 */

import clsx from 'clsx';

/**
 * Animated loading placeholder block with shimmer sweep.
 * What: Renders a soft rounded shimmer bar.
 * Why: Gives smooth perceived performance on initial dashboard and table fetches.
 * Returns: Styled `<div>`.
 */
export function Skeleton({ className = 'h-4 w-full', style }) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={clsx('shimmer-skeleton rounded-xl', className)}
    />
  );
}
