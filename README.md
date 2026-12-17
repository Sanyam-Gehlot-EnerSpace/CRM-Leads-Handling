# LeadPulse — Multi-Lead Capture & Display Platform

A centralized CRM and lead-ingestion platform that collects leads from multiple channels (website forms, Meta Lead Ads, Google Ads, WhatsApp/chatbots, QR codes, and CSV/JSON imports), normalizes and deduplicates contacts in PostgreSQL, routes leads automatically to sales reps, and streams live updates via Server-Sent Events (SSE).

---

## Project Status

> **Current Milestone:** **Phases 0–6 complete & verified (2026-12-17)** — **Next: Phase 7**

| Phase | Scope | Status |
| --- | --- | --- |
| Phase 0 | Monorepo skeleton, dependencies, Docker Compose, `/api/health` | Complete |
| Phase 1 | PostgreSQL schema, `pg_trgm` indexes, migrations + 300-lead seed | Complete |
| Phase 2 | Express core, Helmet/CORS/rate-limit, Zod validation, JWT auth & RBAC | Complete |
| Phase 3 | API-key capture webhooks, channel adapters (Generic, Meta, Google, Chatbot/WhatsApp, QR), Sources CRUD, CSV/JSON import | Complete |
| Phase 4 | Processing engine (name/email/E.164 normalization, deduplication window, merge audit trail, round-robin assignment) | Complete |
| Phase 5 | SSE realtime stream (`/api/stream`), Leads CRUD/bulk/notes/CSV export, Dashboard & Analytics APIs | Complete |
| Phase 6 | Frontend design system tokens, UI Kit, `AppShell` (`FloatingSidebar` + `TopBar`), Auth, TanStack Query, SSE hook, Login | Complete |
| Phase 7 | Hero Dashboard UI (KPI sparklines/gauge, 12-month bar chart, source donut, recent carousel) | **Planned — Phase 7** |
| Phase 8 | Leads Workspace (Table + Kanban + Drawer), Sources UI, Import UI, Analytics UI, Settings UI | **Planned — Phase 8** |
| Phase 9 | Final docs polish, production Dockerfiles, end-to-end release checklist | **Planned — Phase 9** |

---

## Architecture Overview

```mermaid
flowchart LR
    Web[Website / QR / Embed Form] -->|POST + x-api-key| Capture[Capture Routes & Adapters]
    Meta[Meta & Google Lead Ads] -->|Webhook Payload| Capture
    CSV[CSV / JSON Bulk Import] -->|Multer + csv-parse| Engine[Processing Engine]
    Capture --> Engine
    Engine -->|Normalize + Dedup + Assign| PG[(PostgreSQL 15)]
    Engine -->|lead.created / lead.merged| SSE[SSE Hub /api/stream]
    PG --> API[REST APIs: Leads & Dashboard]
    SSE -->|Live Events| UI[React + Vite AppShell]
    API --> UI
```

---

## Tech Stack

- **Frontend:** React 19 (Vite), Tailwind CSS v3, React Router v7, TanStack Query v5, Recharts, Framer Motion, lucide-react, react-hook-form + Zod, dnd-kit
- **Backend:** Node.js 20+ (ES Modules), Express 4, `pg`, `node-pg-migrate`, `zod`, `jsonwebtoken`, `bcrypt`, `helmet`, `cors`, `express-rate-limit`, `pino`, `multer`, `csv-parse`, `libphonenumber-js`
- **Database:** PostgreSQL 15 (`pg_trgm` extension for fast search)
- **Tooling:** Vitest, Supertest, Testing Library, ESLint, Prettier, Docker Compose

---

## Prerequisites

- **Node.js `>= 20`** (see `.nvmrc`) and npm `>= 10`
- **Docker Desktop** (on Windows, WSL2 backend recommended) **or** local PostgreSQL 15+

---

## Quick Start (Windows PowerShell)

```powershell
git clone https://github.com/Sanyam-Gehlot-EnerSpace/CRM-Leads-Handling.git
cd CRM-Leads-Handling

# 1. Create environment files
copy server\.env.example server\.env
copy client\.env.example client\.env

# 2. Start PostgreSQL 15
docker compose up -d

# 3. Install dependencies across root, server, and client
npm install
npm run install:all

# 4. Run database migrations & seed 300 realistic demo leads
npm run db:migrate
npm run db:seed

# 5. Start API (:4000) and Frontend (:5173)
npm run dev
```

### Quick Start (macOS / Linux)

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
docker compose up -d
npm install && npm run install:all
npm run db:migrate && npm run db:seed
npm run dev
```

---

## Local URLs & Default Dev Credentials

- **Frontend UI:** http://localhost:5173 (redirects to `/login` when signed out; renders `AppShell` when signed in)
- **Backend API:** http://localhost:4000/api (health check: `GET /api/health`)
- **PostgreSQL:** `localhost:5432` (DB: `lead_platform`, user: `leaduser`, password: `leadpass`)

**Seeded Demo Users (dev only — password `Password123!` for all):**
- Admin: `admin@leadpulse.io`
- Manager: `manager@leadpulse.io`
- Agent: `liam@leadpulse.io`
- Agent: `maya@leadpulse.io`

**Seeded Source API Keys (dev only):**
- `website-form`: `lp_demo_website_key_001`
- `meta-lead-ads`: `lp_demo_meta_key_002`
- `google-lead-ads`: `lp_demo_google_key_003`
- `whatsapp-bot`: `lp_demo_whatsapp_key_004`
- `landing-qr`: `lp_demo_qr_key_005`

---

## Environment Variables

### `server/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Express HTTP port |
| `NODE_ENV` | `development` | Environment mode (`development`, `test`, `production`) |
| `DATABASE_URL` | `postgres://leaduser:leadpass@localhost:5432/lead_platform` | PostgreSQL connection URI |
| `JWT_SECRET` | `dev-super-secret-...` | Secret used to sign/verify JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s), comma-separated |
| `DEDUP_WINDOW_DAYS` | `30` | Default lookback window (days) for duplicate lead merging |
| `DEFAULT_COUNTRY` | `US` | Default ISO country code for phone parsing |
| `LOG_LEVEL` | `info` | Pino logger threshold |

### `client/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:4000/api` | Backend REST + SSE base URL |

---

## Testing & Verification Scripts

```powershell
# Lint server + client
npm run lint

# Run unit & integration tests (server: 25 tests, client: 5 tests)
npm test

# Production build check for frontend
npm --prefix client run build

# End-to-end smoke test (requires `npm run dev` running in another terminal)
npm run smoke
```

---

## Additional Documentation

- [`HANDOFF.md`](HANDOFF.md) — Step-by-step team handoff & Phase 7 starter checklist
- [`PLAN.md`](PLAN.md) — Full phased roadmap & verified progress tracker
- [`docs/API.md`](docs/API.md) — Complete REST & SSE endpoint reference with `curl` examples
- [`docs/DATABASE.md`](docs/DATABASE.md) — PostgreSQL schema & Mermaid ERD
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) — Color tokens, typography, and UI kit reference
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Engineering decisions log
- [`examples/embed-form.html`](examples/embed-form.html) — Standalone embeddable HTML capture form demo
