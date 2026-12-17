/**
 * FILE: client/src/validators/schemas.js
 * PURPOSE (plain English): Shared browser validation rules matching the backend Zod schemas so users get instant, friendly inline error messages before submitting forms or date filters.
 * TECHNICAL NOTES: Enforces strict calendar date checks (`YYYY-MM-DD`, no Feb 30, `from <= to`, max 366-day range), login, settings, sources, and note validation.
 */

import { z } from 'zod';

export const MIN_DATE_STR = '2000-01-01';
export const MAX_DATE_STR = '2100-12-31';
export const MAX_FILTER_RANGE_DAYS = 366;

/**
 * Strictly validates a `YYYY-MM-DD` string as a real calendar date within [2000..2100].
 * What: Parses year/month/day and verifies no UTC date overflow occurred.
 * Why: Catches impossible dates (like Feb 30) consistently with server `dateValidator.js`.
 * Returns: Valid UTC Date or null.
 */
export function parseStrictDateOnly(value) {
  if (!value || typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

/**
 * Validates a pair of `from` and `to` filter date strings.
 * What: Checks real calendar dates, `from <= to`, and `to - from <= 366 days`.
 * Why: Blocks invalid date filter selections in `Filters.jsx` with inline feedback.
 * Returns: Error string or empty string `''` when valid.
 */
export function validateFilterDateRange(from, to) {
  if (from && !parseStrictDateOnly(from)) {
    return '"From" must be a valid calendar date (2000–2100).';
  }
  if (to && !parseStrictDateOnly(to)) {
    return '"To" must be a valid calendar date (2000–2100).';
  }
  if (from && to) {
    const f = parseStrictDateOnly(from);
    const t = parseStrictDateOnly(to);
    if (f.getTime() > t.getTime()) {
      return '"From" date must be on or before "To" date.';
    }
    const diffDays = Math.ceil((t.getTime() - f.getTime()) / 86_400_000);
    if (diffDays > MAX_FILTER_RANGE_DAYS) {
      return `Date range cannot exceed ${MAX_FILTER_RANGE_DAYS} days.`;
    }
  }
  return '';
}

export const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const settingsFormSchema = z.object({
  workspace_name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters.')
    .max(120, 'Workspace name cannot exceed 120 characters.'),
  dedup_window_days: z.coerce
    .number({ invalid_type_error: 'Dedup window must be a whole number.' })
    .int('Dedup window must be a whole number.')
    .min(1, 'Dedup window must be at least 1 day.')
    .max(365, 'Dedup window cannot exceed 365 days.'),
  default_country: z
    .string()
    .trim()
    .length(2, 'Default country must be a 2-letter ISO code (e.g. US, IN, GB).')
    .regex(/^[A-Za-z]{2}$/, 'Use 2 letters only (e.g. US).')
    .transform((v) => v.toUpperCase()),
});

export const sourceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Channel name must be at least 2 characters.')
    .max(120, 'Channel name cannot exceed 120 characters.'),
});

export const noteFormSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Note cannot be empty.')
    .max(3000, 'Note cannot exceed 3000 characters.'),
});
