/**
 * FILE: server/src/services/authService.js
 * PURPOSE (plain English): Handles team login checks, issuing secure session tokens, and loading team member lists.
 * TECHNICAL NOTES: Compares passwords via bcrypt and signs HS256 JWTs with user ID (`sub`), role, and email.
 */

import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { findUserByEmail, listUsers } from '../repositories/userRepository.js';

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
  return { token, user: safeUser };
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
