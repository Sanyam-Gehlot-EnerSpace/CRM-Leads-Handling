/**
 * FILE: server/src/controllers/userController.js
 * PURPOSE (plain English): Handles requests to list team members and update user roles or active status (Admin only).
 * TECHNICAL NOTES: Thin HTTP controller delegating to `authService`.
 */

import { getTeamMembers, updateTeamMember } from '../services/authService.js';

/**
 * Handles GET /api/users.
 * What: Fetches all workspace team members.
 * Why: Populates assignee dropdowns, filters, and Settings team table.
 * Returns: HTTP 200 `{ users }`.
 */
export async function listUsersController(_req, res) {
  const users = await getTeamMembers();
  res.json({ users });
}

/**
 * Handles PATCH /api/users/:id.
 * What: Updates a team member's role or active status.
 * Why: Lets Admins manage team permissions directly from Settings.
 * Returns: HTTP 200 `{ user }`.
 */
export async function updateUserController(req, res) {
  const user = await updateTeamMember(req.params.id, req.body, req.user.id);
  res.json({ user });
}
