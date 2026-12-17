/**
 * FILE: server/src/controllers/authController.js
 * PURPOSE (plain English): Receives login and profile HTTP requests from the browser and passes back clean JSON responses.
 * TECHNICAL NOTES: Thin controller layer — delegates business rules to authService.
 */

import { FEATURES } from '../config/features.js';
import { getPermissionsForRole } from '../config/permissions.js';
import { updateUserById } from '../repositories/userRepository.js';
import { loginUser } from '../services/authService.js';

/**
 * Handles POST /api/auth/login.
 * What: Passes validated email & password to authService.loginUser.
 * Why: Issues a JWT access token and user profile on successful login.
 * Returns: HTTP 200 `{ token, user }`.
 */
export async function login(req, res) {
  const result = await loginUser(req.body);
  res.json(result);
}

/**
 * Handles GET /api/auth/me.
 * What: Returns the authenticated user attached by JWT middleware.
 * Why: Allows the frontend to verify session validity on reload and display profile info.
 * Returns: HTTP 200 `{ user }`.
 */
export async function me(req, res) {
  res.json({ user: req.user });
}

/**
 * Handles POST /api/auth/onboarding.
 * What: Persists `onboarding_completed` flag on the signed-in user record.
 * Why: Keeps the interactive tour dismissed across devices and logins once finished or skipped.
 * Returns: HTTP 200 `{ user }`.
 */
export async function updateOnboarding(req, res) {
  const completed = req.body?.completed !== false;
  const updated = await updateUserById(req.user.id, { onboarding_completed: completed });
  res.json({
    user: {
      ...updated,
      permissions: getPermissionsForRole(updated.role),
      features: FEATURES,
    },
  });
}
