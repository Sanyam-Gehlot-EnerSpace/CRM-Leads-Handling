/**
 * FILE: server/src/validators/dateValidator.js
 * PURPOSE (plain English): Strictly checks calendar dates and date ranges (for example blocking Feb 30, dates before year 2000, inverted From/To ranges, future lead submission times, and past follow-up dates).
 * TECHNICAL NOTES: Parses YYYY-MM-DD and full ISO-8601 strings in UTC without JS Date overflow quirks. Enforces MAX_FILTER_RANGE_DAYS (366).
 */

export const MIN_VALID_YEAR = 2000;
export const MAX_VALID_YEAR = 2100;
export const MAX_FILTER_RANGE_DAYS = 366;
const FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000; // 5 minutes tolerance

/**
 * Parses an ISO date (`YYYY-MM-DD`) or ISO-8601 timestamp strictly without calendar overflow.
 * What: Validates regex format, constructs UTC Date, and confirms year/month/day did not roll over (rejects `2026-02-30`).
 * Why: JavaScript `new Date('2026-02-30')` silently turns Feb 30 into March 2 if unchecked.
 * Returns: Valid `Date` instance or `null`.
 */
export function parseStrictCalendarDate(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (year < MIN_VALID_YEAR || year > MAX_VALID_YEAR || month < 1 || month > 12 || day < 1 || day > 31) {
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

  // Full ISO timestamp check (`YYYY-MM-DDTHH:mm:ss...`)
  const isoPrefixMatch = /^(\d{4})-(\d{2})-(\d{2})T/.exec(trimmed);
  if (!isoPrefixMatch) return null;
  const year = Number(isoPrefixMatch[1]);
  const month = Number(isoPrefixMatch[2]);
  const day = Number(isoPrefixMatch[3]);
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return null;
  if (year < MIN_VALID_YEAR || year > MAX_VALID_YEAR) return null;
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
 * Validates that a date string is a real calendar date in bounds [2000..2100] and optionally not in the future/past.
 * What: Wraps `parseStrictCalendarDate` with optional `notFuture` or `notPast` checks.
 * Why: Used across Zod `.refine()` checks for `from`, `to`, `submitted_at`, and `follow_up_at`.
 * Returns: `{ valid: boolean, date: Date | null, reason?: string }`.
 */
export function checkCalendarDate(value, { notFuture = false, notPast = false } = {}) {
  const date = parseStrictCalendarDate(value);
  if (!date) {
    return {
      valid: false,
      date: null,
      reason: `Enter a real calendar date (YYYY-MM-DD) between ${MIN_VALID_YEAR} and ${MAX_VALID_YEAR}`,
    };
  }

  const nowMs = Date.now();
  if (notFuture && date.getTime() > nowMs + FUTURE_CLOCK_SKEW_MS) {
    return { valid: false, date: null, reason: 'Date cannot be in the future' };
  }
  if (notPast && date.getTime() < nowMs - FUTURE_CLOCK_SKEW_MS) {
    return { valid: false, date: null, reason: 'Follow-up date cannot be in the past' };
  }

  return { valid: true, date };
}

/**
 * Validates that `from <= to` and span does not exceed `MAX_FILTER_RANGE_DAYS`.
 * What: Compares parsed `from` and `to` dates.
 * Why: Prevents inverted filter ranges and unbounded multi-year export queries.
 * Returns: `{ valid: boolean, reason?: string }`.
 */
export function checkDateRange(fromStr, toStr) {
  if (!fromStr || !toStr) return { valid: true };
  const fromDate = parseStrictCalendarDate(fromStr);
  const toDate = parseStrictCalendarDate(toStr);
  if (!fromDate || !toDate) return { valid: true };

  if (fromDate.getTime() > toDate.getTime()) {
    return { valid: false, reason: '"From" date must be on or before "To" date' };
  }

  const diffDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / 86_400_000);
  if (diffDays > MAX_FILTER_RANGE_DAYS) {
    return {
      valid: false,
      reason: `Date range cannot exceed ${MAX_FILTER_RANGE_DAYS} days`,
    };
  }

  return { valid: true };
}
