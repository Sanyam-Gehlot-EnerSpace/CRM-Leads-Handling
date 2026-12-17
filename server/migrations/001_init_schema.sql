-- FILE: server/migrations/001_init_schema.sql
-- PURPOSE (plain English): Creates all database tables, data rules, and fast search indexes for users, lead sources, leads, activity logs, notes, import jobs, and workspace settings.
-- TECHNICAL NOTES: Run via `node-pg-migrate up`. Includes full `-- Down Migration` for clean rollback. Requires PostgreSQL 15+ and trusted `pg_trgm` extension.

-- Up Migration
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE user_role AS ENUM ('admin', 'manager', 'agent');
CREATE TYPE source_type AS ENUM (
  'form',
  'landing',
  'meta',
  'google',
  'chatbot',
  'whatsapp',
  'qr',
  'csv',
  'json'
);
CREATE TYPE lead_status AS ENUM (
  'new',
  'contacted',
  'qualified',
  'converted',
  'lost'
);
CREATE TYPE import_status AS ENUM ('pending', 'processing', 'completed', 'failed');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'agent',
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE workspace_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  workspace_name VARCHAR(120) NOT NULL DEFAULT 'EnerSpace Growth Team',
  dedup_window_days INTEGER NOT NULL DEFAULT 30 CHECK (dedup_window_days >= 1 AND dedup_window_days <= 365),
  default_country CHAR(2) NOT NULL DEFAULT 'US',
  round_robin_index INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO workspace_settings (id, workspace_name, dedup_window_days, default_country, round_robin_index)
VALUES (1, 'EnerSpace Growth Team', 30, 'US', 0);

CREATE TABLE sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  type source_type NOT NULL,
  api_key_hash TEXT NOT NULL,
  api_key_prefix VARCHAR(16) NOT NULL,
  field_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(255),
  email_normalized VARCHAR(255),
  phone_raw VARCHAR(64),
  phone_e164 VARCHAR(32),
  message TEXT,
  source_id UUID REFERENCES sources(id) ON DELETE SET NULL,
  campaign VARCHAR(160),
  utm_source VARCHAR(120),
  utm_medium VARCHAR(120),
  utm_campaign VARCHAR(160),
  utm_term VARCHAR(120),
  utm_content VARCHAR(160),
  status lead_status NOT NULL DEFAULT 'new',
  assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  merged_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE lead_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  type VARCHAR(64) NOT NULL,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lead_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(16) NOT NULL CHECK (type IN ('csv', 'json')),
  status import_status NOT NULL DEFAULT 'pending',
  source_id UUID REFERENCES sources(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  total INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL DEFAULT 0,
  merged INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Automatic updated_at trigger function
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_leads_updated_at
BEFORE UPDATE ON leads
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_workspace_settings_updated_at
BEFORE UPDATE ON workspace_settings
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- Indexes for deduplication, filtering, sorting, and fuzzy name search
CREATE INDEX idx_leads_email_normalized ON leads (email_normalized) WHERE email_normalized IS NOT NULL;
CREATE INDEX idx_leads_phone_e164 ON leads (phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE INDEX idx_leads_status ON leads (status);
CREATE INDEX idx_leads_source_id ON leads (source_id);
CREATE INDEX idx_leads_assigned_to ON leads (assigned_to);
CREATE INDEX idx_leads_created_at ON leads (created_at DESC);
CREATE INDEX idx_leads_submitted_at ON leads (submitted_at DESC);
CREATE INDEX idx_leads_full_name_trgm ON leads USING gin (full_name gin_trgm_ops);
CREATE INDEX idx_leads_email_trgm ON leads USING gin (email gin_trgm_ops);
CREATE INDEX idx_lead_activities_lead_id ON lead_activities (lead_id, created_at DESC);
CREATE INDEX idx_lead_notes_lead_id ON lead_notes (lead_id, created_at DESC);
CREATE INDEX idx_sources_key ON sources (key);

-- Down Migration
DROP TRIGGER IF EXISTS trg_workspace_settings_updated_at ON workspace_settings;
DROP TRIGGER IF EXISTS trg_leads_updated_at ON leads;
DROP FUNCTION IF EXISTS set_updated_at();

DROP TABLE IF EXISTS import_jobs;
DROP TABLE IF EXISTS lead_notes;
DROP TABLE IF EXISTS lead_activities;
DROP TABLE IF EXISTS leads;
DROP TABLE IF EXISTS sources;
DROP TABLE IF EXISTS workspace_settings;
DROP TABLE IF EXISTS users;

DROP TYPE IF EXISTS import_status;
DROP TYPE IF EXISTS lead_status;
DROP TYPE IF EXISTS source_type;
DROP TYPE IF EXISTS user_role;
