/**
 * FILE: client/src/components/ui/Segmented.jsx
 * PURPOSE (plain English): Provides the pill-shaped toggle switch (like Week / Month / Year) used on charts and view switchers.
 * TECHNICAL NOTES: Accessible `role="tablist"` control highlighting the active option in deep indigo or crisp white.
 */

import clsx from 'clsx';

/**
 * Segmented pill control component.
 * What: Renders mutually exclusive option buttons inside a soft rounded track.
 * Why: Matches the Week / Month / Year toggle in the reference dashboard and Table / Kanban switcher.
 * Returns: Tablist container element.
 */
export function Segmented({ options, value, onChange, className = '' }) {
  return (
    <div
      role="tablist"
      className={clsx(
        'inline-flex items-center bg-surface p-1 rounded-full border border-trackGrey/70',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={clsx(
              'min-h-[36px] sm:min-h-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary',
              active
                ? 'bg-indigoPrimary text-white shadow-sm'
                : 'text-muted hover:text-ink'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
