/**
 * FILE: server/src/utils/normalizer.js
 * PURPOSE (plain English): Cleans messy human contact details — fixing capitalization on names, lowercasing emails, and formatting phone numbers into one international standard (E.164).
 * TECHNICAL NOTES: Uses `libphonenumber-js` for E.164 conversion and strict validation. Returns structured validation flags so callers can return clear error messages.
 */

import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { z } from 'zod';
import { checkCalendarDate } from '../validators/dateValidator.js';

const emailValidator = z.string().email();

/**
 * Cleans whitespace and applies sensible Title Case to a person's full name.
 * What: Collapses multiple spaces and capitalizes words when input is all-lowercase or all-uppercase.
 * Why: Prevents duplicate-looking names like "ALEX MORGAN" or "alex   morgan" in the dashboard.
 * Returns: Normalized full name string.
 */
export function normalizeName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  const collapsed = rawName.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  const isAllLower = collapsed === collapsed.toLowerCase();
  const isAllUpper = collapsed === collapsed.toUpperCase();

  // Preserve intentional mixed case (e.g., "McDonald", "DeLuca"); normalize single-case strings
  if (!isAllLower && !isAllUpper) {
    return collapsed;
  }

  return collapsed
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Validates and normalizes an email address.
 * What: Trims, lowercases, and validates RFC-style email format via Zod.
 * Why: Ensures reliable deduplication on `email_normalized` regardless of letter casing.
 * Returns: `{ email, emailNormalized, valid }`.
 */
export function normalizeEmail(rawEmail) {
  if (rawEmail === undefined || rawEmail === null || String(rawEmail).trim() === '') {
    return { email: null, emailNormalized: null, valid: true };
  }

  const trimmed = String(rawEmail).trim();
  const normalized = trimmed.toLowerCase();
  const parsed = emailValidator.safeParse(normalized);

  return {
    email: trimmed,
    emailNormalized: parsed.success ? normalized : null,
    valid: parsed.success,
  };
}

/**
 * Validates and converts a phone number string into E.164 format (e.g., `+14155550199`).
 * What: Parses local or international numbers using `defaultCountry` when no `+` prefix is given.
 * Why: `(415) 555-0199`, `415-555-0199`, and `+14155550199` must match the same person during dedup.
 * Returns: `{ phoneRaw, phoneE164, valid }`.
 */
export function normalizePhone(rawPhone, defaultCountry = 'US') {
  if (rawPhone === undefined || rawPhone === null || String(rawPhone).trim() === '') {
    return { phoneRaw: null, phoneE164: null, valid: true };
  }

  const trimmed = String(rawPhone).trim();
  const parsed = parsePhoneNumberFromString(trimmed, defaultCountry);

  if (parsed && parsed.isValid()) {
    return {
      phoneRaw: trimmed,
      phoneE164: parsed.number,
      valid: true,
    };
  }

  return {
    phoneRaw: trimmed,
    phoneE164: null,
    valid: false,
  };
}

/**
 * Parses and validates an incoming `submitted_at` timestamp string/number.
 * What: Accepts missing values (defaulting to now), epoch numbers, or valid ISO dates not before 2000 and not in the future.
 * Why: Blocks impossible calendar dates (e.g., Feb 30) or future timestamps from skewing analytics charts.
 * Returns: `{ date: Date, valid: boolean, reason?: string }`.
 */
export function normalizeSubmittedAt(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { date: new Date(), valid: true };
  }

  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    const dt = new Date(rawValue);
    if (Number.isNaN(dt.getTime())) {
      return { date: null, valid: false, reason: 'Invalid numeric submitted_at timestamp' };
    }
    const iso = dt.toISOString();
    const check = checkCalendarDate(iso, { notFuture: true });
    return { date: check.date, valid: check.valid, reason: check.reason };
  }

  const check = checkCalendarDate(String(rawValue), { notFuture: true });
  return { date: check.date, valid: check.valid, reason: check.reason };
}
