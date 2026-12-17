/**
 * FILE: server/src/validators/importValidator.js
 * PURPOSE (plain English): Checks bulk CSV/JSON import limits, file types, and JSON array payload shape before importing rows.
 * TECHNICAL NOTES: Enforces `MAX_IMPORT_ROWS` (5000) and validates optional `sourceId` UUID and `columnMapping` strings.
 */

import { z } from 'zod';

export const MAX_IMPORT_ROWS = 5000;

export const importJsonBodySchema = z.union([
  z.array(z.record(z.any())).min(1, 'Provide at least one lead').max(MAX_IMPORT_ROWS),
  z
    .object({
      leads: z
        .array(z.record(z.any()))
        .min(1, 'Provide at least one lead')
        .max(MAX_IMPORT_ROWS, `Maximum ${MAX_IMPORT_ROWS} rows per import`),
      sourceId: z.string().uuid('Invalid sourceId').nullable().optional(),
      columnMapping: z.record(z.string().max(120)).nullable().optional(),
    })
    .strict(),
]);
