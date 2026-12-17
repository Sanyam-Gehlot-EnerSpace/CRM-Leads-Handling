/**
 * FILE: server/src/middleware/auth.js
 * PURPOSE (plain English): Checks that a logged-in team member sent a valid digital pass (JWT token) and verifies whether their role allows the requested action.
 * TECHNICAL NOTES: Supports `Authorization: Bearer <token>` header (and `?token=` fallback for EventSource SSE streams).
 */

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { FEATURES } from '../config/features.js';
import { getPermissionsForRole, hasPermission } from '../config/permissions.js';
import { AppError } from '../utils/errors.js';
import { findUserById } from '../repositories/userRepository.js';

/**
 * Verifies the JWT access token and attaches the current user to `req.user`.
 * What: Extracts Bearer token (or query token for SSE), verifies signature, and loads active user record.
 * Why: Protects private dashboard and management routes from unauthenticated access.
 * Returns: Calls `next()` on success or `next(AppError 401)` on failure.
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (typeof req.query?.token === 'string' && req.query.token.trim()) {
      // Browser EventSource API cannot send custom Authorization headers, so SSE uses ?token=
      token = req.query.token.trim();
    }

    if (!token) {
      throw new AppError('Authentication token is required', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw new AppError('Invalid or expired authentication token', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    const user = await findUserById(payload.sub);
    if (!user || !user.is_active) {
      throw new AppError('Account not found or inactive', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    req.user = {
      ...user,
      permissions: getPermissionsForRole(user.role),
      features: FEATURES,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Restricts route access to users with one of the specified roles.
 * What: Checks `req.user.role` against the allowed role list.
 * Why: Prevents agents from performing admin-only operations like managing sources or workspace settings.
 * Returns: Express middleware `(req, res, next)`.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError('Authentication required', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        })
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action', {
          statusCode: 403,
          code: 'FORBIDDEN',
          details: { requiredRoles: allowedRoles, currentRole: req.user.role },
        })
      );
    }

    return next();
  };
}

/**
 * Restricts route access to users whose role includes the required permission(s).
 * What: Checks `req.user.role` against `server/src/config/permissions.js`.
 * Why: Enforces fine-grained capability rules consistently on every API endpoint.
 * Returns: Express middleware `(req, res, next)`.
 */
export function requirePermission(permissionOrList) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError('Authentication required', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        })
      );
    }

    if (!hasPermission(req.user.role, permissionOrList)) {
      return next(
        new AppError('You do not have permission to perform this action', {
          statusCode: 403,
          code: 'FORBIDDEN',
          details: { requiredPermission: permissionOrList, currentRole: req.user.role },
        })
      );
    }

    return next();
  };
}
