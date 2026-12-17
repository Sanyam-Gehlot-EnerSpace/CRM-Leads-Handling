# Database Architecture & Schema (`DATABASE.md`)

This platform uses **PostgreSQL 15+** with SQL migrations managed by `node-pg-migrate`.

## Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ leads : "assigned_to"
    users ||--o{ sources : "default_assignee_id"
    users ||--o{ lead_activities : "actor_id"
    users ||--o{ lead_notes : "author_id"
    users ||--o{ import_jobs : "created_by"
    sources ||--o{ leads : "source_id"
    sources ||--o{ import_jobs : "source_id"
    leads ||--o{ lead_activities : "lead_id"
    leads ||--o{ lead_notes : "lead_id"

    users {
        uuid id PK
        varchar name
        varchar email UK
        text password_hash
        user_role role
        text avatar_url
        boolean is_active
        timestamptz created_at
    }

    workspace_settings {
        int id PK
        varchar workspace_name
        int dedup_window_days
        char default_country
        int round_robin_index
        timestamptz updated_at
    }

    sources {
        uuid id PK
        varchar key UK
        varchar name
        source_type type
        text api_key_hash
        varchar api_key_prefix
        jsonb field_mapping
        uuid default_assignee_id FK
        boolean is_active
        timestamptz created_at
    }

    leads {
        uuid id PK
        varchar full_name
        varchar email
        varchar email_normalized
        varchar phone_raw
        varchar phone_e164
        text message
        uuid source_id FK
        varchar campaign
        varchar utm_source
        varchar utm_medium
        varchar utm_campaign
        varchar utm_term
        varchar utm_content
        lead_status status
        uuid assigned_to FK
        jsonb raw_payload
        timestamptz submitted_at
        timestamptz created_at
        timestamptz updated_at
        int merged_count
    }

    lead_activities {
        uuid id PK
        uuid lead_id FK
        varchar type
        jsonb meta
        uuid actor_id FK
        timestamptz created_at
    }

    lead_notes {
        uuid id PK
        uuid lead_id FK
        uuid author_id FK
        text body
        timestamptz created_at
    }

    import_jobs {
        uuid id PK
        varchar type
        import_status status
        uuid source_id FK
        uuid created_by FK
        int total
        int created
        int merged
        int failed
        jsonb errors
        timestamptz created_at
        timestamptz completed_at
    }
```

## Indexes & Search Performance

| Index | Table | Purpose |
| --- | --- | --- |
| `idx_leads_email_normalized` | `leads` | Fast O(log n) deduplication check on normalized email |
| `idx_leads_phone_e164` | `leads` | Fast deduplication check on E.164 standardized phone |
| `idx_leads_status` | `leads` | Pipeline stage filtering & Kanban counts |
| `idx_leads_source_id` | `leads` | Channel attribution & source distribution analytics |
| `idx_leads_assigned_to` | `leads` | Agent workload filtering & ownership queries |
| `idx_leads_created_at` / `submitted_at` | `leads` | Timeline charts and recent leads sorting |
| `idx_leads_full_name_trgm` | `leads` | `pg_trgm` GIN index for fast partial name search (`ILIKE '%term%'`) |
| `idx_leads_email_trgm` | `leads` | `pg_trgm` GIN index for fast partial email search |
| `idx_lead_activities_lead_id` | `lead_activities` | Chronological audit trail per lead |
| `idx_lead_notes_lead_id` | `lead_notes` | Chronological team notes per lead |

- `003_premium_features.sql` adds:
  - Columns on `leads`: `score`, `score_breakdown` (JSONB), `temperature`, `first_contacted_at`, `sla_due_at`, `sla_breached`, `merged_into_id`, `merge_snapshot` (JSONB), `merged_at`, `is_archived`.
  - Columns on `users`, `sources`, `workspace_settings`: `users.onboarding_completed`, `sources.sla_minutes`, `workspace_settings.scoring_weights` (JSONB).
  - Tables: `tasks`, `tags`, `lead_tags`, `saved_views`, `duplicate_dismissals`, `message_templates`, `goals`, `webhook_logs`, `report_schedules`.

## Migrations & Seeds

- Run migrations: `npm run db:migrate`
- Roll back last migration: `npm run db:migrate:down`
- Load demo dataset (4 users, 5 sources, 300 scored leads, tags, views, tasks, templates, goals, webhook logs): `npm run db:seed`
