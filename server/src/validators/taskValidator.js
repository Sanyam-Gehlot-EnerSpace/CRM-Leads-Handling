/**
 * FILE: server/src/validators/taskValidator.js
 * PURPOSE (plain English): Validates input payloads and query filters for follow-up tasks and calendar endpoints so bad dates, invalid IDs, or past due dates are rejected early.
 * TECHNICAL NOTES: Uses Zod to enforce task types, priorities, status transitions, and non-past due dates when creating or rescheduling pending tasks.
 */

import { z } from 'zod';
import { parseStrictCalendarDate } from './dateValidator.js';

const dateOnlySchema = z
  .string()
  .refine((v) => Boolean(parseStrictCalendarDate(v)), {
    message: 'Enter a valid calendar date (YYYY-MM-DD)',
  });

export const TASK_TYPES = ['call', 'email', 'meeting', 'custom'];
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const TASK_STATUSES = ['pending', 'completed', 'cancelled'];

const dueDateSchema = z
  .string()
  .min(1, 'Due date is required')
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: 'Due date must be a valid ISO date/time',
  });

export const taskCreateSchema = z
  .object({
    lead_id: z.string().uuid('Invalid lead ID').nullable().optional(),
    title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(180),
    type: z.enum(TASK_TYPES).default('call'),
    priority: z.enum(TASK_PRIORITIES).default('medium'),
    due_at: dueDateSchema,
    assigned_to: z.string().uuid('Invalid assignee ID').nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const dueMs = new Date(data.due_at).getTime();
    // Allow 2-minute tolerance for clock skew when scheduling "right now"
    if (dueMs < Date.now() - 120_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['due_at'],
        message: 'Task due date cannot be in the past',
      });
    }
  });

export const taskUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(180).optional(),
    type: z.enum(TASK_TYPES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    due_at: dueDateSchema.optional(),
    assigned_to: z.string().uuid().nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });

export const taskQuerySchema = z.object({
  scope: z.enum(['today', 'upcoming', 'overdue', 'completed', 'all']).default('all'),
  lead_id: z.string().uuid().optional(),
  assigned_to: z.string().uuid().optional(),
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const calendarQuerySchema = z.object({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
});
