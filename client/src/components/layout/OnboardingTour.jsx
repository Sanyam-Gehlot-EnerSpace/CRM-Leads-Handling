/**
 * FILE: client/src/components/layout/OnboardingTour.jsx
 * PURPOSE (plain English): Welcomes first-time users with a skippable 4-step walkthrough of LeadPulse features and displays a What's New release highlights dialog on demand.
 * TECHNICAL NOTES: Persists tour completion via `POST /api/auth/onboarding` so skipped or finished tours stay dismissed across sessions. Uses `HeroOrb3D` in Light/Dark modes and flat border contrast in High Contrast.
 */

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Flame, Gift, Keyboard, Sparkles, Target, X } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../api/authContext.jsx';
import { isFeatureEnabled } from '../../config/features.js';
import { useTheme } from '../../styles/themeContext.jsx';
import { Button, HeroOrb3D } from '../ui/index.js';

const TOUR_STEPS = [
  {
    icon: Flame,
    title: 'Instant Lead Scoring & SLA Accountability',
    desc: 'Every captured lead is automatically scored 0–100 (Hot, Warm, Cold) with a transparent "Why this score?" popover and live first-response SLA countdown.',
  },
  {
    icon: CheckCircle2,
    title: 'Zero-Leakage Tasks & Calendar',
    desc: 'Schedule calls, emails, and demos directly inside any Lead Drawer or manage Today, Upcoming, and Overdue queues in Week/Month Calendar views.',
  },
  {
    icon: Keyboard,
    title: 'Press Ctrl/Cmd + K Anywhere',
    desc: 'Search leads globally, jump between pages, apply Hot filters, or switch Light/Dark/High-Contrast themes without touching your mouse.',
  },
  {
    icon: Target,
    title: 'Quotas, Outreach & Branded PDF Reports',
    desc: 'Send personalized Email/WhatsApp/SMS templates, merge fuzzy duplicates safely with 14-day undo, track team goals, and download branded PDF digests.',
  },
];

const WHATS_NEW_HIGHLIGHTS = [
  '0–100 Lead Scoring + Hot/Warm/Cold temperature triage',
  'Follow-up Tasks Queue & Interactive Week/Month Calendar',
  'Per-source First-Response SLA Timers & Breach Notifications',
  'Reusable Lead Tags & Pinned Personal/Shared Saved Views',
  'Global Ctrl/Cmd + K Command Palette & ? Keyboard Shortcuts',
  'Side-by-side Duplicate Review Center with 14-day Undo',
  'Personalized Email/WhatsApp/SMS Message Templates',
  'Monthly Sales Quotas, Leaderboard Rankings & ROI',
  'Custom CSV & Branded pdfkit PDF Reports Builder',
  'Webhook Health Monitoring, Sanitized Logs & One-click Retry',
];

/**
 * Interactive skippable first-time user Onboarding Tour modal.
 * What: Walks newly onboarded users through 4 core workflows with Back/Next/Skip controls.
 * Why: Accelerates rep & manager ramp-up while saving completion state to PostgreSQL.
 * Returns: Dialog JSX or null when completed or disabled.
 */
export function OnboardingTour() {
  const { user, setUser } = useAuth({ optional: true }) || {};
  const { theme } = useTheme();
  const [step, setStep] = useState(0);
  const [dismissedLocally, setDismissedLocally] = useState(false);

  const completeMutation = useMutation({
    mutationFn: () =>
      apiFetch('/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({ completed: true }),
      }),
    onSuccess: (res) => {
      if (setUser && res?.user) {
        setUser(res.user);
      }
      setDismissedLocally(true);
    },
    onError: () => {
      setDismissedLocally(true);
    },
  });

  if (
    dismissedLocally ||
    !user ||
    user.onboarding_completed !== false ||
    !isFeatureEnabled(user, 'ONBOARDING_TOUR')
  ) {
    return null;
  }

  const current = TOUR_STEPS[step];
  const StepIcon = current.icon;
  const isLast = step === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] bg-ink/40 backdrop-blur-xs flex items-center justify-center px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to LeadPulse Tour"
    >
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-depth-5 border border-trackGrey/80 p-6 space-y-5 overflow-hidden">
        {theme !== 'high-contrast' && (
          <div className="absolute -top-10 -right-10 opacity-40 pointer-events-none">
            <HeroOrb3D size={140} />
          </div>
        )}

        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigoPrimary/12 text-indigoPrimary flex items-center justify-center">
              <StepIcon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigoPrimary">
                Step {step + 1} of {TOUR_STEPS.length} · Welcome Tour
              </span>
              <h2 className="text-base font-extrabold text-ink">{current.title}</h2>
            </div>
          </div>

          <button
            type="button"
            aria-label="Skip onboarding tour"
            onClick={() => completeMutation.mutate()}
            className="p-1.5 rounded-full text-muted hover:text-ink hover:bg-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="relative text-sm text-muted leading-relaxed">{current.desc}</p>

        <div className="relative flex items-center justify-between pt-2 border-t border-trackGrey/60">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step ? 'w-6 bg-indigoPrimary' : 'w-2 bg-trackGrey'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={completeMutation.isPending}
              onClick={() => completeMutation.mutate()}
            >
              Skip Tour
            </Button>

            {isLast ? (
              <Button
                size="sm"
                disabled={completeMutation.isPending}
                onClick={() => completeMutation.mutate()}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Get Started
              </Button>
            ) : (
              <Button size="sm" onClick={() => setStep((s) => s + 1)}>
                Next
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Release notes dialog triggered from TopBar or Shortcuts showing newly added capabilities.
 * What: Displays curated bullet highlights of LeadPulse v2.0 features.
 * Why: Keeps existing workspace users informed of new workflows at a glance.
 * Returns: Dialog JSX or null when closed.
 */
export function WhatsNewModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] bg-ink/35 backdrop-blur-xs flex items-center justify-center px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="What's New in LeadPulse"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-depth-5 border border-trackGrey/80 p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-trackGrey/60 pb-3">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-indigoPrimary" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-ink">What&apos;s New in LeadPulse</h2>
          </div>
          <button
            type="button"
            aria-label="Close What's New"
            onClick={onClose}
            className="p-1 rounded-full text-muted hover:text-ink hover:bg-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {WHATS_NEW_HIGHLIGHTS.map((item) => (
            <li key={item} className="flex items-start gap-2 text-xs text-ink">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex justify-end pt-2 border-t border-trackGrey/60">
          <Button size="sm" onClick={onClose}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}
