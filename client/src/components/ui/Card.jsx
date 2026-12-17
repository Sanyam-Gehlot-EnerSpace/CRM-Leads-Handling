/**
 * FILE: client/src/components/ui/Card.jsx
 * PURPOSE (plain English): Provides the soft, rounded white card container used for every KPI box, chart, and lead card across the platform.
 * TECHNICAL NOTES: Supports `hover` lift micro-interaction and `highlight` ring for newly arrived SSE leads.
 */

import clsx from 'clsx';

/**
 * Rounded white/translucent dashboard card container.
 * What: Wraps child content in rounded-card (`22px`) soft-shadow card styling.
 * Why: Enforces consistent padding, elevation, and translucent surface language everywhere.
 * Returns: Styled `div` element.
 */
export function Card({ children, className = '', hover = false, highlight = false, ...props }) {
  return (
    <div
      className={clsx(
        'bg-white/95 rounded-card shadow-card border border-white/80 p-5 transition-all duration-200',
        hover && 'hover:-translate-y-0.5 hover:shadow-soft motion-reduce:hover:translate-y-0',
        highlight && 'ring-2 ring-accentGreen ring-offset-2 ring-offset-surface',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
