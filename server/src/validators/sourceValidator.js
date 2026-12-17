/**
 * FILE: server/src/validators/sourceValidator.js
 * PURPOSE (plain English): Defines the rules for creating or updating lead capture channels (like name, channel type, and optional default owner).
 * TECHNICAL NOTES: Uses Zod schemas aligned with the `source_type` PostgreSQL enum.
 */

import { z } from 'zod';
import { SOURCE_TYPES } from '../config/constants.js';

export const createSourceSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'Key must contain only lowercase letters, numbers, and hyphens')
      .optional(),
    name: z.string().trim().min(2, 'Source name must be at least 2 characters').max(120),
    type: z.enum(SOURCE_TYPES),
    field_mapping: z.record(z.any()).optional().default({}),
    default_assignee_id: z.string().uuid().nullable().optional(),
    sla_minutes: z.coerce.number().int().min(1).max(10080).optional().default(15),
    is_active: z.boolean().optional().default(true),
  })
  .strict();

export const updateSourceSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    field_mapping: z.record(z.any()).optional(),
    default_assignee_id: z.string().uuid().nullable().optional(),
    sla_minutes: z.coerce.number().int().min(1).max(10080).optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const sourceIdParamSchema = z.object({
  id: z.string().uuid('Invalid source ID'),
});
