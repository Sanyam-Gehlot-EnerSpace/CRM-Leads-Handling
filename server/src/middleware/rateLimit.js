/**
 * FILE: server/src/middleware/rateLimit.js
 * PURPOSE (plain English): Protects the API from spam or brute-force login attempts by capping how many requests one IP address can send per minute.
 * TECHNICAL NOTES: Uses express-rate-limit with unified JSON error payloads. Disabled during automated tests so test suites never hit 429 limits.
 */

import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const skipInTest = () => env.nodeEnv === 'test';

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute window
  max: env.nodeEnv === 'development' ? 1500 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests; please wait a moment and try again.',
      details: null,
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute window
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many login attempts; please try again later.',
      details: null,
    },
  },
});
