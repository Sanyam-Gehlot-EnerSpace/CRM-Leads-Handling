/**
 * FILE: server/src/repositories/userRepository.js
 * PURPOSE (plain English): Contains all database queries that look up team members (for logging in and assigning leads).
 * TECHNICAL NOTES: Uses parameterized SQL queries only. Never returns password_hash in list queries.
 */

import { query } from '../db/pool.js';

/**
 * Finds a user record by email address, including password_hash for login verification.
 * What: Queries `users` table matching normalized lowercase email.
 * Why: Used during login to verify password credentials.
 * Returns: User row or null.
 */
export async function findUserByEmail(email) {
  const result = await query(
    `SELECT id, name, email, password_hash, role, avatar_url, is_active, onboarding_completed, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );
  return result.rows[0] || null;
}

/**
 * Finds a user's public profile by UUID.
 * What: Fetches safe user columns (excluding password_hash) by ID.
 * Why: Used by JWT auth middleware and `/api/auth/me`.
 * Returns: User profile row or null.
 */
export async function findUserById(id) {
  const result = await query(
    `SELECT id, name, email, role, avatar_url, is_active, onboarding_completed, created_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] || null;
}

/**
 * Lists all active team members ordered by name.
 * What: Queries public user fields for assignment dropdowns and team directory.
 * Why: Frontend lead assignment and filter controls need the team roster.
 * Returns: Array of user objects.
 */
export async function listUsers() {
  const result = await query(
    `SELECT id, name, email, role, avatar_url, is_active, onboarding_completed, created_at
     FROM users
     ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END, name ASC`
  );
  return result.rows;
}

/**
 * Lists active users eligible for automatic round-robin lead assignment.
 * What: Selects active agents (falling back to active managers/admins if no agents exist) in stable order.
 * Why: Used by the Phase 4 processing engine for fair round-robin lead distribution.
 * Returns: Array of user rows `{ id, name, email, role }`.
 */
export async function listAssignableAgents(client = null) {
  const exec = client ? client.query.bind(client) : query;
  const agentsResult = await exec(
    `SELECT id, name, email, role
     FROM users
     WHERE is_active = true AND role = 'agent'
     ORDER BY created_at ASC, id ASC`
  );
  if (agentsResult.rows.length > 0) {
    return agentsResult.rows;
  }

  const fallbackResult = await exec(
    `SELECT id, name, email, role
     FROM users
     WHERE is_active = true
     ORDER BY created_at ASC, id ASC`
  );
  return fallbackResult.rows;
}

/**
 * Updates a user's role or active flag in PostgreSQL.
 * What: Applies partial updates to `role` and/or `is_active` for one user UUID.
 * Why: Enables Admin user management in Settings.
 * Returns: Updated safe user row or null.
 */
export async function updateUserById(id, patch) {
  const sets = [];
  const params = [];
  let idx = 1;

  if (patch.role !== undefined) {
    sets.push(`role = $${idx++}`);
    params.push(patch.role);
  }
  if (patch.is_active !== undefined) {
    sets.push(`is_active = $${idx++}`);
    params.push(patch.is_active);
  }
  if (patch.onboarding_completed !== undefined) {
    sets.push(`onboarding_completed = $${idx++}`);
    params.push(patch.onboarding_completed);
  }

  if (sets.length === 0) {
    return findUserById(id);
  }

  params.push(id);
  const res = await query(
    `UPDATE users
     SET ${sets.join(', ')}
     WHERE id = $${idx}
     RETURNING id, name, email, role, avatar_url, is_active, onboarding_completed, created_at`,
    params
  );
  return res.rows[0] || null;
}
