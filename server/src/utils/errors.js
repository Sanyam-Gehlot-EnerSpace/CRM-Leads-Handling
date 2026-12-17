/**
 * FILE: server/src/utils/errors.js
 * PURPOSE (plain English): Defines standard error types and a safety wrapper so unexpected crashes in route handlers are caught and returned neatly instead of hanging a request.
 * TECHNICAL NOTES: AppError carries HTTP statusCode, machine-readable code, human message, and optional details array/object.
 */

/**
 * Application error carrying HTTP status and structured error metadata.
 * What: Extends native Error with `statusCode`, `code`, and `details`.
 * Why: Allows services and middleware to throw predictable errors formatted uniformly by errorHandler.
 * Returns: AppError instance.
 */
export class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details = null } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Wraps an async Express route handler and forwards rejected promises to `next(err)`.
 * What: Eliminates repetitive try/catch blocks inside every controller function.
 * Why: Express 4 does not automatically catch rejected async handlers.
 * Returns: Express-compatible `(req, res, next)` middleware function.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
