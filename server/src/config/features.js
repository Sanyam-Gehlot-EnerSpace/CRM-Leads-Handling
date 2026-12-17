/**
 * FILE: server/src/config/features.js
 * PURPOSE (plain English): Holds master on/off switches (feature flags) for all 12 premium CRM modules so teams can enable or disable individual capabilities cleanly.
 * TECHNICAL NOTES: Defaults every flag to enabled unless explicitly turned off via `FEATURE_<NAME>=false` in environment variables.
 */

function flagEnabled(envKey, defaultValue = true) {
  const raw = process.env[envKey];
  if (raw === undefined || raw === '') return defaultValue;
  return String(raw).toLowerCase() !== 'false' && raw !== '0';
}

export const FEATURES = Object.freeze({
  LEAD_SCORING: flagEnabled('FEATURE_LEAD_SCORING', true),
  TASKS_CALENDAR: flagEnabled('FEATURE_TASKS_CALENDAR', true),
  SLA_TRACKING: flagEnabled('FEATURE_SLA_TRACKING', true),
  TAGS_SAVED_VIEWS: flagEnabled('FEATURE_TAGS_SAVED_VIEWS', true),
  COMMAND_PALETTE: flagEnabled('FEATURE_COMMAND_PALETTE', true),
  DUPLICATE_REVIEW: flagEnabled('FEATURE_DUPLICATE_REVIEW', true),
  MESSAGE_TEMPLATES: flagEnabled('FEATURE_MESSAGE_TEMPLATES', true),
  GOALS_LEADERBOARD: flagEnabled('FEATURE_GOALS_LEADERBOARD', true),
  REPORTS_BUILDER: flagEnabled('FEATURE_REPORTS_BUILDER', true),
  WEBHOOK_LOGS: flagEnabled('FEATURE_WEBHOOK_LOGS', true),
  AUDIT_LOGS: flagEnabled('FEATURE_AUDIT_LOGS', true),
  ONBOARDING_TOUR: flagEnabled('FEATURE_ONBOARDING_TOUR', true),
});
