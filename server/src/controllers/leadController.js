/**
 * FILE: server/src/controllers/leadController.js
 * PURPOSE (plain English): Receives HTTP requests for searching, viewing, editing, deleting, bulk-updating, commenting on, and exporting leads.
 * TECHNICAL NOTES: Passes `req.user` to `leadService` for RBAC permission and row-level ownership enforcement.
 */

import {
  addNoteToLead,
  bulkUpdateLeads,
  generateLeadsCsvExport,
  getLeadDetail,
  getLeadsPage,
  removeLeadById,
  updateLeadById,
} from '../services/leadService.js';

/**
 * Handles GET /api/leads.
 * What: Passes validated query filters and caller `req.user` to `leadService.getLeadsPage`.
 * Why: Serves the Leads workspace table and Kanban view scoped to the user's role.
 * Returns: HTTP 200 `{ leads, pagination }`.
 */
export async function listLeadsController(req, res) {
  const result = await getLeadsPage(req.query, req.user);
  res.json(result);
}

/**
 * Handles GET /api/leads/export.csv.
 * What: Streams a downloadable CSV matching active filter query params and role scope.
 * Why: Gives sales/ops users spreadsheet exports without leaking unauthorized rows.
 * Returns: HTTP 200 `text/csv` attachment.
 */
export async function exportLeadsCsvController(req, res) {
  const csv = await generateLeadsCsvExport(req.query, req.user);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="leads-export.csv"');
  res.send(csv);
}

/**
 * Handles GET /api/leads/:id.
 * What: Returns lead details, notes, and activity timeline if authorized.
 * Why: Powers the Lead Detail Drawer.
 * Returns: HTTP 200 `{ lead, notes, activities }`.
 */
export async function getLeadDetailController(req, res) {
  const detail = await getLeadDetail(req.params.id, req.user);
  res.json(detail);
}

/**
 * Handles PATCH /api/leads/:id.
 * What: Updates status, assignee, or contact fields for one lead.
 * Why: Supports stage moves (Kanban/table) and contact corrections.
 * Returns: HTTP 200 `{ lead }`.
 */
export async function updateLeadController(req, res) {
  const lead = await updateLeadById(req.params.id, req.body, req.user);
  res.json({ lead });
}

/**
 * Handles DELETE /api/leads/:id.
 * What: Permanently deletes a lead record (Admin/Manager only).
 * Why: Removes spam or erroneous entries cleanly.
 * Returns: HTTP 200 `{ deletedId }`.
 */
export async function deleteLeadController(req, res) {
  const result = await removeLeadById(req.params.id);
  res.json(result);
}

/**
 * Handles POST /api/leads/bulk.
 * What: Applies status/assignee updates to multiple leads at once.
 * Why: Enables multi-row bulk actions in the Leads table.
 * Returns: HTTP 200 `{ updatedCount, leads }`.
 */
export async function bulkUpdateLeadsController(req, res) {
  const result = await bulkUpdateLeads(req.body, req.user.id);
  res.json(result);
}

/**
 * Handles POST /api/leads/:id/notes.
 * What: Appends a comment/note to a lead.
 * Why: Enables team collaboration inside the Lead Drawer.
 * Returns: HTTP 201 `{ note }`.
 */
export async function addLeadNoteController(req, res) {
  const note = await addNoteToLead(req.params.id, req.body.body, req.user);
  res.status(201).json({ note });
}
