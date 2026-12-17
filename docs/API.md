# API Reference (`API.md`)

Base URL (local development): `http://localhost:4000/api`

All errors follow one unified JSON contract:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request input",
    "details": [{ "field": "email", "message": "Please enter a valid email address" }]
  }
}
```

---

## 1. Health

### `GET /api/health`
Public liveness check.

```bash
curl -s http://localhost:4000/api/health
```
Response `200`:
```json
{ "status": "ok", "service": "lead-platform-api", "timestamp": "2026-12-17T06:53:07.951Z" }
```

---

## 2. Authentication & Team Users

### `POST /api/auth/login`
Authenticates a team member and returns a JWT access token.

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@leadpulse.io","password":"Password123!"}'
```
Response `200`:
```json
{
  "token": "eyJhbGciOi...",
  "user": {
    "id": "uuid",
    "name": "Aarav Mehta",
    "email": "admin@leadpulse.io",
    "role": "admin",
    "avatar_url": "...",
    "is_active": true
  }
}
```

### `GET /api/auth/me`
Requires `Authorization: Bearer <token>`. Returns the logged-in user profile.

```bash
curl -s http://localhost:4000/api/auth/me \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### `GET /api/users`
Requires `Authorization: Bearer <token>`. Lists team members for lead assignment dropdowns.

```bash
curl -s http://localhost:4000/api/users \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 3. Lead Capture Webhooks (Public via `x-api-key`)

### `POST /api/capture/:sourceKey`
Ingests a lead from a website form, landing page, WhatsApp/chatbot, or QR form.

```bash
curl -X POST http://localhost:4000/api/capture/website-form \
  -H "Content-Type: application/json" \
  -H "x-api-key: lp_demo_website_key_001" \
  -d '{
    "full_name": "Alex Morgan",
    "email": "alex@company.com",
    "phone": "+1 415 555 0199",
    "message": "Interested in a demo",
    "utm_source": "website",
    "utm_campaign": "pricing_page"
  }'
```
Response `201` (new lead) or `200` (merged duplicate):
```json
{
  "action": "created",
  "lead": {
    "id": "uuid",
    "full_name": "Alex Morgan",
    "email_normalized": "alex@company.com",
    "phone_e164": "+14155550199",
    "status": "new",
    "source_key": "website-form",
    "merged_count": 0
  }
}
```

### `POST /api/capture/meta`
Dedicated Meta Lead Ads webhook adapter (`field_data` / Graph `entry` envelope).

```bash
curl -X POST http://localhost:4000/api/capture/meta \
  -H "Content-Type: application/json" \
  -H "x-api-key: lp_demo_meta_key_002" \
  -d '{
    "campaign_name": "Q4 Growth Sprint",
    "field_data": [
      { "name": "full_name", "values": ["Diana Prince"] },
      { "name": "email", "values": ["diana@example.com"] },
      { "name": "phone_number", "values": ["+14155550112"] }
    ]
  }'
```

### `POST /api/capture/google`
Dedicated Google Ads Lead Form Extension adapter (`user_column_data`).

```bash
curl -X POST http://localhost:4000/api/capture/google \
  -H "Content-Type: application/json" \
  -H "x-api-key: lp_demo_google_key_003" \
  -d '{
    "campaign_name": "High-Intent Search",
    "user_column_data": [
      { "column_id": "FULL_NAME", "string_value": "Bruce Wayne" },
      { "column_id": "EMAIL", "string_value": "bruce@example.com" },
      { "column_id": "PHONE_NUMBER", "string_value": "+14155550188" }
    ]
  }'
```

---

## 4. Sources Management (JWT Required)

- `GET /api/sources` — List all sources with lead counts.
- `POST /api/sources` *(admin/manager)* — Create a source and receive the one-time `apiKey`.
- `PATCH /api/sources/:id` *(admin/manager)* — Rename, toggle `is_active`, update `field_mapping` or `default_assignee_id`.
- `POST /api/sources/:id/rotate-key` *(admin/manager)* — Rotate API key.
- `GET /api/sources/:id/snippet` — Retrieve ready-to-use `curlSnippet` and `htmlSnippet`.

```bash
curl -X POST http://localhost:4000/api/sources \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Spring Webinar Form","type":"landing"}'
```

---

## 5. Bulk Import (JWT Required)

- `POST /api/import/csv/preview` — Multipart `file` field; returns `{ headers, suggestedMapping, previewRows, totalRows }`.
- `POST /api/import/csv` — Multipart `file` + optional `columnMapping` JSON string + optional `sourceId`; returns `{ job }`.
- `POST /api/import/json` — JSON body `{ leads: [...], sourceId?, columnMapping? }`; returns `{ job }`.
- `GET /api/import/jobs` — Lists recent import jobs and per-row error logs.

```bash
curl -X POST http://localhost:4000/api/import/json \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"leads":[{"full_name":"Ada Lovelace","email":"ada@example.com","phone":"+14155550122"}]}'
```

---

## 6. Lead Management & CSV Export (JWT Required)

- `GET /api/leads` — Query params: `page`, `limit`, `q`, `source`, `status`, `assignee`, `from`, `to`, `sort` (`newest|oldest|name_asc|name_desc|updated`).
- `GET /api/leads/export.csv` — Streams CSV matching current query filters.
- `GET /api/leads/:id` — Returns `{ lead, notes, activities }`.
- `PATCH /api/leads/:id` — Updates `status`, `assigned_to`, `full_name`, `email`, `phone`, `message`, `campaign`.
- `POST /api/leads/bulk` — `{ leadIds: [uuid...], status?, assigned_to? }`.
- `POST /api/leads/:id/notes` — `{ body: "..." }`.

```bash
curl -s "http://localhost:4000/api/leads?page=1&limit=10&status=new" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 7. Dashboard & Analytics (JWT Required)

- `GET /api/dashboard/kpis` — Returns `totalLeads`, `newToday`, `conversionRate`, `winRate` with trend deltas & mini-series.
- `GET /api/dashboard/timeline?range=week|month|year` — Returns `{ range, series: [{ label, captured, converted }] }`.
- `GET /api/dashboard/sources` — Returns `{ total, sources: [{ id, key, name, type, count, percentage, color }] }`.
- `GET /api/dashboard/recent` — Returns `{ leads }` (latest 12 inquiries).
- `GET /api/dashboard/insight` — Returns `{ message, sourceName, growthPct }`.
- `GET /api/dashboard/analytics` — Returns `{ funnel, channels }` for Phase 8 Analytics.

```bash
curl -s "http://localhost:4000/api/dashboard/kpis" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 8. Realtime SSE Stream & Settings (JWT Required)

### `GET /api/stream?token=YOUR_TOKEN`
Server-Sent Events stream emitting `connected`, `lead.created`, `lead.merged`, and `lead.updated` with a 25s heartbeat.

```bash
curl -N "http://localhost:4000/api/stream?token=YOUR_TOKEN"
```

### `GET /api/settings` & `PATCH /api/settings`
Reads or updates `workspace_name`, `dedup_window_days` (1–365), and `default_country` (2-letter ISO code).

```bash
curl -X PATCH http://localhost:4000/api/settings \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"dedup_window_days":45,"default_country":"US"}'
```
- `POST /api/settings/recalculate-scores` *(admin)* — Recomputes 0–100 lead scores using current weights.

---

## 9. Lead Scoring, Tasks & SLA

- `GET /api/tasks` — Filterable by `scope` (`today|overdue|upcoming|completed|all`), `lead_id`, `assigned_to`, `from`, `to`. Returns paginated rows + queue counts.
- `GET /api/tasks/calendar` — Returns tasks inside optional `[from, to]` date range for Week/Month views.
- `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id` — Create, complete, reschedule (rejects past dates on pending tasks), or delete tasks.

---

## 10. Tags, Saved Views, Duplicates & Outreach

- `GET /api/tags`, `POST /api/tags` *(manager/admin)*, `DELETE /api/tags/:id` *(manager/admin)*
- `POST /api/leads/:id/tags`, `DELETE /api/leads/:id/tags/:tagId`
- `GET /api/views`, `POST /api/views`, `PATCH /api/views/:id`, `DELETE /api/views/:id` *(shared presets require Manager/Admin)*
- `GET /api/duplicates`, `POST /api/duplicates/merge`, `POST /api/duplicates/:id/unmerge`, `POST /api/duplicates/dismiss` *(manager/admin)*
- `GET /api/templates`, `POST/PATCH/DELETE /api/templates/:id` *(manage: manager/admin)*, `POST /api/leads/:id/outreach`

---

## 11. Goals, Reports, Webhooks, Audit Export & Onboarding

- `GET /api/goals?month=YYYY-MM`, `PUT /api/goals` *(manager/admin; Sales Staff see only personal rank & team totals)*
- `POST /api/reports/preview`, `POST /api/reports/export.csv`, `POST /api/reports/export.pdf`, `GET/POST /api/reports/schedules`, `POST /api/reports/schedules/:id/run`, `DELETE /api/reports/schedules/:id`
- `GET /api/webhooks/health`, `GET /api/webhooks/logs`, `POST /api/webhooks/logs/:id/retry` *(manager/admin)*
- `GET /api/audit-logs?type=&actorId=&from=&to=` & `GET /api/audit-logs/export.csv` *(admin)*
- `POST /api/auth/onboarding` — Saves `{ completed: true }` for current user.
