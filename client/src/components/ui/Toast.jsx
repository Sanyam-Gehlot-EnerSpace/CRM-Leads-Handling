/**
 * FILE: client/src/components/ui/Toast.jsx
 * PURPOSE (plain English): Displays brief pop-up notifications in the corner (for example, when a brand-new lead arrives live or an export finishes).
 * TECHNICAL NOTES: Provides `ToastProvider` and `useToast()` hook with auto-dismiss and manual close button.
 */

import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import clsx from 'clsx';

const ToastContext = createContext(null);

/**
 * Manages and renders floating toast notifications at the bottom-right corner.
 * What: Exposes `addToast({ title, description, tone })` and auto-removes items after 4.5 seconds.
 * Why: Alerts users immediately on SSE events (`lead.created`, `lead.merged`) and form actions.
 * Returns: Provider wrapper with toast stack portal.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, description = '', tone = 'info' }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      setTimeout(() => removeToast(id), 4500);
    },
    [removeToast]
  );

  const icons = {
    success: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
    error: <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />,
    info: <Info className="w-4 h-4 text-indigoPrimary shrink-0" />,
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[var(--z-toast)] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={clsx(
              'pointer-events-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-pill border border-white px-4 py-3 flex items-start gap-3 transition-all'
            )}
          >
            <div className="mt-0.5">{icons[toast.tone] || icons.info}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-muted mt-0.5 line-clamp-2">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-muted hover:text-ink rounded-full p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * Hook returning `{ addToast }` from ToastProvider.
 * What: Reads ToastContext safely.
 * Why: Lets any page or SSE listener trigger a corner notification.
 * Returns: `{ addToast }`.
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
