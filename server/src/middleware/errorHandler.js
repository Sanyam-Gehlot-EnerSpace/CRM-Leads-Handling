/**
 * FILE: server/src/middleware/errorHandler.js
 * PURPOSE (plain English): Catches any error or unknown URL on the backend and turns it into one consistent JSON error message for the frontend or API caller.
 * TECHNICAL NOTES: Enforces the unified error contract `{ error: { code, message, details } }`. Handles ZodError, MulterError, Postgres unique/FK errors, and AppError.
 */

import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

/**
 * Handles requests to undefined API routes.
 * What: Forwards a 404 AppError into the central error pipeline.
 * Why: Ensures missing endpoints return JSON instead of Express's default HTML 404 page.
 * Returns: Calls `next(AppError)`.
 */
export function notFoundHandler(req, _res, next) {
  next(
    new AppError(`Route not found: ${req.method} ${req.originalUrl}`, {
      statusCode: 404,
      code: 'NOT_FOUND',
    })
  );
}

/**
 * Central Express error formatting middleware.
 * What: Maps known error classes (AppError, ZodError, PostgreSQL constraint codes) to HTTP status codes and unified JSON.
 * Why: Gives clients predictable error codes (`VALIDATION_ERROR`, `UNAUTHORIZED`, etc.) without leaking stack traces in production.
 * Returns: Sends HTTP JSON response `{ error: { code, message, details } }`.
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  if (err instanceof ZodError) {
    const details = err.errors.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request input',
        details,
      },
    });
  }

  // PostgreSQL unique violation (23505) or invalid UUID text (22P02)
  if (err?.code === '23505') {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with this unique value already exists',
        details: err.detail || null,
      },
    });
  }

  if (err?.code === '22P02') {
    return res.status(400).json({
      error: {
        code: 'INVALID_IDENTIFIER',
        message: 'Invalid ID format supplied',
        details: null,
      },
    });
  }

  // Multer file upload size/format errors
  if (err?.name === 'MulterError') {
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: err.message,
        details: { field: err.field || null },
      },
    });
  }

  logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled server error');

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
      details: null,
    },
  });
}
