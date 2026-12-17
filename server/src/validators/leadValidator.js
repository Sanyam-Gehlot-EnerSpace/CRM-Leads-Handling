/**
 * FILE: server/src/validators/leadValidator.js
 * PURPOSE (plain English): Enforces strict validation rules on search queries, date ranges, pipeline status edits, follow-up dates, bulk actions, notes, and workspace settings.
 * TECHNICAL NOTES: Uses Zod schemas + `dateValidator` calendar helpers so invalid dates, oversized strings, or unknown sort/status keys are rejected before hitting PostgreSQL.
 */

import { z } from 'zod';
import { DEFAULT_PAGE_LIMIT, LEAD_STATUSES, MAX_PAGE_LIMIT } from '../config/constants.js';
import { checkCalendarDate, checkDateRange } from './dateValidator.js';

const SAFE_NAME_REGEX = /^[\p{L}\p{N}\s.'-]+$/u;
const SAFE_CAMPAIGN_REGEX = /^[\p{L}\p{N}\s._\-/:+]*$/u;

/**
 * Strips ASCII control characters from free-text search queries.
 * What: Removes `\u0000-\u001F` and `\u007F` and trims whitespace.
 * Why: Prevents malformed control bytes from entering ILIKE queries.
 * Returns: Sanitized string.
 */
export function sanitizeSearchQuery(str) {
  // eslint-disable-next-line no-control-regex
  return String(str).replace(/[\u0000-\u001f\u007f]/g, '').trim();
}

export const leadIdParamSchema = z.object({
  id: z.string().uuid('Invalid lead ID'),
});

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid resource UUID'),
});

const optionalCalendarDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === '' ? undefined : v))
  .refine((v) => !v || checkCalendarDate(v).valid, {
    message: 'Invalid calendar date (expected real YYYY-MM-DD between 2000 and 2100)',
  });

export const listLeadsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1, 'Page must be >= 1').default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be >= 1')
      .max(MAX_PAGE_LIMIT, `Limit cannot exceed ${MAX_PAGE_LIMIT}`)
      .default(DEFAULT_PAGE_LIMIT),
    q: z
      .string()
      .max(120, 'Search query cannot exceed 120 characters')
      .transform(sanitizeSearchQuery)
      .optional(),
    source: z.string().trim().max(120).optional(),
    status: z.enum(LEAD_STATUSES).optional(),
    assignee: z
      .string()
      .trim()
      .max(64)
      .refine(
        (v) => !v || v === 'unassigned' || z.string().uuid().safeParse(v).success,
        'Assignee must be a valid UUID or "unassigned"'
      )
      .optional(),
    from: optionalCalendarDate,
    to: optionalCalendarDate,
    temperature: z.enum(['hot', 'warm', 'cold']).optional(),
    tag: z.string().trim().max(64).optional(),
    sort: z
      .enum(['newest', 'oldest', 'name_asc', 'name_desc', 'updated', 'score_desc', 'sla_due'])
      .optional()
      .default('newest'),
  })
  .superRefine((data, ctx) => {
    const range = checkDateRange(data.from, data.to);
    if (!range.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: range.reason,
      });
    }
  });

export const updateLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    assigned_to: z.string().uuid('Invalid assignee ID').nullable().optional(),
    full_name: z
      .string()
      .trim()
      .min(1, 'Full name is required')
      .max(160, 'Full name cannot exceed 160 characters')
      .regex(SAFE_NAME_REGEX, 'Full name contains unsupported characters')
      .optional(),
    email: z.string().trim().email('Invalid email address').max(255).nullable().optional(),
    phone: z.string().trim().max(40, 'Phone number is too long').nullable().optional(),
    message: z.string().trim().max(4000, 'Message cannot exceed 4000 characters').nullable().optional(),
    campaign: z
      .string()
      .trim()
      .max(160, 'Campaign cannot exceed 160 characters')
      .regex(SAFE_CAMPAIGN_REGEX, 'Campaign contains invalid characters')
      .nullable()
      .optional(),
    follow_up_at: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => !v || checkCalendarDate(v, { notPast: true }).valid, {
        message: 'Follow-up date must be a valid future/today date',
      }),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const bulkUpdateLeadsSchema = z
  .object({
    leadIds: z.array(z.string().uuid('Invalid lead ID in bulk selection')).min(1).max(100),
    status: z.enum(LEAD_STATUSES).optional(),
    assigned_to: z.string().uuid('Invalid assignee ID').nullable().optional(),
  })
  .strict()
  .refine((data) => data.status !== undefined || data.assigned_to !== undefined, {
    message: 'Specify status or assigned_to for bulk update',
  });

export const createNoteSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, 'Note cannot be empty')
      .max(3000, 'Note cannot exceed 3000 characters'),
  })
  .strict();

export const updateSettingsSchema = z
  .object({
    workspace_name: z
      .string()
      .trim()
      .min(2, 'Workspace name must be at least 2 characters')
      .max(120, 'Workspace name cannot exceed 120 characters')
      .optional(),
    dedup_window_days: z.coerce
      .number()
      .int()
      .min(1, 'Dedup window must be at least 1 day')
      .max(365, 'Dedup window cannot exceed 365 days')
      .optional(),
    default_country: z
      .string()
      .trim()
      .length(2, 'Use a 2-letter ISO country code like US or IN')
      .regex(/^[A-Za-z]{2}$/, 'Country code must contain 2 letters')
      .transform((v) => v.toUpperCase())
      .optional(),
    scoring_weights: z
      .object({
        source: z.coerce.number().min(0).max(100),
        completeness: z.coerce.number().min(0).max(100),
        campaign: z.coerce.number().min(0).max(100),
        speed: z.coerce.number().min(0).max(100),
        engagement: z.coerce.number().min(0).max(100),
        repeat: z.coerce.number().min(0).max(100),
      })
      .strict()
      .optional(),
  })
  .strict();

export const timelineQuerySchema = z.object({
  range: z.enum(['week', 'month', 'year']).optional().default('year'),
});
