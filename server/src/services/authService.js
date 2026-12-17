/**
 * FILE: server/src/services/authService.js
 * PURPOSE (plain English): Handles team login checks, issuing secure session tokens, and loading team member lists.
 * TECHNICAL NOTES: Compares passwords via bcrypt and signs HS256 JWTs with user ID (`sub`), role, and email.
 */

import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { FEATURES } from '../config/features.js';
import { getPermissionsForRole } from '../config/permissions.js';
import { AppError } from '../utils/errors.js';
import {
  findUserByEmail,
  findUserById,
  listUsers,
  updateUserById,
} from '../repositories/userRepository.js';

/**
 * Authenticates a user by email and password and generates a signed JWT.
 * What: Looks up user, checks active flag, verifies bcrypt password hash, and signs JWT.
 * Why: Separates authentication rules from HTTP request/response handling.
 * Returns: Object `{ token, user }` with safe user fields.
 */
export async function loginUser({ email, password }) {
  const userRow = await findUserByEmail(email);
  if (!userRow || !userRow.is_active) {
    throw new AppError('Invalid email or password', {
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  }

  const passwordValid = await bcrypt.compare(password, userRow.password_hash);
  if (!passwordValid) {
    throw new AppError('Invalid email or password', {
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  }

  const token = jwt.sign(
    {
      sub: userRow.id,
      role: userRow.role,
      email: userRow.email,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  // Strip password_hash before returning user object
  const { password_hash: _ignored, ...safeUser } = userRow;
  return {
    token,
    user: {
      ...safeUser,
      permissions: getPermissionsForRole(safeUser.role),
      features: FEATURES,
    },
  };
}

/**
 * Fetches the list of team members for assignment and team views.
 * What: Delegates to userRepository.listUsers().
 * Why: Keeps controller thin and consistent with the layered architecture.
 * Returns: Array of safe user records.
 */
export async function getTeamMembers() {
  return listUsers();
}

/**
 * Updates a team member's role or active status (admin-only).
 * What: Prevents an admin from demoting or deactivating their own active session account.
 * Why: Avoids accidentally locking out the sole administrator.
 * Returns: Updated safe user record.
 */
export async function updateTeamMember(targetUserId, patch, actorId) {
  if (targetUserId === actorId && (patch.role !== undefined || patch.is_active === false)) {
    throw new AppError('You cannot change your own role or deactivate your own account', {
      statusCode: 400,
      code: 'SELF_MODIFICATION_BLOCKED',
    });
  }

  const existing = await findUserById(targetUserId);
  if (!existing) {
    throw new AppError('User not found', { statusCode: 404, code: 'USER_NOT_FOUND' });
  }

  return updateUserById(targetUserId, patch);
}
