/**
 * FILE: client/src/components/ui/Drawer.jsx
 * PURPOSE (plain English): Slide-out side panel used for viewing and editing a lead's full details, notes, and activity timeline without leaving the current page.
 * TECHNICAL NOTES: Accessible `role="dialog"` with Escape key closing and backdrop click dismissal.
 */

import { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Accessible slide-over side drawer component.
 * What: Renders a fixed right-aligned frosted panel when `open` is true.
 * Why: Keeps context while inspecting a lead's full contact details, UTMs, and history.
 * Returns: Drawer JSX element or null when closed.
 */
export function Drawer({ open, onClose, title, subtitle = '', children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-drawer)] flex justify-end">
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-[var(--z-drawer)] w-full max-w-xl bg-surface h-full shadow-2xl border-l border-white flex flex-col overflow-hidden"
      >
        <header className="px-6 py-5 bg-white/80 border-b border-trackGrey flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink truncate">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-full bg-surface hover:bg-trackGrey flex items-center justify-center text-muted hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </aside>
    </div>
  );
}
