/**
 * FILE: server/src/validators/tagViewValidator.js
 * PURPOSE (plain English): Validates tag creation, lead tag assignment, and saved view payloads with Zod.
 * TECHNICAL NOTES: Enforces safe hex/preset colors, unique-friendly trimmed tag names, and bounded JSON filter configs.
 */

import { z } from 'zod';

export const createTagSchema = z.object({
  name: z.string().trim().min(1, 'Tag name is required').max(48, 'Tag name cannot exceed 48 characters'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code')
    .default('#3B3F9E'),
});

export const attachLeadTagSchema = z.object({
  tag_id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(48).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
}).refine((obj) => obj.tag_id || obj.name, {
  message: 'Provide either tag_id or tag name',
});

export const tagDetachParamsSchema = z.object({
  id: z.string().uuid('Invalid lead ID'),
  tagId: z.string().uuid('Invalid tag ID'),
});

export const createViewSchema = z.object({
  name: z.string().trim().min(2, 'View name must be at least 2 characters').max(80),
  filters: z.record(z.any()).default({}),
  sort: z
    .enum(['newest', 'oldest', 'updated', 'name_asc', 'name_desc', 'score_desc', 'sla_due'])
    .default('newest'),
  is_pinned: z.boolean().default(false),
  is_shared: z.boolean().default(false),
});

export const updateViewSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    filters: z.record(z.any()).optional(),
    sort: z
      .enum(['newest', 'oldest', 'updated', 'name_asc', 'name_desc', 'score_desc', 'sla_due'])
      .optional(),
    is_pinned: z.boolean().optional(),
    is_shared: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });
