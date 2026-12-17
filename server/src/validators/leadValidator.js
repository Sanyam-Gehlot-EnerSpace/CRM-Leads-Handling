/**
 * FILE: server/src/validators/leadValidator.js
 * PURPOSE (plain English): Checks search filters, stage changes, bulk actions, and note texts sent from the Leads workspace before touching the database.
 * TECHNICAL NOTES: Zod schemas for GET /api/leads query, PATCH /api/leads/:id, POST /api/leads/bulk, and POST /api/leads/:id/notes.
 */

import { z } from 'zod';
import { DEFAULT_PAGE_LIMIT, LEAD_STATUSES, MAX_PAGE_LIMIT } from '../config/constants.js';

export const leadIdParamSchema = z.object({
  id: z.string().uuid('Invalid lead ID'),
});

export const listLeadsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
  q: z.string().trim().max(160).optional(),
  source: z.string().trim().max(120).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  assignee: z.string().trim().max(64).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  sort: z
    .enum(['newest', 'oldest', 'name_asc', 'name_desc', 'updated'])
    .optional()
    .default('newest'),
});

export const updateLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    assigned_to: z.string().uuid().nullable().optional(),
    full_name: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().email().nullable().optional(),
    phone: z.string().trim().max(40).nullable().optional(),
    message: z.string().trim().max(4000).nullable().optional(),
    campaign: z.string().trim().max(160).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const bulkUpdateLeadsSchema = z
  .object({
    leadIds: z.array(z.string().uuid()).min(1).max(100),
    status: z.enum(LEAD_STATUSES).optional(),
    assigned_to: z.string().uuid().nullable().optional(),
  })
  .refine((data) => data.status !== undefined || data.assigned_to !== undefined, {
    message: 'Specify status or assigned_to for bulk update',
  });

export const createNoteSchema = z.object({
  body: z.string().trim().min(1, 'Note cannot be empty').max(3000),
});

export const updateSettingsSchema = z.object({
  workspace_name: z.string().trim().min(2).max(120).optional(),
  dedup_window_days: z.coerce.number().int().min(1).max(365).optional(),
  default_country: z
    .string()
    .trim()
    .length(2, 'Use a 2-letter ISO country code like US or IN')
    .toUpperCase()
    .optional(),
});
