/**
 * FILE: server/src/config/permissions.js
 * PURPOSE (plain English): Defines the single master permission table controlling what Admin, Manager, and Sales Staff (`agent`) users can see and do across all core and premium features.
 * TECHNICAL NOTES: Single source of truth used by `requirePermission` middleware, repository row-level scoping, SSE filtering, and `/api/auth/me` responses.
 */

export const PERMISSIONS = Object.freeze({
  USERS_MANAGE: 'users:manage',
  USERS_READ: 'users:read',
  SETTINGS_READ: 'settings:read',
  SETTINGS_MANAGE: 'settings:manage',
  SOURCES_READ: 'sources:read',
  SOURCES_WRITE: 'sources:write',
  SOURCES_ROTATE_KEY: 'sources:rotate_key',
  IMPORT_RUN: 'import:run',
  LEADS_READ_ALL: 'leads:read_all',
  LEADS_READ_OWN: 'leads:read_own',
  LEADS_ASSIGN: 'leads:assign',
  LEADS_BULK: 'leads:bulk',
  LEADS_DELETE: 'leads:delete',
  LEADS_UPDATE: 'leads:update',
  LEADS_ADD_NOTE: 'leads:add_note',
  LEADS_EXPORT: 'leads:export',
  ANALYTICS_READ_ALL: 'analytics:read_all',
  ANALYTICS_READ_OWN: 'analytics:read_own',
  AUDIT_READ: 'audit:read',
  AUDIT_EXPORT: 'audit:export',
  TASKS_READ_ALL: 'tasks:read_all',
  TASKS_MANAGE_OWN: 'tasks:manage_own',
  TASKS_ASSIGN: 'tasks:assign',
  TAGS_MANAGE: 'tags:manage',
  VIEWS_SHARE: 'views:share',
  DUPLICATES_REVIEW: 'duplicates:review',
  TEMPLATES_READ: 'templates:read',
  TEMPLATES_MANAGE: 'templates:manage',
  GOALS_MANAGE: 'goals:manage',
  REPORTS_RUN: 'reports:run',
  WEBHOOKS_READ: 'webhooks:read',
  WEBHOOKS_RETRY: 'webhooks:retry',
});

const ROLE_PERMISSIONS = Object.freeze({
  admin: Object.values(PERMISSIONS),
  manager: [
    PERMISSIONS.USERS_READ,
    PERMISSIONS.SETTINGS_READ,
    PERMISSIONS.SOURCES_READ,
    PERMISSIONS.SOURCES_WRITE,
    PERMISSIONS.IMPORT_RUN,
    PERMISSIONS.LEADS_READ_ALL,
    PERMISSIONS.LEADS_ASSIGN,
    PERMISSIONS.LEADS_BULK,
    PERMISSIONS.LEADS_DELETE,
    PERMISSIONS.LEADS_UPDATE,
    PERMISSIONS.LEADS_ADD_NOTE,
    PERMISSIONS.LEADS_EXPORT,
    PERMISSIONS.ANALYTICS_READ_ALL,
    PERMISSIONS.TASKS_READ_ALL,
    PERMISSIONS.TASKS_MANAGE_OWN,
    PERMISSIONS.TASKS_ASSIGN,
    PERMISSIONS.TAGS_MANAGE,
    PERMISSIONS.VIEWS_SHARE,
    PERMISSIONS.DUPLICATES_REVIEW,
    PERMISSIONS.TEMPLATES_READ,
    PERMISSIONS.TEMPLATES_MANAGE,
    PERMISSIONS.GOALS_MANAGE,
    PERMISSIONS.REPORTS_RUN,
    PERMISSIONS.WEBHOOKS_READ,
    PERMISSIONS.WEBHOOKS_RETRY,
  ],
  agent: [
    PERMISSIONS.USERS_READ,
    PERMISSIONS.SETTINGS_READ,
    PERMISSIONS.LEADS_READ_OWN,
    PERMISSIONS.LEADS_UPDATE,
    PERMISSIONS.LEADS_ADD_NOTE,
    PERMISSIONS.LEADS_EXPORT,
    PERMISSIONS.ANALYTICS_READ_OWN,
    PERMISSIONS.TASKS_MANAGE_OWN,
    PERMISSIONS.TEMPLATES_READ,
    PERMISSIONS.REPORTS_RUN,
  ],
});

/**
 * Returns the complete array of permission strings granted to a role.
 * What: Looks up `ROLE_PERMISSIONS[role]` safely.
 * Why: Embedded in `/api/auth/login` and `/api/auth/me` so frontend and backend share one permissions list.
 * Returns: Array of permission strings.
 */
export function getPermissionsForRole(role) {
  return ROLE_PERMISSIONS[role] ? [...ROLE_PERMISSIONS[role]] : [];
}

/**
 * Checks whether a role holds a specific permission (or at least one in a list).
 * What: Evaluates role membership against `ROLE_PERMISSIONS`.
 * Why: Centralizes authorization checks across middleware, services, and SSE streams.
 * Returns: Boolean.
 */
export function hasPermission(role, permissionOrList) {
  const granted = ROLE_PERMISSIONS[role];
  if (!granted) return false;
  if (Array.isArray(permissionOrList)) {
    return permissionOrList.some((p) => granted.includes(p));
  }
  return granted.includes(permissionOrList);
}
