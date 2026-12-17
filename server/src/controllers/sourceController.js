/**
 * FILE: server/src/controllers/sourceController.js
 * PURPOSE (plain English): Handles HTTP requests for viewing, creating, updating, and rotating API keys on lead sources.
 * TECHNICAL NOTES: Thin controller delegating to sourceService.
 */

import {
  createNewSource,
  getAllSources,
  getSourceSnippet,
  modifySource,
  rotateKeyForSource,
} from '../services/sourceService.js';

/**
 * Handles GET /api/sources.
 * What: Lists all sources with lead counts.
 * Why: Used by Sources page, Import page, and Leads filter dropdown.
 * Returns: HTTP 200 `{ sources }`.
 */
export async function listSourcesController(_req, res) {
  const sources = await getAllSources();
  res.json({ sources });
}

/**
 * Handles POST /api/sources.
 * What: Creates a new lead channel and returns the one-time API key.
 * Why: Allows admins/managers to register new forms or webhook integrations.
 * Returns: HTTP 201 `{ source, apiKey }`.
 */
export async function createSourceController(req, res) {
  const result = await createNewSource(req.body);
  res.status(201).json(result);
}

/**
 * Handles PATCH /api/sources/:id.
 * What: Updates source metadata or toggles `is_active`.
 * Why: Lets admins pause/resume a channel or change default routing.
 * Returns: HTTP 200 `{ source }`.
 */
export async function updateSourceController(req, res) {
  const source = await modifySource(req.params.id, req.body);
  res.json({ source });
}

/**
 * Handles POST /api/sources/:id/rotate-key.
 * What: Generates a new API key and invalidates the old one.
 * Why: Enables key rotation without deleting historical attribution.
 * Returns: HTTP 200 `{ source, apiKey }`.
 */
export async function rotateSourceKeyController(req, res) {
  const result = await rotateKeyForSource(req.params.id);
  res.json(result);
}

/**
 * Handles GET /api/sources/:id/snippet.
 * What: Returns copyable HTML form and curl snippet for the source.
 * Why: Speeds up integrating external websites and landing pages.
 * Returns: HTTP 200 `{ source, endpointUrl, curlSnippet, htmlSnippet }`.
 */
export async function getSourceSnippetController(req, res) {
  const protocol = req.protocol || 'http';
  const host = req.get('host') || 'localhost:4000';
  const result = await getSourceSnippet(req.params.id, `${protocol}://${host}/api`);
  res.json(result);
}
