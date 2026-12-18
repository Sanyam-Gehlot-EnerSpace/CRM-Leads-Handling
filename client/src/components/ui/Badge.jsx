/**
 * FILE: client/src/components/ui/Badge.jsx
 * PURPOSE (plain English): Displays small colored pill labels with semantic icons for lead pipeline stages (New, Contacted, Qualified, Converted, Lost) or channel tags.
 * TECHNICAL NOTES: Uses STATUS_META color mappings and pairs every status with a distinct icon so status never relies on color alone.
 */

import clsx from 'clsx';
import { CheckCircle2, PhoneCall, Sparkles, Star, XCircle } from 'lucide-react';
import { STATUS_META } from '../../styles/tokens.js';

const STATUS_ICONS = {
  sparkles: Sparkles,
  phone: PhoneCall,
  star: Star,
  check: CheckCircle2,
  x: XCircle,
};

/**
 * Status pill badge component.
 * What: Renders a colored pill with a semantic icon and human label.
 * Why: Ensures accessibility in High Contrast and color-blind viewing modes alongside visual scannability.
 * Returns: Styled `<span>` badge.
 */
export function StatusBadge({ status, className = '' }) {
  const meta = STATUS_META[status] || STATUS_META.new;
  const IconComp = STATUS_ICONS[meta.icon] || Sparkles;

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap',
        meta.bg,
        meta.text,
        className
      )}
    >
      <IconComp className="w-3 h-3 shrink-0" aria-hidden="true" />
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
    neutral: 'bg-surface text-muted [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    indigo: 'bg-indigoPrimary/12 text-indigoPrimary [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    green: 'bg-[#EAF8E8] text-[#1F5C1C] [data-theme=dark]_&:bg-[#1E4627] [data-theme=dark]_&:text-[#8FD18A] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#6BFF8B] [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    peach: 'bg-[#FFF3E0] text-[#8B4E08] [data-theme=dark]_&:bg-[#4A361A] [data-theme=dark]_&:text-[#F7C98B] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFBE5C] [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    amber: 'bg-[#FFF3E0] text-[#8B4E08] [data-theme=dark]_&:bg-[#4A361A] [data-theme=dark]_&:text-[#F7C98B] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFBE5C] [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    rose: 'bg-rose-50 text-rose-700 [data-theme=dark]_&:bg-rose-950/70 [data-theme=dark]_&:text-rose-200 [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FF8DA1] [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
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
