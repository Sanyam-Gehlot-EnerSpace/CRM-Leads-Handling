/**
 * FILE: client/src/components/ui/Skeleton.jsx
 * PURPOSE (plain English): Shows soft pulsing placeholder shapes while data is loading so the layout never jumps around.
 * TECHNICAL NOTES: Respects `motion-reduce` utilities.
 */

import clsx from 'clsx';

/**
 * Animated loading placeholder block.
 * What: Renders a soft grey rounded pulse bar.
 * Why: Gives smooth perceived performance on initial dashboard and table fetches.
 * Returns: Styled `<div>`.
 */
export function Skeleton({ className = 'h-4 w-full' }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'bg-trackGrey/80 rounded-xl animate-pulse motion-reduce:animate-none',
        className
      )}
    />
  );
}
