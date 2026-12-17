/**
 * FILE: server/src/validators/authValidator.js
 * PURPOSE (plain English): Defines the required format for login requests (valid email and non-empty password).
 * TECHNICAL NOTES: Zod schemas consumed by the validate() middleware in authRoutes.js.
 */

import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
