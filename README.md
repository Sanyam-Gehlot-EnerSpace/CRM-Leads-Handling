# LeadPulse — Multi-Lead Capture & Display Platform

> **Project Status:** **Phases 0–9 Complete & Verified (2026-12-17)** — Production-ready full-stack CRM & real-time lead ingestion platform.

---

## 1. Overview & Problem Solved

Growing teams capture leads from scattered channels — website contact forms, Meta Lead Ads, Google Lead Forms, WhatsApp/chatbots, QR codes, and event spreadsheets. Without a single intake layer, leads get duplicated across spreadsheets, phone numbers arrive in inconsistent formats, attribution/UTMs are lost, and reps miss hot inquiries because dashboards require manual refreshes.

**LeadPulse** solves this with one unified platform:
- Accepts leads from any channel via authenticated webhooks (`x-api-key`) or bulk CSV/JSON upload.
- Normalizes names, emails, and E.164 phone numbers, deduplicates repeat submissions within a configurable lookback window, and auto-assigns owners via round-robin or per-source overrides inside a single PostgreSQL transaction.
- Broadcasts live updates via Server-Sent Events (SSE) to a frosted pastel-indigo React dashboard, searchable Table, drag-and-drop Kanban board, and channel analytics suite.

---

## 2. Feature List

- **Multi-Channel Capture Layer:** Pure payload adapters for Website/Embed Forms, Meta Lead Ads, Google Lead Form Extensions, WhatsApp/Chatbots, QR codes, and CSV/JSON bulk uploads.
- **Transactional Processing Engine:** Name casing, email lowercasing, E.164 phone parsing (`libphonenumber-js`), conservative duplicate merging with `merged_count` and audit logs, and atomic round-robin assignment.
- **Real-Time SSE Stream (`/api/stream`):** Instant `lead.created`, `lead.merged`, and `lead.updated` notifications with 250ms burst coalescing, live toasts, and highlight rings.
- **Hero Dashboard:** 4 animated count-up KPI cards (bar/area sparklines + SVG semi-circle gauge), rounded-pill captured-vs-converted timeline bar chart (`Week | Month | Year`), source distribution donut with auto-generated growth insight banner, and horizontally scrollable Recent Leads carousel.
- **Leads Workspace:** Debounced search, multi-filter toolbar (source, status, assignee, date range, sort), sortable paginated table with multi-row bulk updates, formula-safe CSV export, 5-stage drag-and-drop Kanban board (`@dnd-kit/core`) with optimistic updates + rollback, and slide-over Lead Drawer (contact links, UTMs, collapsible raw JSON payload, team notes, activity timeline).
- **Channel, Import, Analytics & Settings Screens:** Sources CRUD + one-time API key reveal + copyable `curl`/HTML embed snippets, drag-and-drop CSV column-mapping preview + JSON batch importer with per-row error reports, pipeline funnel & channel ROI analytics, and live workspace settings (`dedup_window_days`, `default_country`).

---

## 3. Architecture Diagram & Data Flow

```mermaid
flowchart LR
    Web[Website / QR / Embed Form] -->|POST + x-api-key| Capture[Capture Routes & Adapters]
    Meta[Meta & Google Lead Ads] -->|Webhook Payload| Capture
    CSV[CSV / JSON Bulk Import] -->|Multer + csv-parse| Engine[Processing Engine]
    Capture --> Engine
    Engine -->|Normalize + Dedup + Assign| PG[(PostgreSQL 15)]
    Engine -->|lead.created / lead.merged| SSE[SSE Hub /api/stream]
    PG --> API[REST APIs: Leads & Dashboard]
    SSE -->|Live Events| UI[React + Vite SPA]
    API --> UI
```

Backend layers strictly follow `routes -> controllers -> services -> repositories -> db/pool.js` (no SQL in controllers or services). See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full sequence diagram and frontend performance details.

---

## 4. Tech Stack

- **Frontend:** React 19 (Vite 7), Tailwind CSS v3, React Router v7, TanStack Query v5, Recharts, `@dnd-kit/core`, Framer Motion, `lucide-react`, `react-hook-form` + Zod, `date-fns`, `clsx`
- **Backend:** Node.js 20+ (ES Modules), Express 4, `pg`, `node-pg-migrate`, `zod`, `jsonwebtoken`, `bcrypt`, `helmet`, `cors`, `express-rate-limit`, `pino` / `pino-http`, `multer`, `csv-parse`, `libphonenumber-js`
- **Database:** PostgreSQL 15 (`pg_trgm` trigram GIN search indexes)
- **Tooling & Deployment:** Vitest, Supertest, Testing Library, ESLint, Prettier, Docker Compose, Nginx

---

## 5. Folder Structure Explained

```text
CRM-Leads-Handling/
├── docker-compose.yml            # Local PostgreSQL 15 container
├── docker-compose.prod.yml       # Full production stack (Postgres + API + Nginx)
├── package.json                  # Cross-platform root scripts (dev, lint, test, smoke, db:*)
├── scripts/
│   ├── run-workspaces.js         # Cross-platform task runner (Windows PowerShell + Unix)
│   └── smoke-test.js             # End-to-end live API + dedup + SSE + import verification
├── examples/
│   ├── embed-form.html           # Standalone embeddable HTML capture form demo
│   ├── sample-leads.csv          # Sample CSV (valid leads + duplicate merge + error row)
│   └── sample-leads.json         # Sample JSON batch (valid leads + phone dedup + error row)
├── docs/
│   ├── ARCHITECTURE.md           # System diagrams, layering rules, and perf design
│   ├── API.md                    # Complete REST & SSE endpoint reference
│   ├── DATABASE.md               # Schema, indexes, and Mermaid ERD
│   ├── DESIGN_SYSTEM.md          # Color tokens, typography, and UI kit usage
│   ├── DECISIONS.md              # Engineering decisions log
│   └── GLOSSARY.md               # Plain-English glossary
├── server/
│   ├── Dockerfile                # Production Node 20 Alpine API image
│   ├── migrations/               # Reversible SQL migrations (001_init_schema.sql)
│   ├── seeds/                    # Demo seed (4 users, 5 sources, 300 leads)
│   ├── src/
│   │   ├── adapters/             # Pure channel payload mappers (generic, meta, google, chatbot, qr, csv)
│   │   ├── config/               # Env parsing & domain constants
│   │   ├── controllers/          # Thin HTTP request/response handlers
│   │   ├── db/                   # PostgreSQL pool & transaction helper
│   │   ├── middleware/           # JWT auth, RBAC, x-api-key, Zod validate, rateLimit, errorHandler
│   │   ├── realtime/             # SSE subscriber hub with heartbeats
│   │   ├── repositories/         # Parameterized SQL queries
│   │   ├── routes/               # Express routers per resource
│   │   ├── services/             # Processing engine, leads, dashboard, import, sources, notifications
│   │   ├── utils/                # Normalizers, API key hashing, logger, error classes
│   │   └── validators/           # Zod request schemas
│   └── tests/                    # Vitest + Supertest unit & integration tests (25 tests)
└── client/
    ├── Dockerfile                # Multi-stage Vite build + Nginx 1.27 Alpine runtime
    ├── nginx.conf                # SPA routing + /api proxy + unbuffered SSE proxy
    └── src/
        ├── api/                  # Fetch wrapper, CSV export helper, AuthProvider
        ├── hooks/                # useLeadStream (SSE with 250ms coalescing), useDebounce
        ├── components/
        │   ├── ui/               # Card, Button, Badge, Segmented, Avatar, Skeleton, Toast, Drawer, Input, EmptyState
        │   ├── layout/           # AppShell, FloatingSidebar, TopBar
        │   ├── dashboard/        # KpiCard, LeadsBarChart, SourceDonut, InsightBanner, RecentLeadsCarousel
        │   └── leads/            # Filters, LeadsTable, KanbanBoard, LeadDrawer
        ├── pages/                # Login, Dashboard, Leads, Sources, Import, Analytics, Settings
        └── styles/               # Tailwind globals & JS design tokens
```

---

## 6. Prerequisites

- **Node.js `>= 20`** (see `.nvmrc`) and **npm `>= 10`**
- **Docker Desktop** (WSL2 backend recommended on Windows) **or** local **PostgreSQL 15+**

---

## 7. Quick Start (≤ 6 Commands)

### Windows PowerShell (with Docker)

```powershell
copy server\.env.example server\.env; copy client\.env.example client\.env
docker compose up -d
npm install
npm run install:all
npm run db:migrate; npm run db:seed
npm run dev
```

#### Alternative: Local PostgreSQL 15 on Windows (without Docker)

If Docker Desktop is not installed, install PostgreSQL 15 (`winget install --id PostgreSQL.PostgreSQL.15 -e`) and create the default role and database matching `server/.env`:

```powershell
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" -U postgres -h localhost -p 5432 `
  -c "CREATE ROLE leaduser WITH SUPERUSER LOGIN PASSWORD 'leadpass';" `
  -c "CREATE DATABASE lead_platform OWNER leaduser;"
```

Then run `npm install`, `npm run install:all`, `npm run db:migrate`, `npm run db:seed`, and `npm run dev`.

### macOS / Linux

```bash
cp server/.env.example server/.env && cp client/.env.example client/.env
docker compose up -d
npm install && npm run install:all
npm run db:migrate && npm run db:seed
npm run dev
```

**Local URLs & Default Demo Credentials (dev only):**
- **Frontend UI:** http://localhost:5173
- **Backend API:** http://localhost:4000/api (health: `GET /api/health`)
- **Demo Users** (password `Password123!` for all): `admin@leadpulse.io` (Admin), `manager@leadpulse.io` (Manager), `liam@leadpulse.io` (Agent), `maya@leadpulse.io` (Agent)
- **Demo Source API Keys:** `website-form` (`lp_demo_website_key_001`), `meta-lead-ads` (`lp_demo_meta_key_002`), `google-lead-ads` (`lp_demo_google_key_003`), `whatsapp-bot` (`lp_demo_whatsapp_key_004`), `landing-qr` (`lp_demo_qr_key_005`)

---

## 8. Environment Variables

### `server/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Express HTTP port |
| `NODE_ENV` | `development` | Environment mode (`development`, `test`, `production`) |
| `DATABASE_URL` | `postgres://leaduser:leadpass@localhost:5432/lead_platform` | PostgreSQL connection URI |
| `JWT_SECRET` | `dev-super-secret-...` | Secret used to sign/verify JWT tokens (must be rotated in production) |
| `JWT_EXPIRES_IN` | `7d` | JWT session lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s), comma-separated |
| `DEDUP_WINDOW_DAYS` | `30` | Default lookback window (days) for duplicate lead merging |
| `DEFAULT_COUNTRY` | `US` | Default ISO-2 country code for phone parsing |
| `LOG_LEVEL` | `info` | Pino logger threshold |

### `client/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:4000/api` | Backend REST + SSE base URL (use `/api` behind Nginx in production) |

---

## 9. Database Schema & ERD

```mermaid
erDiagram
    users ||--o{ leads : "assigned_to"
    users ||--o{ sources : "default_assignee_id"
    users ||--o{ lead_activities : "actor_id"
    users ||--o{ lead_notes : "author_id"
    sources ||--o{ leads : "source_id"
    leads ||--o{ lead_activities : "lead_id"
    leads ||--o{ lead_notes : "lead_id"
    sources ||--o{ import_jobs : "source_id"
```

Tables: `users`, `workspace_settings` (singleton row `id = 1`), `sources`, `leads`, `lead_activities`, `lead_notes`, and `import_jobs`, indexed with B-tree and `pg_trgm` GIN indexes. Full column definitions live in [`docs/DATABASE.md`](docs/DATABASE.md).

---

## 10. API Reference (Quick `curl` Examples)

Full endpoint catalog: [`docs/API.md`](docs/API.md).

```bash
# 1. Health check
curl -s http://localhost:4000/api/health

# 2. Sign in and retrieve JWT
curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@leadpulse.io","password":"Password123!"}'

# 3. Capture a lead via Website Form webhook
curl -s -X POST http://localhost:4000/api/capture/website-form \
  -H "Content-Type: application/json" \
  -H "x-api-key: lp_demo_website_key_001" \
  -d '{"full_name":"Alex Morgan","email":"alex@company.com","phone":"+14155550199","message":"Requesting demo"}'

# 4. Query paginated/filtered leads
curl -s "http://localhost:4000/api/leads?page=1&limit=10&status=new" \
  -H "Authorization: Bearer YOUR_TOKEN"

# 5. Subscribe to real-time SSE stream
curl -N "http://localhost:4000/api/stream?token=YOUR_TOKEN"
```

---

## 11. How to Connect Each Lead Channel

1. **Website / Embed Form:** Create a `form` or `landing` source in **Sources**, copy the generated API key and HTML snippet (or open [`examples/embed-form.html`](examples/embed-form.html)), and POST JSON to `/api/capture/:sourceKey` with header `x-api-key`.
2. **Meta Lead Ads:** Create a `meta` source and point your Meta webhook/Zapier relay to `POST /api/capture/meta` with `x-api-key`. The adapter parses both Graph `entry[].changes[].value.field_data` and flat `field_data` arrays.
3. **Google Ads Lead Form Extension:** Create a `google` source and send Google's `user_column_data` payload to `POST /api/capture/google` with `x-api-key`.
4. **WhatsApp / Chatbot & QR Forms:** Create a `whatsapp`, `chatbot`, or `qr` source and POST to `/api/capture/:sourceKey`. The chatbot adapter handles WhatsApp Cloud API `contacts`/`messages` payloads as well as flat chatbot JSON.
5. **CSV / JSON Bulk Import:** Open the **Import** page in the app, drag-and-drop a `.csv` file (try [`examples/sample-leads.csv`](examples/sample-leads.csv)) to preview & adjust column mappings, or paste/upload a JSON array (try [`examples/sample-leads.json`](examples/sample-leads.json)) to run deduplicated batch imports with per-row error reporting.

---

## 12. How to Extend LeadPulse

- **Add a new lead field:** Add a column in a new SQL migration (`server/migrations/002_*.sql`), include it in `leadRepository.js` (`insertLead` / `mergeIntoLead` / `updateLeadFields`), add Zod validation in `leadValidator.js`, and display it in `LeadDrawer.jsx`.
- **Add a pipeline status:** Extend the PostgreSQL `lead_status` enum via migration, add it to `LEAD_STATUSES` in `server/src/config/constants.js`, add badge tokens in `client/src/styles/tokens.js` (`STATUS_META`), and include it in `PIPELINE_STAGES` in `KanbanBoard.jsx`.
- **Add a new capture channel:** Create a pure mapper in `server/src/adapters/<channel>Adapter.js`, register it in `server/src/adapters/index.js`, and add a unit test fixture in `server/tests/adapters.test.js`.
- **Add a Dashboard KPI:** Extend `fetchKpiAggregates()` in `server/src/repositories/dashboardRepository.js`, format it in `dashboardService.js`, and render a new `<KpiCard />` in `client/src/pages/DashboardPage.jsx`.

---

## 13. UI Design System, Themes & Accessibility

LeadPulse uses a frosted pastel-and-indigo visual language defined in `client/tailwind.config.js`, `client/src/index.css`, and `client/src/styles/tokens.js`:
- **Three Themes (`data-theme`):** **Light** (frosted pastel lavender & sky), **Dark** (low-glare slate), and **High Contrast** (WCAG AAA ≥7:1 contrast, 2px borders, 3px yellow focus outlines, zero blur, plus an optional **Larger Text** accessibility toggle in Settings).
- **Theme Persistence:** Stored in `localStorage`, defaulting to OS `prefers-color-scheme` with a zero-flash `<head>` boot script, switchable from the `TopBar` or `Settings -> Appearance & Accessibility`.
- **Notifications & Status Icons:** Persistent per-user inbox (`/notifications`) + TopBar Bell dropdown backed by PostgreSQL + SSE `notification.created`, and semantic icons inside every `StatusBadge`.
- Full component reference: [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).

---

## 13b. Roles, Permissions & Validation Rules

| Capability | Admin | Manager | Sales Staff (`agent`) |
| --- | --- | --- | --- |
| Users/Roles, Settings, Audit Logs (`/audit`) | ✅ | ❌ | ❌ |
| Create/Pause Sources & Import CSV/JSON | ✅ | ✅ | ❌ |
| Rotate Source API Keys | ✅ | ❌ | ❌ |
| View/Export Leads & Analytics | ✅ All | ✅ All | ✅ Own assigned leads only |
| Assign/Reassign, Bulk Actions, Delete Leads | ✅ | ✅ | ❌ |
| Update Stage, Follow-up Date & Add Notes | ✅ All | ✅ All | ✅ Own leads only |

- **Validation Rules:** Strict calendar validation (rejects impossible dates like `2026-02-30`, pre-2000 dates, `from > to`, ranges `> 366` days, future `submitted_at`, and past `follow_up_at`), E.164 phone normalization, RFC email checks, `.strict()` Zod mass-assignment protection, and 5,000-row / 5MB CSV limits. Full audit details: [`AUDIT_REPORT.md`](AUDIT_REPORT.md).

---

## 14. Testing

```powershell
# Lint server + client (0 errors, 0 warnings)
npm run lint

# Run unit & integration tests (server: 52 tests, client: 27 tests = 79 total)
npm test

# Verify optimized production bundle (code-split, 0 chunk warnings)
npm --prefix client run build

# End-to-end live smoke test (with `npm run dev` running in another terminal)
npm run smoke
```

---

## 15. Deployment (Production Docker)

LeadPulse ships with multi-stage Dockerfiles (`server/Dockerfile`, `client/Dockerfile` with `client/nginx.conf`) and `docker-compose.prod.yml`.

```bash
# 1. Set required production secrets in your shell or .env
export POSTGRES_PASSWORD="strong-db-password"
export JWT_SECRET="replace-with-a-64-char-random-secret"
export CORS_ORIGIN="https://crm.yourdomain.com"

# 2. Build and start PostgreSQL, Express API, and Nginx frontend (:8080)
docker compose -f docker-compose.prod.yml up -d --build

# 3. Run SQL migrations inside the server container
docker compose -f docker-compose.prod.yml exec server npm run db:migrate
```

Nginx proxies `/api/` to the `server` container and disables proxy buffering on `/api/stream` so live SSE events stream without delay.

---

## 16. Troubleshooting & FAQ

- **Database connection refused (`ECONNREFUSED 127.0.0.1:5432`):** Ensure PostgreSQL is running (`docker compose up -d` or local PostgreSQL 15 Windows service) and `server/.env` matches your credentials.
- **`npm` 11 `allow-scripts` notice on `bcrypt` / `esbuild`:** If native bindings fail to load on Windows with npm 11+, run `npm approve-scripts` inside `server/` or `client/`.
- **Live SSE shows "Syncing" instead of "Live":** Verify the API server is running on `:4000`, `CORS_ORIGIN` includes `http://localhost:5173`, and if behind a reverse proxy, ensure response buffering is disabled on `/api/stream`.
- **Duplicate lead didn't merge:** Check `Settings -> Deduplication Window (Days)` (default 30 days) and verify either `email_normalized` or `phone_e164` matched within that window.

---

## 17. Roadmap

Phases **0–9** plus **Part A (12 Premium CRM Features)** and **Part B (3D Depth & Micro-Interactions)** are complete. Detailed capability breakdown and verification metrics live in [`FEATURES_REPORT.md`](FEATURES_REPORT.md) and [`PLAN.md`](PLAN.md).
- Outbound SMTP/Twilio/WhatsApp Cloud credentials hook cleanly into `dispatchOutreachStub()`
- Multi-tenant organization partitioning & Zapier/Make OAuth connectors

---

## 18. Contributing

1. Follow the existing layering (`routes -> controllers -> services -> repositories`) and include the standard `FILE / PURPOSE (plain English) / TECHNICAL NOTES` header block plus JSDoc comments (`What`, `Why`, `Returns`) on every new file and function.
2. Run `npm run lint`, `npm test`, and `npm --prefix client run build` before opening a pull request.
3. Use Conventional Commits (`feat(client): ...`, `fix(server): ...`, `docs: ...`).

---

## 19. Glossary for Non-Technical Readers

- **Lead:** A prospective customer who submitted an inquiry through any connected channel.
- **Deduplication (Dedup):** Automatically merging repeat submissions from the same email or phone number instead of creating duplicate cards.
- **E.164:** International phone number format (e.g., `+14155550199`) used for reliable matching.
- **SSE (Server-Sent Events):** Live push connection from the server so new leads appear instantly without reloading the page.
- **Kanban Board:** Visual pipeline columns (`New → Contacted → Qualified → Converted / Lost`) where reps drag leads forward.

Full glossary: [`docs/GLOSSARY.md`](docs/GLOSSARY.md).

---

## 20. License

MIT License — free to use, modify, and distribute with attribution.
