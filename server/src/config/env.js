/**
 * FILE: server/src/config/env.js
 * PURPOSE (plain English): Reads and validates configuration settings (like database address and secret keys) from the .env file so the rest of the app can use them safely.
 * TECHNICAL NOTES: Loads dotenv once and exports a frozen config object with defaults for development and test environments.
 */

import dotenv from 'dotenv';

dotenv.config();

/**
 * Parses a positive integer environment variable with a safe fallback.
 * What: Converts a string env var into a finite positive number.
 * Why: Prevents NaN bugs if someone leaves an env var blank or mistyped.
 * Returns: A valid integer, or the provided fallback.
 */
function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = Object.freeze({
  port: parsePositiveInt(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL || 'postgres://leaduser:leadpass@localhost:5432/lead_platform',
  jwtSecret: process.env.JWT_SECRET || 'dev-super-secret-change-me-in-production-32chars',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  dedupWindowDays: parsePositiveInt(process.env.DEDUP_WINDOW_DAYS, 30),
  defaultCountry: (process.env.DEFAULT_COUNTRY || 'US').toUpperCase(),
  logLevel: process.env.LOG_LEVEL || 'info',
});
