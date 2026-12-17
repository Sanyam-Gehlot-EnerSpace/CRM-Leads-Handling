/**
 * FILE: server/src/validators/authValidator.js
 * PURPOSE (plain English): Defines the required format for login requests (valid email and non-empty password).
 * TECHNICAL NOTES: Zod schemas consumed by the validate() middleware in authRoutes.js.
 */

import { z } from 'zod';
import { USER_ROLES } from '../config/constants.js';

export const loginSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address').max(255).toLowerCase(),
    password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  })
  .strict();

export const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export const updateUserSchema = z
  .object({
    role: z.enum(USER_ROLES).optional(),
    is_active: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Specify role or is_active to update',
  });
