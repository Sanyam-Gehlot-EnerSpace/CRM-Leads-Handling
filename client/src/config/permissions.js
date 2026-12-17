/**
 * FILE: client/src/config/permissions.js
 * PURPOSE (plain English): Mirrors the backend permission keys and provides a simple helper (`can`) to check whether the logged-in user is allowed to see a page, action, or feature.
 * TECHNICAL NOTES: Matches `server/src/config/permissions.js`. Reads `user.permissions` from `/api/auth/me` with a role-map fallback for partial user objects.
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
 * Checks if a user holds a given permission (or any permission in an array).
 * What: Reads `user.permissions` returned from the server auth endpoints (falling back to `ROLE_PERMISSIONS[user.role]`).
 * Why: Keeps UI visibility aligned with backend RBAC across both runtime sessions and unit tests.
 * Returns: Boolean.
 */
export function can(user, permissionOrList) {
  const granted = Array.isArray(user?.permissions)
    ? user.permissions
    : ROLE_PERMISSIONS[user?.role] || [];

  if (Array.isArray(permissionOrList)) {
    return permissionOrList.some((p) => granted.includes(p));
  }
  return granted.includes(permissionOrList);
}
