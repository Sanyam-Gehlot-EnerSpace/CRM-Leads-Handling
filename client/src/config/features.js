/**
 * FILE: client/src/config/features.js
 * PURPOSE (plain English): Mirrors the backend feature flags so UI tabs, buttons, and widgets only appear when a feature is enabled.
 * TECHNICAL NOTES: Reads optional overrides from `user.features` returned by `/api/auth/me` or `VITE_FEATURE_*` env vars.
 */

export const DEFAULT_FEATURES = Object.freeze({
  LEAD_SCORING: true,
  TASKS_CALENDAR: true,
  SLA_TRACKING: true,
  TAGS_SAVED_VIEWS: true,
  COMMAND_PALETTE: true,
  DUPLICATE_REVIEW: true,
  MESSAGE_TEMPLATES: true,
  GOALS_LEADERBOARD: true,
  REPORTS_BUILDER: true,
  WEBHOOK_LOGS: true,
  AUDIT_LOGS: true,
  ONBOARDING_TOUR: true,
});

/**
 * Checks whether a named premium feature is enabled for the current workspace.
 * What: Checks `user.features[flagName]` first, then `DEFAULT_FEATURES`.
 * Why: Lets teammates toggle features centrally without broken UI panels.
 * Returns: Boolean.
 */
export function isFeatureEnabled(user, flagName) {
  if (user?.features && typeof user.features[flagName] === 'boolean') {
    return user.features[flagName];
  }
  return Boolean(DEFAULT_FEATURES[flagName]);
}
