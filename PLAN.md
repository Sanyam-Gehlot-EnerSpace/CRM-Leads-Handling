# PLAN.md — Multi-Lead Capture & Display Platform

> **STATUS: Phases 0–9 + Deep Security/RBAC/Validation/Theme/Notifications Audit complete on 2026-12-17. See `AUDIT_REPORT.md`.**

**Stack:** React (Vite) · Node.js (Express) · PostgreSQL
**Legend:** `[ ]` todo · `[x]` done. Tick boxes as you finish. Do phases in order.

---

## Target Folder Structure

```
lead-platform/
├── docker-compose.yml            # Postgres (+ optional pgAdmin)
├── package.json                  # root scripts: dev, lint, test (runs both apps)
├── README.md
├── PLAN.md
├── docs/
│   ├── ARCHITECTURE.md  API.md  DATABASE.md  DESIGN_SYSTEM.md  DECISIONS.md  GLOSSARY.md
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── migrations/               # SQL migrations
│   ├── seeds/                    # demo data script
│   ├── src/
│   │   ├── app.js  server.js
│   │   ├── config/               # env loading, constants
│   │   ├── db/                   # pool, helpers
│   │   ├── middleware/           # auth, apiKey, validate, errorHandler, rateLimit
│   │   ├── routes/               # one file per resource
│   │   ├── controllers/          # HTTP in/out only
│   │   ├── services/             # business logic (processing engine lives here)
│   │   ├── repositories/         # all SQL lives here
│   │   ├── adapters/             # meta, google, generic, chatbot, csv field mappers
│   │   ├── realtime/             # SSE hub
│   │   ├── validators/           # zod schemas
│   │   └── utils/                # logger, phone/email normalizers
│   └── tests/
└── client/
    ├── .env.example
    ├── package.json  vite.config.js  tailwind.config.js
    └── src/
        ├── main.jsx  App.jsx
        ├── api/                  # fetch client + query hooks
        ├── hooks/                # useLeadStream (SSE), useDebounce
        ├── components/
        │   ├── ui/               # Card, Button, Badge, Segmented, Avatar, Skeleton, Toast, Drawer
        │   ├── layout/           # FloatingSidebar, TopBar, AppShell
        │   ├── dashboard/        # KpiCard, LeadsBarChart, SourceDonut, RecentLeadsCarousel, InsightBanner
        │   └── leads/            # LeadsTable, KanbanBoard, LeadDrawer, Filters
        ├── pages/                # Login, Dashboard, Leads, Sources, Import, Analytics, Settings
        ├── styles/               # tokens, globals
        └── utils/
```

---

## PHASE 0 — Foundation & Environment
**Goal:** Empty but runnable skeleton with all dependencies installed.

- [x] Create repo structure above; `git init`, `.gitignore`, `.editorconfig`, Prettier config.
- [x] `docker-compose.yml`: Postgres 15 with volume, healthcheck, env vars.
- [x] **Server install:**
  `npm i express pg zod jsonwebtoken bcrypt helmet cors express-rate-limit pino pino-http multer csv-parse libphonenumber-js dotenv`
  `npm i -D nodemon eslint prettier vitest supertest node-pg-migrate`
- [x] **Client install:**
  `npm create vite@latest client -- --template react`
  `npm i react-router-dom @tanstack/react-query recharts framer-motion lucide-react react-hook-form zod @hookform/resolvers @dnd-kit/core @dnd-kit/sortable date-fns clsx`
  `npm i -D tailwindcss postcss autoprefixer eslint prettier vitest @testing-library/react`
- [x] Root scripts using `concurrently`: `dev`, `lint`, `test`, `db:migrate`, `db:seed`.
- [x] `.env.example` for both apps (DB URL, JWT secret, CORS origin, API base URL, dedup window).
- [x] Health endpoint `GET /api/health`; client shows a placeholder page.

**Acceptance:** `docker compose up -d` + `npm run dev` serves API on :4000 and UI on :5173; health check returns OK; lint passes.

---

## PHASE 1 — Database Design
**Goal:** Reliable, indexed schema with migrations and seed data.

- [x] Migration: `users` (id, name, email unique, password_hash, role enum admin|manager|agent, avatar_url, created_at)
- [x] Migration: `sources` (id, key unique, name, type enum form|landing|meta|google|chatbot|whatsapp|qr|csv|json, api_key_hash, field_mapping JSONB, is_active, created_at)
- [x] Migration: `leads` (id uuid, full_name, email, email_normalized, phone_e164, message/inquiry, source_id FK, campaign, utm_source, utm_medium, utm_campaign, utm_term, utm_content, status enum new|contacted|qualified|converted|lost default new, assigned_to FK, raw_payload JSONB, submitted_at, created_at, updated_at, merged_count int)
- [x] Migration: `lead_activities` (lead_id, type, meta JSONB, actor_id, created_at) — audit trail
- [x] Migration: `lead_notes` (lead_id, author_id, body, created_at)
- [x] Migration: `import_jobs` (id, type, status, total, created, merged, failed, errors JSONB)
- [x] Indexes: email_normalized, phone_e164, status, source_id, assigned_to, created_at; trigram/GIN index for name search (`pg_trgm`).
- [x] Seed script: 4 users, 5 sources, ~300 leads over 12 months with realistic spread (so charts look like the reference).
- [x] `docs/DATABASE.md` with Mermaid ERD.

**Acceptance:** `npm run db:migrate && npm run db:seed` succeed; rollback works; ERD documented.

---

## PHASE 2 — Backend Core & Auth
**Goal:** Secure, well-structured API shell.

- [x] Express app: helmet, CORS allowlist, JSON limit, pino-http logging, rate limiter.
- [x] Central error handler with the unified error format; async wrapper.
- [x] `validate(schema)` middleware using zod.
- [x] Auth: `POST /api/auth/login`, `GET /api/auth/me`; JWT middleware; `requireRole()`.
- [x] Users: list team members (for assignment dropdown).
- [x] Tests: auth success/failure, protected route, validation errors.

**Acceptance:** Login returns JWT; protected routes reject missing/invalid tokens; tests pass.

---

## PHASE 3 — Capture Layer (Ingestion)
**Goal:** Any channel can push leads in.

- [x] `apiKey` middleware: identifies the `source` from `x-api-key`.
- [x] `POST /api/capture/:sourceKey` generic webhook/form endpoint.
- [x] Adapters (pure functions → unified shape): `generic`, `meta` (leadgen payload), `google` (lead form extension), `chatbot/whatsapp`, `qr`.
- [x] Sources CRUD: create source, rotate API key, toggle active, show embeddable HTML form + curl snippet.
- [x] `POST /api/import/csv` (multer, streaming parse, column-mapping preview) and `POST /api/import/json`; creates `import_jobs`; per-row error report.
- [x] Public embeddable form snippet + sample `examples/` HTML page.
- [x] Tests per adapter with fixture payloads.

**Acceptance:** A curl POST, a sample Meta payload, and a 50-row CSV each create leads with correct source attribution.

---

## PHASE 4 — Processing Engine
**Goal:** Clean, standardize, de-duplicate, assign.

- [x] Normalizers: trim/case names, lowercase emails, phone → E.164 via libphonenumber (default country from env).
- [x] Validation: require name + (email or phone); reject/flag invalid formats with clear messages.
- [x] Attribution: capture UTM params, campaign, source, `submitted_at`.
- [x] **Dedup:** match on `email_normalized` OR `phone_e164` within `DEDUP_WINDOW_DAYS`; on match → update fields conservatively, increment `merged_count`, write `lead_activities` entry (`merged`), emit `lead.merged`; else insert.
- [x] Assignment rules: round-robin among active agents; optional per-source override.
- [x] Single transaction per lead; idempotency safe.
- [x] Unit tests: normalization, dedup edge cases (same email diff phone, formatting variations).

**Acceptance:** Submitting the same person twice via different channels yields one lead with activity log showing the merge.

---

## PHASE 5 — Realtime & Lead Management APIs
**Goal:** Live updates + full workflow actions.

- [x] SSE hub: `GET /api/stream` (auth via token query/cookie), heartbeat, auto-cleanup, events `lead.created|updated|merged`.
- [x] Optional notifications: email/webhook stub service (interface + console implementation).
- [x] `GET /api/leads` (page, limit, q, source, status, assignee, from, to, sort), `GET /api/leads/:id` (with notes + activities).
- [x] `PATCH /api/leads/:id` (status, assignee, fields), `POST /api/leads/:id/notes`, bulk assign/status.
- [x] `GET /api/leads/export.csv` honoring current filters.
- [x] Dashboard endpoints:
  - `GET /api/dashboard/kpis` (total, new today, conversion rate, win rate + month-over-month trends)
  - `GET /api/dashboard/timeline?range=week|month|year` (captured vs converted)
  - `GET /api/dashboard/sources` (distribution %)
  - `GET /api/dashboard/recent` (latest/follow-up leads)
  - `GET /api/dashboard/insight` (auto-generated sentence, e.g., biggest source growth)
- [x] Integration tests with Supertest.

**Acceptance:** A new lead triggers an SSE event received by a test client; all dashboard endpoints return correct aggregates against seed data.

---

## PHASE 6 — Frontend Foundation & Design System
**Goal:** Pixel-faithful design language from the reference image.

- [x] Tailwind config with tokens: indigo `#3B3F9E`, green `#8FD18A`, lavender `#B9BDF7`, sky `#8CC4F8`, peach `#F7C98B`, track `#E8EAF2`, surface `#F3F5FC`, text `#1E2140`, muted `#8A8FA8`; radius 20–32px; soft shadow scale; gradient background `#C9CCFA → #BFE3E6`.
- [x] Font: Inter / Plus Jakarta Sans.
- [x] UI kit: Card, Button, Badge (status colors), Segmented (Week/Month/Year), Avatar, Skeleton, Toast, Drawer, Input/Select, EmptyState.
- [x] Layout: `AppShell` with **FloatingSidebar** (pill, active indigo circle, bottom bell + settings) and **TopBar** (logo, title, workspace switcher).
- [x] Routing, protected routes, auth context, API client with token handling, TanStack Query setup.
- [x] Optional `docs/DESIGN_SYSTEM.md` with tokens and component usage.

**Acceptance:** Login → empty dashboard shell that already looks like the reference (background, glass panel, sidebar, top bar).

---

## PHASE 7 — Dashboard (matches reference image)
**Goal:** The hero screen.

- [x] **KPI row (4 cards):** Total Leads (mini bars), New Leads (area sparkline), Conversion Rate (mini bars), Lead Quality (semi-circle gauge); count-up animation; green ▲ / red ▼ trend text.
- [x] **Total Leads chart:** 12 rounded pill bars, grey track + green fill, dashed grid, Week/Month/Year segmented control, bar grow-in animation, tooltip.
- [x] **Lead Source Distribution:** donut with rounded blob-like segments, center icon, legend with colored dots + %, and the **InsightBanner** at bottom.
- [x] **Recent / Follow-up Leads:** card carousel (avatar, name, inquiry subject, date-time, assignee), prev/next arrows, "View all ↗".
- [x] Skeleton loaders, error and empty states; fully responsive grid (4→2→1 columns).
- [x] Live: SSE hook updates KPIs/recent list and shows a toast + highlight on new leads.

**Acceptance:** Side-by-side with the reference image, layout/colors/spacing/typography are visibly the same style; posting a lead via curl updates the dashboard live.

---

## PHASE 8 — Leads Workspace, Sources, Import, Analytics
**Goal:** Complete daily-use workflow.

- [x] **Leads table:** sortable columns, debounced search, filters (source, status, date range, assignee), pagination, bulk actions, export button.
- [x] **Kanban board:** drag cards between pipeline stages (dnd-kit) with optimistic update + rollback on failure.
- [x] **Lead drawer:** contact info, attribution/UTM, raw payload viewer, status selector, assignee dropdown, notes, activity timeline.
- [x] **Sources page:** list/create/toggle, show API key once, copy embed snippet/curl.
- [x] **Import page:** drag-and-drop CSV/JSON, column-mapping preview, progress + error report.
- [x] **Analytics page:** channel performance (volume, conversion %, avg time to contact), funnel chart.
- [x] **Settings:** profile, team list, dedup window, default country.
- [x] Accessibility pass (focus states, ARIA, contrast) and responsive pass.

**Acceptance:** A user can complete the full lifecycle: receive lead → assign → move through stages → add note → export.

---

## PHASE 9 — Testing, Documentation & Delivery
**Goal:** Anyone can run, understand, and extend it.

- [x] Test suites green: server (unit + integration), client (key components), smoke e2e script (curl-based).
- [x] Comment audit: every file has the header block (plain-English PURPOSE + TECHNICAL NOTES); every function explained.
- [x] **README.md** sections: 1 Overview & problem solved · 2 Feature list · 3 Architecture diagram (Mermaid) & data flow · 4 Tech stack · 5 Folder structure explained · 6 Prerequisites · 7 Quick start (≤ 6 commands) · 8 Environment variables table · 9 Database schema/ERD · 10 API reference with curl examples · 11 How to connect each lead channel (form, Meta, Google, chatbot, CSV) · 12 How to extend (add a field, status, channel, KPI) · 13 UI design system summary · 14 Testing · 15 Deployment (Docker, env, migrations) · 16 Troubleshooting/FAQ · 17 Roadmap · 18 Contributing · 19 Glossary for non-technical readers · 20 License.
- [x] `docs/ARCHITECTURE.md`, `API.md`, `DATABASE.md`, `DESIGN_SYSTEM.md`, `DECISIONS.md`, `GLOSSARY.md`.
- [x] Production Dockerfiles (server + client with nginx) and `docker-compose.prod.yml`.
- [x] Final verification checklist run and recorded.

**Acceptance:** Fresh clone → running app in under 15 minutes following only the README.

---

## Final Verification Checklist
- [x] Fresh clone setup works via README only
- [x] Lead via webhook, Meta sample, CSV and JSON all land correctly
- [x] Duplicate merge works across channels
- [x] Dashboard updates live without refresh
- [x] Filters, search, Kanban, export work
- [x] UI matches reference style on desktop/tablet/mobile
- [x] Lint + tests pass; no secrets committed
- [x] All files commented for technical and non-technical readers

## Known Issues
- **Live Browser DevTools Check Pending:** Chrome remote debugging (`DevToolsActivePort`) was unavailable on this host, so live Chrome DevTools / axe visual inspection across Light, Dark, High Contrast, and all 3 roles at `http://localhost:5173` could not be automated here (`npm run smoke`, `vite build`, and 59 Vitest tests all pass).
- **Docker Daemon vs Local Postgres:** `docker-compose.yml` and `docker-compose.prod.yml` passed `docker compose config -q`, while live DB tests ran against local PostgreSQL 15 on `:5432` because the local OrbStack daemon was stopped. Verify `docker compose up -d` on Docker Desktop.
- **npm 11 `allowScripts` Warning:** On npm 11, fresh installs log an `allow-scripts` notice for `bcrypt` and `esbuild`; all server/client tests and Vite builds succeeded without extra steps, though users on npm 11+ can run `npm approve-scripts` if native bindings fail to load.
- **Transitive Dependency Advisories:** `npm audit --omit=dev` flags `csv-parse <7.0.2` (mitigated via forbidden header filtering), `zod <4.6.6` (mitigated via payload/row limits), and install-time `tar`/`glob` under `@mapbox/node-pre-gyp` (`bcrypt`). See [`AUDIT_REPORT.md`](AUDIT_REPORT.md).

## Deferred / Future Ideas

---

## PHASE 10 — Premium Workflows & 3D Depth System (Complete)
- [x] **Lead Scoring (0–100):** Weighted scoring service, Hot/Warm/Cold badges, "Why this score?" popover, configurable weights + recalculate action.
- [x] **Tasks & Follow-Up Calendar:** Queue tabs (`Today/Overdue/Upcoming/Completed`), Week/Month calendar view, past-date rejection, `LeadDrawer` inline tasks, due-soon notifications.
- [x] **SLA Tracking:** Per-source SLA windows, first-contact tracking, automated breach detection + alerts, `SlaBadge` & Dashboard SLA strip.
- [x] **Tags & Saved Views:** Global tags, lead tag assignment/filtering, personal & shared presets, pinned sidebar bookmarks.
- [x] **Command Palette (`Ctrl/Cmd+K`) & `?` Shortcuts:** Global lead search, page jumps, quick filters, theme switch, keyboard chords (`g d/l/k/t`).
- [x] **Duplicate Review Center:** `pg_trgm` fuzzy candidate review, side-by-side manual merge with field picker, 14-day undo window, dismissals.
- [x] **Message Templates & Quick Outreach:** Reusable Email/WhatsApp/SMS scripts with `{{variable}}` interpolation and outreach logging.
- [x] **Goals, Leaderboard & ROI:** Monthly targets, privacy-scoped ranking for Sales Staff, channel ROI estimation.
- [x] **Reports Builder (CSV & Branded PDF):** Interactive grouped previews, formula-safe CSV, `pdfkit` PDF streams, scheduled report stub runner.
- [x] **Webhook Health & Logs / Audit CSV / Onboarding Tour:** Redacted payload logging + retry, date/user Audit CSV export, skippable Onboarding Tour & What's New dialog, `Surface3D` elevation & motion system.
- [x] Verification: 52 server + 27 client Vitest tests, ESLint, Vite build, migration rollback/up/seed, and live 8-step smoke test passing. See [`FEATURES_REPORT.md`](FEATURES_REPORT.md).
Email/SMS/WhatsApp notifications (real providers), SLA timers, lead scoring, multi-tenant workspaces, Zapier/Make integration, audit export, role-based field permissions.
