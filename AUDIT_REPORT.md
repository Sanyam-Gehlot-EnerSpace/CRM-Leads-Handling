# Deep Audit, Bug Fix & Polish Report (`AUDIT_REPORT.md`)

**Date:** 2026-12-17  
**Scope:** End-to-end security, RBAC, validation, theming/accessibility, persistent notifications, full-stack integration, and file-level code audit across `server/`, `client/`, `scripts/`, `docs/`, and PostgreSQL migrations.

---

## 1. Executive Summary

- **Task 1 (RBAC & IDOR Protection):** Replaced coarse role checks with a single source of truth (`server/src/config/permissions.js` + `client/src/config/permissions.js` hydrated via `/api/auth/me` & `/api/auth/login`), enforced `requirePermission()` across all endpoints, added row-level ownership scoping for Sales Staff (`agent`) in Leads, Dashboard, Analytics, CSV Export, and SSE streams, added `DELETE /api/leads/:id`, `PATCH /api/users/:id`, and `GET /api/audit-logs`, plus UI guards and `ForbiddenPage` (403).
- **Task 2 (Strict Input & Calendar Validation):** Added strict UTC calendar validation (`server/src/validators/dateValidator.js` + `client/src/validators/schemas.js`) rejecting impossible dates (e.g., `2026-02-30`), pre-2000 dates, inverted `from > to` ranges, >366-day ranges, future `submitted_at`, and past `follow_up_at`. Enforced `.strict()` mass-assignment protection, character whitelists, search sanitization, pagination bounds (`limit <= 100`), CSV MIME filtering, and 5,000-row import caps.
- **Task 3 (Themes & Accessibility):** Implemented **Light**, **Dark**, and **WCAG AAA High Contrast** themes via CSS RGB variables + `<html data-theme="...">` with zero-flash `<head>` boot initialization, OS `prefers-color-scheme` fallback, TopBar + Settings switchers, a Larger Text toggle (`data-large-font`), semantic icons in `StatusBadge`, and theme-calibrated Recharts/SVG palettes.
- **Task 4 (Notifications System):** Diagnosed and resolved the missing notifications subsystem by adding migration `002_notifications_and_followup.sql` (`notifications` table + `leads.follow_up_at`), full repository/service/routes (`/api/notifications/*`), domain event persistence + live `notification.created` SSE pushes, `NotificationsPage`, and a TopBar Bell popover.
- **Tasks 5–6 (Integration, Security & File Audit):** Mitigated `csv-parse` prototype-key vectors on CSV headers, expanded `scripts/smoke-test.js`, verified 0 lint errors/warnings, 0 missing file header comments, clean migration up/down/up, and 59 passing automated tests.

---

## 2. Issues Found & Fixed

| ID | Area | Severity | File(s) | Root Cause | Fix | Verified |
|---|---|---|---|---|---|---|
| AUD-01 | RBAC / Auth | **Critical** | `server/src/routes/leadRoutes.js`, `leadService.js` | Sales Staff (`agent`) could list, view, edit, reassign, bulk-update, and export other reps' leads (IDOR). | Added `permissions.js`, `requirePermission()`, forced `assignee = actor.id` for Sales Staff, ownership checks on `:id`, and 403 on reassignment/bulk/delete. | **Yes** (`rbac.test.js` 4/4, `smoke-test.js`) |
| AUD-02 | RBAC / Dashboard & SSE | **High** | `dashboardRepository.js`, `dashboardService.js`, `sseHub.js` | Sales Staff received workspace-wide KPIs/analytics and all leads over `/api/stream`. | Added `assignedTo` row-level SQL filtering across all 6 dashboard queries and filtered SSE `lead.*` broadcasts by `assigned_to`. | **Yes** (`rbac.test.js`) |
| AUD-03 | RBAC / Admin & Manager | **High** | `sourceRoutes.js`, `settingsRoutes.js`, `userRoutes.js`, `auditRoutes.js` | Managers could patch workspace settings and rotate API keys; no Admin audit-log viewer or user role manager existed; Sales Staff could access `/api/sources` & `/api/import`. | Restricted `settings:manage`, `users:manage`, `sources:rotate_key`, and `audit:read` to Admin; blocked Sales from `/sources` and `/import`; added `AuditLogsPage` & `ForbiddenPage`. | **Yes** (`rbac.test.js`, `App.jsx`) |
| AUD-04 | Notifications | **High** | `FloatingSidebar.jsx`, `notificationService.js` | Bell icon routed to `/leads?status=new` with volatile local counter; no `notifications` table, API, or `NotificationsPage` existed. | Added migration `002` (`notifications` + `follow_up_at`), `/api/notifications/*` endpoints with ownership checks, SSE `notification.created`, `NotificationsPage`, and TopBar Bell dropdown. | **Yes** (`notifications.test.js`, `notifications.test.jsx`, `smoke-test.js`) |
| AUD-05 | Input / Date Validation | **High** | `leadValidator.js`, `normalizer.js`, `Filters.jsx` | Impossible dates like `2026-02-30` silently rolled over in JS `Date`; inverted `from > to`, unbounded export ranges, future `submitted_at`, and extra mass-assignment keys were accepted. | Added `dateValidator.js` + client `schemas.js`, `.strict()` Zod schemas, inline date range error blocking bad filter/export calls, and `follow_up_at` future checks. | **Yes** (`validation.test.js` 6/6, `smoke-test.js`) |
| AUD-06 | Import Security | **Medium** | `importRoutes.js`, `importService.js` | `/api/import/json` lacked body schema validation; Multer accepted any MIME; `csv-parse` headers didn't guard `__proto__`/`constructor`. | Added `importJsonBodySchema`, `.csv` MIME filter, `MAX_IMPORT_ROWS = 5000`, and forbidden-header renaming in `parseCsvBuffer`. | **Yes** (`adapters.test.js`, `validation.test.js`) |
| AUD-07 | UI / Themes & A11y | **Medium** | `index.html`, `index.css`, `tailwind.config.js`, `themeContext.jsx`, `Badge.jsx`, charts | Single light theme only; `StatusBadge` relied on dot + text without semantic icons; Recharts colors were static light hexes. | Added Light / Dark / High Contrast themes with `<head>` no-flash script, large-font switch, semantic Lucide icons in `StatusBadge`, and `getChartColors(theme)`. | **Yes** (`ui.test.jsx` 6/6, `vite build`) |
| AUD-08 | Code Hygiene | **Low** | `themeContext.jsx`, `LeadsPage.jsx`, `AnalyticsPage.jsx` | Non-component export triggered Fast Refresh ESLint warning; Sales Staff `LeadsPage` queried `/sources` (403); unused constant in `AnalyticsPage`. | Moved `THEME_OPTIONS` local, conditioned `/sources` vs `/dashboard/sources` by permission, removed unused `FUNNEL_COLORS`. | **Yes** (`npm run lint` 0 errors / 0 warnings) |

---

## 3. RBAC Matrix Implemented

| Capability | Admin | Manager | Sales Staff (`agent`) | Backend Enforcement |
|---|---|---|---|---|
| Manage users/roles & workspace settings (`PATCH /api/users/:id`, `/api/settings`) | ✅ | ❌ (403) | ❌ (403) | `USERS_MANAGE`, `SETTINGS_MANAGE` |
| View Audit Logs (`GET /api/audit-logs`, `/audit`) | ✅ | ❌ (403) | ❌ (403) | `AUDIT_READ` |
| Create/toggle Sources (`POST`/`PATCH /api/sources`) | ✅ | ✅ | ❌ (403) | `SOURCES_WRITE` |
| Rotate Source API key (`POST /api/sources/:id/rotate-key`) | ✅ | ❌ (403) | ❌ (403) | `SOURCES_ROTATE_KEY` |
| Bulk Import CSV/JSON (`/api/import/*`) | ✅ | ✅ | ❌ (403) | `IMPORT_RUN` |
| View Leads & Export CSV (`/api/leads`, `/export.csv`) | ✅ All | ✅ All | ✅ Own (`assigned_to = user.id`) | `LEADS_READ_ALL` vs `LEADS_READ_OWN` |
| Assign/Reassign, Bulk Update, Delete Lead | ✅ | ✅ | ❌ (403) | `LEADS_ASSIGN`, `LEADS_BULK`, `LEADS_DELETE` |
| Update Stage & Add Notes (`PATCH /api/leads/:id`, `/notes`) | ✅ All | ✅ All | ✅ Own leads only (403 IDOR block) | `LEADS_UPDATE` + `assertLeadAccess` |
| Dashboard KPIs & Analytics (`/api/dashboard/*`) | ✅ All | ✅ All | ✅ Own stats only (`scope: 'own'`) | `ANALYTICS_READ_ALL` vs `ANALYTICS_READ_OWN` |
| Notifications (`/api/notifications/*`) | ✅ Own | ✅ Own | ✅ Own | `WHERE user_id = req.user.id` |

---

## 4. Validation Rules Summary

- **Calendar & Dates:** Strict `YYYY-MM-DD` / ISO-8601 parsing with UTC round-trip check (rejects `2026-02-30`, `2025-02-29`, `2026-04-31`); valid year bounds `2000–2100`; `from <= to`; max filter/export span `366` days; `submitted_at` cannot be in the future (+5m skew); `follow_up_at` cannot be in the past.
- **Fields & Payloads:** `full_name` (`1–160`, `SAFE_NAME_REGEX`); `email` (Zod RFC + lowercased `email_normalized`); `phone` (`libphonenumber-js` E.164); `message` (`<= 4000`); `note` (`1–3000`); UTM/campaign (`<= 160`, no `<script>` chars); `q` stripped of ASCII control chars (`<= 120`); `page >= 1`, `limit <= 100`, allowlisted `sort`; `.strict()` Zod objects everywhere; `1mb` JSON limit; `5MB` / `5,000`-row CSV/JSON import limits; prototype-key CSV header guard; parameterized SQL only.

---

## 5. Notifications Root Cause & Fix

- **Root Cause:** The sidebar bell button routed to `/leads?status=new` and tracked a transient `useState(0)` counter in `AppShell.jsx`. No `notifications` table, backend endpoints, or inbox UI existed.
- **Fix:** Added `notifications` table + `leads.follow_up_at` (`002_notifications_and_followup.sql`), `notificationRepository.js`, event-driven persistence + SSE `notification.created` emission in `notificationService.js` (covering `lead_assigned`, `lead_reassigned`, `status_changed`, `lead_merged`, `import_completed`, `import_failed`, `follow_up_due`), `/api/notifications/*` routes with strict `user_id` ownership, `NotificationsPage.jsx`, and the `TopBar` Bell dropdown popover.

---

## 6. Themes, Accessibility & Dependency Audit

- **Themes:** `light` (pastel frosted), `dark` (slate/indigo), `high-contrast` (black `#000000`, white `#FFFFFF` ≥7:1 AAA contrast, `#FFE600` accents/focus rings, `2px` borders, zero blur/translucency, plus optional `Larger Text` toggle).
- **Accessibility:** Semantic icons paired with text in `StatusBadge`, `prefers-reduced-motion` guards in Framer Motion, `KpiCard`, `LeadsBarChart`, `SourceDonut`, and `AnalyticsPage`, ARIA labels, keyboard Escape closing on `Drawer`.
- **`npm audit --omit=dev`:**
  - `server`: `csv-parse <7.0.2` (moderate — mitigated by forbidding `__proto__`/`constructor`/`prototype` CSV column keys), `zod <4.6.6` (high — mitigated by `1mb` JSON body cap and `MAX_IMPORT_ROWS`/`MAX_PAGE_LIMIT`), `tar`/`glob`/`rimraf` under `@mapbox/node-pre-gyp` (install-time only for `bcrypt`).
  - `client`: `zod <4.6.6` (high — browser-side form validation only).

---

## 7. Remaining Risks / Unverified Items

1. **Live Chrome Browser / Axe Visual Check:** Automated Vitest/jsdom UI tests (`22/22`) and `vite build` passed, and live servers ran cleanly (`npm run smoke` passed against `:4000`), **however** live Chrome DevTools / axe visual inspection at `http://localhost:5173` could not execute on this host because Chrome remote debugging (`DevToolsActivePort`) was unavailable (`ENOENT`). Manual inspection across Light, Dark, High Contrast, and all 3 roles in Chrome is recommended.
2. **Docker Runtime:** `docker-compose.yml` and `docker-compose.prod.yml` passed `docker compose config -q`; live PostgreSQL tests executed against local PostgreSQL 15 on `:5432`.
