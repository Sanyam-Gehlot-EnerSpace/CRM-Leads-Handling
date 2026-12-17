/**
 * FILE: server/src/controllers/userController.js
 * PURPOSE (plain English): Handles requests to list team members so leads can be assigned to the right person.
 * TECHNICAL NOTES: Thin HTTP controller calling authService.getTeamMembers().
 */

import { getTeamMembers } from '../services/authService.js';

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
