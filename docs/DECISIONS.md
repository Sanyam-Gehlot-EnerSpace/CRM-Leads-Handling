# Architectural Decisions (`DECISIONS.md`)

This document records deliberate engineering defaults chosen where requirements allowed multiple valid approaches.

1. **UUID Primary Keys Everywhere (`gen_random_uuid()`):**
   - `leads` requires UUIDs; `users`, `sources`, `lead_activities`, `lead_notes`, and `import_jobs` also use PostgreSQL built-in `gen_random_uuid()` so ID types are uniform across APIs and foreign keys.

2. **Singleton `workspace_settings` Table:**
   - Phase 8 Settings requires configurable `dedup_window_days` and `default_country`. Rather than keeping those settings static in `.env`, a single-row `workspace_settings` table (`id = 1`) stores them alongside `round_robin_index`, seeded from defaults and editable by admins.

3. **SHA-256 API Key Hashing with Prefix Storage:**
   - Webhook `x-api-key` lookup must be fast on every ingestion call. Instead of slow bcrypt comparison across all sources, each source stores a SHA-256 digest (`api_key_hash`) for O(1) indexed lookup plus a short non-secret `api_key_prefix` (e.g., `lp_live_a1b2c3`) for display in the UI. Raw keys are shown once on creation/rotation.

4. **SQL Migrations with `node-pg-migrate`:**
   - Migrations are written in explicit SQL (`server/migrations/001_init_schema.sql`) with both `-- Up Migration` and `-- Down Migration` blocks so schema changes are transparent and reversible.

5. **ESLint Ignoring macOS AppleDouble Metadata (`**/._*`):**
   - When developing on external volumes on macOS, Finder/system processes may create `._*` AppleDouble sidecar files. Both `.gitignore` and `eslint.config.js` ignore `**/._*` so linting and git stay clean.

6. **Conservative Merge Policy on Duplicate Leads:**
   - When a duplicate submission matches `email_normalized` or `phone_e164` within `dedup_window_days`, existing non-empty `full_name`, `email`, and `phone_e164` are preserved (missing fields are filled in), `message` appends new inquiry context if different, `merged_count` increments, and a `lead_activities` row (`type = 'merged'`) records the incoming channel and raw payload snapshot.
