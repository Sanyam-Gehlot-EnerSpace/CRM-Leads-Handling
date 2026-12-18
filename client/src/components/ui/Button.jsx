/**
 * FILE: client/src/components/ui/Button.jsx
 * PURPOSE (plain English): Reusable clickable button with consistent brand colors, focus rings, and loading states.
 * TECHNICAL NOTES: Supports `primary`, `secondary`, `ghost`, and `danger` variants plus `sm` and `md` sizes.
 */

import clsx from 'clsx';

const VARIANTS = {
  primary:
    'bg-gradient-to-b from-[#494EB8] to-indigoPrimary text-white hover:brightness-105 shadow-depth-2 active:translate-y-[1px] focus-visible:ring-indigoPrimary [data-theme=dark]_&:from-[#4F46E5] [data-theme=dark]_&:to-[#4338CA] [data-theme=high-contrast]_&:bg-[#FFE600] [data-theme=high-contrast]_&:bg-none [data-theme=high-contrast]_&:text-black [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
  secondary:
    'bg-white text-ink border border-trackGrey shadow-depth-1 hover:bg-surface active:translate-y-[1px] focus-visible:ring-indigoPrimary',
  ghost: 'bg-transparent text-muted hover:text-ink hover:bg-white/70 focus-visible:ring-indigoPrimary',
  danger: 'bg-rose-600 text-white shadow-depth-1 hover:bg-rose-700 active:translate-y-[1px] focus-visible:ring-rose-500 [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs rounded-xl',
  md: 'h-10 px-4 text-sm rounded-2xl',
  icon: 'h-9 w-9 rounded-full justify-center',
};

/**
 * Styled accessible button component.
 * What: Applies consistent padding, rounded corners, disabled styling, and keyboard focus outline.
 * Why: Prevents ad-hoc button styles across forms, modals, and toolbars.
 * Returns: HTML `<button>` element.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
