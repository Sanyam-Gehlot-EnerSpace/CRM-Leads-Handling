# Developer Handoff Guide — LeadPulse (Paused After Phase 6)

> **Handoff Status:** Phases 0–6 are complete and verified. Your starting point is **Phase 7 (Hero Dashboard)** followed by **Phase 8 (Workspace Pages)** and **Phase 9 (Final Docs & Docker Prod)**.

---

## 1. What Has Been Built (Phases 0–6)

- **Phase 0 — Foundation & Environment:** Created the monorepo layout (`server/`, `client/`, `docs/`, `scripts/`, `examples/`), configured `docker-compose.yml` for PostgreSQL 15, installed all backend and frontend dependencies, added cross-platform Node scripts (`scripts/run-workspaces.js`, `scripts/smoke-test.js`), `.editorconfig`, `.gitattributes`, `.nvmrc`, and `/api/health`.
- **Phase 1 — Database Design:** Authored `server/migrations/001_init_schema.sql` creating `users`, `workspace_settings`, `sources`, `leads`, `lead_activities`, `lead_notes`, and `import_jobs`, plus `pg_trgm` trigram search indexes and clean `-- Down Migration` rollback. Added `server/seeds/seed.js` loading 4 users, 5 sources, and 300 realistic 12-month leads.
- **Phase 2 — Backend Core & Auth:** Built the Express middleware pipeline (`helmet`, CORS allowlist, `pino-http`, rate limiters, Zod `validate()`, unified `{ error: { code, message, details } }` error handler), JWT authentication (`POST /api/auth/login`, `GET /api/auth/me`), RBAC `requireRole()`, and `/api/users`.
- **Phase 3 — Capture Layer (Ingestion):** Built `x-api-key` source authentication (`apiKey.js`), pure channel adapters (`generic`, `meta`, `google`, `chatbot`/WhatsApp, `qr`, `csv`), `POST /api/capture/:sourceKey`, `/api/capture/meta`, `/api/capture/google`, Sources CRUD + key rotation + embed snippets, CSV preview/import (`multer` + `csv-parse`), JSON import, and `examples/embed-form.html`.
- **Phase 4 — Processing Engine:** Built contact normalization (name casing, lowercase email, E.164 phone parsing via `libphonenumber-js`), strict validation, UTM attribution, transactional deduplication within `dedup_window_days` (conservative merge + `merged_count` + `lead_activities` audit entry), and round-robin / per-source-override assignment.
- **Phase 5 — Realtime & Lead Management APIs:** Built the SSE hub (`GET /api/stream?token=...` with heartbeats and auto-cleanup), console notification subscriber, full `/api/leads` endpoints (search, multi-filter, sort, pagination, detail + notes/activities, patch, bulk update, formula-safe CSV export), `/api/settings`, and all 6 `/api/dashboard/*` analytics endpoints.
- **Phase 6 — Frontend Design System & Shell:** Configured the Tailwind pastel-indigo theme tokens, built the reusable UI kit (`Card`, `Button`, `StatusBadge`, `Badge`, `Segmented`, `Avatar`, `Skeleton`, `Toast`, `Drawer`, `Input`/`Select`/`Textarea`, `EmptyState`), `FloatingSidebar` + `TopBar` + `AppShell`, `AuthProvider`, `apiFetch`, `useLeadStream` SSE hook, `LoginPage`, and verified placeholder routes ready for Phase 7.

---

## 2. Architecture & Data Flow

```mermaid
flowchart TD
    A[External Channels: Web Forms, Meta, Google, WhatsApp, QR] -->|x-api-key| B[Capture Controller & Adapters]
    C[CSV / JSON Import] -->|JWT| D[Import Service]
    B --> E[Lead Processing Engine]
    D --> E
    E -->|Single SQL Transaction| F[(PostgreSQL 15)]
    E -->|lead.created / lead.merged| G[SSE Hub /api/stream]
    F --> H[Leads & Dashboard REST APIs]
    G -->|Live EventSource| I[React AppShell + TanStack Query]
    H --> I
```

---

## 3. Running Everything on Windows (Fresh Clone)

Run these commands in **Windows PowerShell** inside the cloned repository:

```powershell
git clone https://github.com/Sanyam-Gehlot-EnerSpace/CRM-Leads-Handling.git
cd CRM-Leads-Handling
git checkout main

copy server\.env.example server\.env
copy client\.env.example client\.env

docker compose up -d
# Expected: Container lead_platform_postgres Started / Healthy

npm install
npm run install:all
# Expected: Installs dependencies in root, server, and client with exit code 0

npm run db:migrate
# Expected: Migrating files: 001_init_schema -> Migrations complete!

npm run db:seed
# Expected: Seeded 4 users, 5 sources, and 300 leads successfully.

npm run dev
# Expected:
# [API] Lead Platform API listening on http://localhost:4000
# [WEB] VITE ready -> http://localhost:5173/
```

Verify tests and smoke test (with `npm run dev` running in a separate terminal for `smoke`):
```powershell
npm run lint
npm test
npm run smoke
```

---

## 4. Key Folders & Files

| Path | Purpose |
| --- | --- |
| `server/src/app.js` | Express middleware, routes, SSE endpoint, error handler |
| `server/src/adapters/` | Pure payload mappers (`generic`, `meta`, `google`, `chatbot`, `qr`, `csv`) |
| `server/src/services/leadProcessingService.js` | Transactional normalize + dedup + assign + `leadEventBus` |
| `server/src/services/dashboardService.js` | KPI, timeline, source donut, recent leads, insight, analytics logic |
| `server/src/realtime/sseHub.js` | SSE subscriber map, heartbeats, and live event broadcasts |
| `server/migrations/001_init_schema.sql` | Full PostgreSQL schema, enums, triggers, indexes |
| `server/seeds/seed.js` | 4 users, 5 sources, 300 leads across 12 months |
| `client/tailwind.config.js` & `client/src/styles/tokens.js` | Brand palette (`indigoPrimary`, `accentGreen`, etc.), radii, shadows |
| `client/src/components/ui/` | Reusable UI kit components (`Card`, `Segmented`, `Drawer`, `Toast`, etc.) |
| `client/src/components/layout/` | `AppShell`, `FloatingSidebar`, `TopBar` |
| `client/src/api/client.js` & `authContext.jsx` | JWT fetch wrapper, CSV blob download, auth state |
| `client/src/hooks/useLeadStream.js` | EventSource hook invalidating React Query on live SSE lead events |
| `scripts/run-workspaces.js` | Cross-platform task runner (no bash `&&` in package.json) |
| `scripts/smoke-test.js` | End-to-end API + dedup + SSE + import smoke verification |

---

## 5. Ready-to-Consume Backend Endpoints for Phase 7

All require `Authorization: Bearer <token>` (handled automatically by `apiFetch()` in `client/src/api/client.js`).

1. **`GET /api/dashboard/kpis`**
   ```json
   {
     "totalLeads": { "value": 300, "trend": 14.2, "label": "this month", "series": [{ "label": "11/02", "value": 12 }] },
     "newToday": { "value": 12, "trend": 20.0, "label": "vs daily avg", "series": [{ "label": "Mon", "value": 3 }] },
     "conversionRate": { "value": 24.3, "trend": 2.1, "label": "this month", "series": [{ "label": "11/02", "value": 25 }] },
     "winRate": { "value": 68.4, "trend": 4.0, "label": "win quality", "convertedCount": 73, "qualifiedCount": 42 }
   }
   ```
2. **`GET /api/dashboard/timeline?range=week|month|year`**
   ```json
   { "range": "year", "series": [{ "label": "Dec", "captured": 34, "converted": 11 }] }
   ```
3. **`GET /api/dashboard/sources`**
   ```json
   { "total": 300, "sources": [{ "id": "uuid", "key": "website-form", "name": "Website Form", "type": "form", "count": 102, "percentage": 34.0, "color": "#3B3F9E" }] }
   ```
4. **`GET /api/dashboard/recent`**
   ```json
   { "leads": [{ "id": "uuid", "full_name": "Olivia Anderson", "message": "...", "status": "new", "submitted_at": "...", "source_name": "Website Form", "assignee_name": "Liam Carter", "assignee_avatar": "..." }] }
   ```
5. **`GET /api/dashboard/insight`**
   ```json
   { "message": "Your Meta Ads leads are climbing up by 12.5% this month!", "sourceName": "Meta Ads", "growthPct": 12.5 }
   ```
6. **`GET /api/stream?token=...`** — already wired in `AppShell.jsx` via `useLeadStream`, automatically invalidating `['dashboard']` and `['leads']` query keys!

---

## 6. Conventions

- **File Headers:** Every code file starts with:
  ```js
  /**
   * FILE: <path>
   * PURPOSE (plain English): ...
   * TECHNICAL NOTES: ...
   */
  ```
- **Function Comments:** Document *What*, *Why*, and *Returns* on every function/component.
- **Backend Layering:** `routes -> controllers -> services -> repositories -> db` (no SQL inside controllers/services).
- **Commits:** Conventional commits (`feat(client): ...`, `fix(server): ...`, `docs: ...`).

---

## 7. Phase 7 Starter Checklist (Exact First 5 Tasks)

1. **Create `client/src/components/dashboard/KpiCard.jsx`**: Build the 4 KPI cards (count-up number animation, green ▲ / red ▼ trend indicator, mini Recharts bar sparkline, smooth area sparkline for New Today, and SVG semi-circle gauge for Lead Quality / Win Rate) powered by `GET /api/dashboard/kpis`.
2. **Create `client/src/components/dashboard/LeadsBarChart.jsx`**: Build the main rounded-pill bar chart (12 grey track bars + green converted fill, dashed gridlines, custom tooltip, `Segmented` Week / Month / Year toggle) powered by `GET /api/dashboard/timeline?range=...`.
3. **Create `client/src/components/dashboard/SourceDonut.jsx` & `InsightBanner.jsx`**: Build the rounded-segment Recharts donut with center icon, colored percentage legend, and bottom insight banner powered by `GET /api/dashboard/sources` and `GET /api/dashboard/insight`.
4. **Create `client/src/components/dashboard/RecentLeadsCarousel.jsx`**: Build the horizontally scrollable/arrow-navigated recent leads card carousel (Avatar, full name, inquiry snippet, formatted date-time, assignee, highlight ring when matching `latestHighlightId` from `useOutletContext()`, and `"View all ↗"` link to `/leads`) powered by `GET /api/dashboard/recent`.
5. **Replace `client/src/pages/DashboardPage.jsx`**: Assemble the responsive grid (`4 -> 2 -> 1` columns), skeleton loaders, error/empty states, and verify live SSE updates by posting a webhook lead via `curl` while viewing `http://localhost:5173/`.

---

## 8. Known Issues, Deferred Items & Decisions

- **Decisions:** See [`docs/DECISIONS.md`](docs/DECISIONS.md) (UUID PKs, singleton `workspace_settings`, SHA-256 API key prefixes, conservative merge policy).
- **Known Issues:** See the `Known Issues` section in [`PLAN.md`](PLAN.md) (notably: run live Chrome DevTools visual check on `http://localhost:5173` and verify `docker compose up -d` on Windows Docker Desktop).
- **Deferred Ideas:** Email/SMS/WhatsApp outbound providers, SLA timers, lead scoring, multi-tenant workspaces (listed in `PLAN.md`).
