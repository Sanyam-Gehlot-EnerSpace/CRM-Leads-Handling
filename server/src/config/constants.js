/**
 * FILE: server/src/config/constants.js
 * PURPOSE (plain English): Holds all shared lists and limits (like lead pipeline stages and team roles) in one place so nothing is hardcoded across files.
 * TECHNICAL NOTES: Frozen constants aligned with PostgreSQL enum types defined in 001_init_schema.sql.
 */

export const USER_ROLES = Object.freeze(['admin', 'manager', 'agent']);

export const SOURCE_TYPES = Object.freeze([
  'form',
  'landing',
  'meta',
  'google',
  'chatbot',
  'whatsapp',
  'qr',
  'csv',
  'json',
]);

export const LEAD_STATUSES = Object.freeze([
  'new',
  'contacted',
  'qualified',
  'converted',
  'lost',
]);

export const ACTIVITY_TYPES = Object.freeze([
  'created',
  'merged',
  'status_changed',
  'assigned',
  'note_added',
  'updated',
  'imported',
]);

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;
export const MAX_CSV_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB max import file size
export const SSE_HEARTBEAT_MS = 25_000; // Keep SSE connections alive behind proxies
