# System Architecture (`ARCHITECTURE.md`)

LeadPulse is a decoupled full-stack CRM and multi-channel lead-ingestion platform composed of a React SPA frontend, an Express REST + SSE backend, and a PostgreSQL 15 database.

---

## 1. High-Level Data Flow

```mermaid
flowchart TD
    subgraph External["External Lead Channels"]
        Form[Website & Embed Forms]
        Meta[Meta Lead Ads Webhook]
        Google[Google Ads Lead Form]
        Bot[WhatsApp / Chatbot & QR]
        Bulk[CSV & JSON Bulk Uploads]
    end

    subgraph Backend["Express API Server (Node.js 20+)"]
        AuthKey[x-api-key Middleware]
        JWT[JWT Auth + RBAC]
        Adapters[Pure Channel Adapters]
        Engine[Lead Processing Engine]
        API[REST Controllers & Services]
        SSE[SSE Hub /api/stream]
    end

    subgraph Data["Persistence"]
        PG[(PostgreSQL 15 + pg_trgm)]
    end

    subgraph Frontend["React 19 + Vite SPA"]
        Shell[AppShell + useLeadStream]
        Dash[Hero Dashboard]
        Leads[Leads Table / Kanban / Drawer]
        Admin[Sources / Import / Analytics / Settings]
    end

    Form & Meta & Google & Bot --> AuthKey --> Adapters --> Engine
    Bulk --> JWT --> Engine
    Engine -->|Single SQL Transaction| PG
    Engine -->|lead.created / lead.merged| SSE
    API <--> PG
    API -->|lead.updated| SSE
    SSE -->|Live EventSource| Shell
    Shell --> Dash & Leads & Admin
    Dash & Leads & Admin <-->|TanStack Query + JWT| JWT --> API
```

---

## 2. Backend Layering Rules

Every backend feature strictly follows a unidirectional layered architecture so business rules remain testable and independent of HTTP or SQL details:

```
routes -> controllers -> services -> repositories -> db/pool.js (PostgreSQL)
```

- **`routes/`** — Mounts Express endpoints, authentication (`authenticate`, `requireRole`, `apiKey`), and Zod `validate()` middleware.
- **`controllers/`** — Parses validated HTTP input and writes JSON/CSV responses. Contains zero business logic or SQL.
- **`services/`** — Orchestrates transactions, normalization, deduplication, round-robin assignment, dashboard metric aggregation, and internal event emission (`leadEventBus`).
- **`repositories/`** — Contains all parameterized SQL queries (`$1`, `$2`, ...) and row-locking (`FOR UPDATE`).
- **`adapters/`** — Pure, side-effect-free functions mapping channel-specific JSON payloads (`generic`, `meta`, `google`, `chatbot`, `qr`, `csv`) into one unified lead shape.

---

## 3. Transactional Lead Processing Lifecycle

```mermaid
sequenceDiagram
    participant Channel as External Channel
    participant API as Capture Controller
    participant Engine as leadProcessingService
    participant DB as PostgreSQL 15
    participant Hub as SSE Hub

    Channel->>API: POST /api/capture/:sourceKey (x-api-key)
    API->>Engine: processIncomingLead(unifiedLead, source)
    Engine->>DB: BEGIN TRANSACTION
    Engine->>DB: SELECT workspace_settings FOR UPDATE
    Engine->>Engine: Normalize name, email, E.164 phone + validate
    Engine->>DB: Find duplicate (email_normalized OR phone_e164 within dedup_window_days)
    alt Duplicate found
        Engine->>DB: Conservative merge + merged_count + 1
        Engine->>DB: INSERT lead_activities (type='merged')
    else New lead
        Engine->>DB: Assign via source override or round-robin index
        Engine->>DB: INSERT leads + lead_activities (type='created')
    end
    Engine->>DB: COMMIT
    Engine-->>Hub: Emit lead.created or lead.merged
    Hub-->>Channel: (Async) Broadcast SSE frame to connected dashboards
    API-->>Channel: 201 Created or 200 OK (merged)
```

---

## 4. Frontend Performance Architecture

- **Route Code-Splitting:** Every authenticated page (`DashboardPage`, `LeadsPage`, `SourcesPage`, `ImportPage`, `AnalyticsPage`, `SettingsPage`) is loaded on demand with `React.lazy` + `Suspense`.
- **Vendor Chunking:** `client/vite.config.js` splits `react-vendor`, `query-vendor`, `charts-vendor` (`recharts`), `dnd-vendor` (`@dnd-kit/core`), and `motion-vendor` so heavy libraries are cached independently and only downloaded on routes that use them.
- **SSE Burst Coalescing:** `useLeadStream.js` coalesces rapid `lead.created` / `lead.merged` / `lead.updated` events (such as during a 500-row CSV import) over a 250ms window before invalidating TanStack Query caches, preventing refetch storms.
- **Optimistic UI:** Drag-and-drop Kanban stage moves update the TanStack Query cache immediately and roll back automatically if the server rejects the request.
