/**
 * FILE: client/src/components/ui/Input.jsx
 * PURPOSE (plain English): Styled text inputs, dropdown selects, and text boxes with clear labels and validation error messages.
 * TECHNICAL NOTES: Uses `React.forwardRef` so `react-hook-form` registers cleanly on every field.
 */

import { forwardRef } from 'react';
import clsx from 'clsx';

const baseFieldClass =
  'w-full bg-white border border-trackGrey rounded-2xl px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-indigoPrimary/30 focus:border-indigoPrimary transition-colors';

/**
 * Labeled text input supporting react-hook-form ref forwarding.
 * What: Renders optional label, `<input>`, and error message.
 * Why: Standardizes form inputs across Login, Sources, Settings, and Lead Drawer.
 * Returns: Field wrapper JSX element.
 */
export const Input = forwardRef(function Input({ label, error, className = '', id, ...props }, ref) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-ink">
          {label}
        </label>
      )}
      <input ref={ref} id={id} className={clsx(baseFieldClass, className)} {...props} />
      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
});

/**
 * Labeled dropdown `<select>` component.
 * What: Renders optional label, `<select>`, and error caption.
 * Why: Consistent styling for pipeline stage, source, and assignee dropdowns.
 * Returns: Select wrapper JSX element.
 */
export const Select = forwardRef(function Select(
  { label, error, className = '', id, children, ...props },
  ref
) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-ink">
          {label}
        </label>
      )}
      <select ref={ref} id={id} className={clsx(baseFieldClass, className)} {...props}>
        {children}
      </select>
      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
});

/**
 * Labeled multiline `<textarea>` component.
 * What: Renders optional label, `<textarea>`, and error caption.
 * Why: Used in Lead notes and source mapping editors.
 * Returns: Textarea wrapper JSX element.
 */
export const Textarea = forwardRef(function Textarea(
  { label, error, className = '', id, ...props },
  ref
) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-ink">
          {label}
        </label>
      )}
      <textarea ref={ref} id={id} className={clsx(baseFieldClass, className)} {...props} />
      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
});
