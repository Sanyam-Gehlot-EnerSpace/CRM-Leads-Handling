/**
 * FILE: client/src/components/ui/Badge.jsx
 * PURPOSE (plain English): Displays small colored pill labels for lead pipeline stages (New, Contacted, Qualified, Converted, Lost) or channel tags.
 * TECHNICAL NOTES: Uses STATUS_META color mappings from `styles/tokens.js`.
 */

import clsx from 'clsx';
import { STATUS_META } from '../../styles/tokens.js';

/**
 * Status pill badge component.
 * What: Renders a subtle colored pill with a status dot and human label.
 * Why: Lets team members scan lead stages instantly in tables, Kanban cards, and drawers.
 * Returns: Styled `<span>` badge.
 */
export function StatusBadge({ status, className = '' }) {
  const meta = STATUS_META[status] || STATUS_META.new;
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap',
        meta.bg,
        meta.text,
        className
      )}
    >
      <span className={clsx('w-1.5 h-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

/**
 * Neutral or accent pill badge for general tags (e.g., source type, merge count).
 * What: Renders a compact pill badge.
 * Why: Reusable tag element across Sources, Leads, and Drawer views.
 * Returns: Styled `<span>`.
 */
export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'bg-surface text-muted',
    indigo: 'bg-[#EEF0FF] text-indigoPrimary',
    green: 'bg-[#EAF8E8] text-[#2D7A2A]',
    peach: 'bg-[#FFF3E0] text-[#A66316]',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold',
        tones[tone] || tones.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}
