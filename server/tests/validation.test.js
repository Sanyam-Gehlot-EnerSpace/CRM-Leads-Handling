/**
 * FILE: server/tests/validation.test.js
 * PURPOSE (plain English): Unit tests for every date, calendar, pagination, mass-assignment, and lead input validation rule (valid, invalid, and boundary inputs).
 * TECHNICAL NOTES: Directly tests `dateValidator`, `leadValidator`, `sourceValidator`, `authValidator`, `importValidator`, and `validateAndNormalizeLead`.
 */

import { describe, expect, it } from 'vitest';
import {
  checkCalendarDate,
  checkDateRange,
  parseStrictCalendarDate,
} from '../src/validators/dateValidator.js';
import {
  bulkUpdateLeadsSchema,
  createNoteSchema,
  listLeadsQuerySchema,
  sanitizeSearchQuery,
  timelineQuerySchema,
  updateLeadSchema,
  updateSettingsSchema,
} from '../src/validators/leadValidator.js';
import { createSourceSchema } from '../src/validators/sourceValidator.js';
import { loginSchema, updateUserSchema } from '../src/validators/authValidator.js';
import { importJsonBodySchema } from '../src/validators/importValidator.js';
import { validateAndNormalizeLead } from '../src/services/leadProcessingService.js';

describe('Task 2 — Shared Input & Calendar Date Validation', () => {
  it('rejects impossible calendar dates (Feb 30, Apr 31) and pre-2000 dates', () => {
    expect(parseStrictCalendarDate('2026-02-30')).toBeNull();
    expect(parseStrictCalendarDate('2026-04-31')).toBeNull();
    expect(parseStrictCalendarDate('1999-12-31')).toBeNull();
    expect(parseStrictCalendarDate('2024-02-29')).toBeInstanceOf(Date); // Leap year valid
    expect(parseStrictCalendarDate('2025-02-29')).toBeNull(); // Non-leap year rejected
  });

  it('blocks future submitted_at and past follow_up_at dates', () => {
    const futureYear = new Date().getUTCFullYear() + 2;
    const futureCheck = checkCalendarDate(`${futureYear}-06-15`, { notFuture: true });
    expect(futureCheck.valid).toBe(false);

    const pastCheck = checkCalendarDate('2020-01-10', { notPast: true });
    expect(pastCheck.valid).toBe(false);

    expect(
      checkCalendarDate(`${futureYear}-06-15`, { notPast: true }).valid
    ).toBe(true);
  });

  it('enforces from <= to and max 366-day range on filter/export queries', () => {
    expect(checkDateRange('2026-05-10', '2026-05-01').valid).toBe(false);
    expect(checkDateRange('2024-01-01', '2026-01-01').valid).toBe(false);
    expect(checkDateRange('2026-01-01', '2026-12-31').valid).toBe(true);

    const badRange = listLeadsQuerySchema.safeParse({
      from: '2026-06-15',
      to: '2026-06-01',
    });
    expect(badRange.success).toBe(false);

    const invalidDateQuery = listLeadsQuerySchema.safeParse({
      from: '2026-02-30',
    });
    expect(invalidDateQuery.success).toBe(false);
  });

  it('enforces pagination bounds, sort whitelist, and search sanitization', () => {
    expect(listLeadsQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(listLeadsQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(listLeadsQuerySchema.safeParse({ sort: 'DROP TABLE' }).success).toBe(false);
    expect(sanitizeSearchQuery('  hello\u0000world\u0007  ')).toBe('helloworld');

    const ok = listLeadsQuerySchema.safeParse({ page: '2', limit: '50', sort: 'name_asc' });
    expect(ok.success).toBe(true);
    expect(ok.data.limit).toBe(50);
  });

  it('blocks mass assignment and validates field formats across lead, source, note, user, and settings schemas', () => {
    expect(updateLeadSchema.safeParse({ id: 'hijack', status: 'new' }).success).toBe(false);
    expect(updateLeadSchema.safeParse({ full_name: '<script>alert(1)</script>' }).success).toBe(false);
    expect(updateLeadSchema.safeParse({ status: 'qualified' }).success).toBe(true);

    expect(createNoteSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(createNoteSchema.safeParse({ body: 'a'.repeat(3001) }).success).toBe(false);

    expect(
      bulkUpdateLeadsSchema.safeParse({
        leadIds: ['not-a-uuid'],
        status: 'contacted',
      }).success
    ).toBe(false);

    expect(
      updateSettingsSchema.safeParse({ default_country: 'USA' }).success
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ dedup_window_days: 400 }).success
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ default_country: 'in', dedup_window_days: 45 }).success
    ).toBe(true);

    expect(createSourceSchema.safeParse({ name: 'X', type: 'form' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '123' }).success).toBe(false);
    expect(updateUserSchema.safeParse({ role: 'superadmin' }).success).toBe(false);
    expect(timelineQuerySchema.safeParse({ range: 'decade' }).success).toBe(false);
    expect(importJsonBodySchema.safeParse({ leads: [] }).success).toBe(false);
  });

  it('rejects future submitted_at and script-like UTM/name values in lead normalization', () => {
    const futureYear = new Date().getUTCFullYear() + 2;
    expect(() =>
      validateAndNormalizeLead({
        full_name: 'Valid User',
        email: 'valid@example.com',
        submitted_at: `${futureYear}-01-01`,
      })
    ).toThrow(/Lead validation failed/);

    expect(() =>
      validateAndNormalizeLead({
        full_name: 'Valid User',
        email: 'valid@example.com',
        utm_campaign: '<script>bad</script>',
      })
    ).toThrow(/Lead validation failed/);
  });
});
