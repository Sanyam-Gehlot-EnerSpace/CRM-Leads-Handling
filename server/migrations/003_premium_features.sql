-- FILE: server/migrations/003_premium_features.sql
-- PURPOSE (plain English): Adds database columns and tables for Lead Scoring, Tasks & Follow-up Calendar, SLA Tracking, Tags & Saved Views, Duplicate Review, Message Templates, Monthly Goals, Webhook Logs, Report Schedules, and User Onboarding.
-- TECHNICAL NOTES: Run via `node-pg-migrate up`. Includes complete `-- Down Migration` for clean rollback.

-- Up Migration
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE sources
  ADD COLUMN IF NOT EXISTS sla_minutes INTEGER NOT NULL DEFAULT 15 CHECK (sla_minutes >= 1 AND sla_minutes <= 10080);

ALTER TABLE workspace_settings
  ADD COLUMN IF NOT EXISTS scoring_weights JSONB NOT NULL DEFAULT '{"source":25,"completeness":20,"campaign":10,"speed":20,"engagement":15,"repeat":10}'::jsonb;

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
  ADD COLUMN IF NOT EXISTS score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS temperature VARCHAR(16) NOT NULL DEFAULT 'cold' CHECK (temperature IN ('hot', 'warm', 'cold')),
  ADD COLUMN IF NOT EXISTS first_contacted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sla_breached BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS merged_into_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS merge_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS merged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_leads_score ON leads (score DESC);
CREATE INDEX IF NOT EXISTS idx_leads_temperature ON leads (temperature);
CREATE INDEX IF NOT EXISTS idx_leads_sla_due ON leads (sla_due_at) WHERE sla_due_at IS NOT NULL AND first_contacted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_not_archived ON leads (is_archived, created_at DESC);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES leads(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  type VARCHAR(24) NOT NULL DEFAULT 'call' CHECK (type IN ('call', 'email', 'meeting', 'custom')),
  priority VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  due_at TIMESTAMPTZ NOT NULL,
  assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_assigned_status_due ON tasks (assigned_to, status, due_at);
CREATE INDEX IF NOT EXISTS idx_tasks_lead_id ON tasks (lead_id, due_at);

CREATE TRIGGER trg_tasks_updated_at
BEFORE UPDATE ON tasks
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(64) NOT NULL UNIQUE,
  color VARCHAR(24) NOT NULL DEFAULT '#3B3F9E',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lead_tags (
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (lead_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_tags_tag_id ON lead_tags (tag_id);

CREATE TABLE IF NOT EXISTS saved_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort VARCHAR(32) NOT NULL DEFAULT 'newest',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  is_shared BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_views_owner_shared ON saved_views (owner_id, is_shared);

CREATE TABLE IF NOT EXISTS duplicate_dismissals (
  lead_a_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  lead_b_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  dismissed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (lead_a_id, lead_b_id),
  CHECK (lead_a_id < lead_b_id)
);

CREATE TABLE IF NOT EXISTS message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  channel VARCHAR(24) NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'whatsapp', 'sms')),
  subject VARCHAR(200),
  body TEXT NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_message_templates_updated_at
BEFORE UPDATE ON message_templates
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  month_key VARCHAR(7) NOT NULL CHECK (month_key ~ '^\d{4}-\d{2}$'),
  leads_target INTEGER NOT NULL DEFAULT 30 CHECK (leads_target >= 1 AND leads_target <= 100000),
  conversions_target INTEGER NOT NULL DEFAULT 8 CHECK (conversions_target >= 1 AND conversions_target <= 100000),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_goals_user_month ON goals (COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid), month_key);

CREATE TABLE IF NOT EXISTS webhook_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES sources(id) ON DELETE SET NULL,
  source_key VARCHAR(80) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('success', 'failed')),
  http_status INTEGER NOT NULL,
  payload_size INTEGER NOT NULL DEFAULT 0,
  error_reason TEXT,
  sanitized_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  retried_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_logs_source_created ON webhook_logs (source_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_status_created ON webhook_logs (status, created_at DESC);

CREATE TABLE IF NOT EXISTS report_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  frequency VARCHAR(24) NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Down Migration
DROP TABLE IF EXISTS report_schedules;
DROP TABLE IF EXISTS webhook_logs;
DROP INDEX IF EXISTS idx_goals_user_month;
DROP TABLE IF EXISTS goals;
DROP TRIGGER IF EXISTS trg_message_templates_updated_at ON message_templates;
DROP TABLE IF EXISTS message_templates;
DROP TABLE IF EXISTS duplicate_dismissals;
DROP TABLE IF EXISTS saved_views;
DROP INDEX IF EXISTS idx_lead_tags_tag_id;
DROP TABLE IF EXISTS lead_tags;
DROP TABLE IF EXISTS tags;
DROP TRIGGER IF EXISTS trg_tasks_updated_at ON tasks;
DROP INDEX IF EXISTS idx_tasks_lead_id;
DROP INDEX IF EXISTS idx_tasks_assigned_status_due;
DROP TABLE IF EXISTS tasks;

DROP INDEX IF EXISTS idx_leads_not_archived;
DROP INDEX IF EXISTS idx_leads_sla_due;
DROP INDEX IF EXISTS idx_leads_temperature;
DROP INDEX IF EXISTS idx_leads_score;

ALTER TABLE leads
  DROP COLUMN IF EXISTS is_archived,
  DROP COLUMN IF EXISTS merged_at,
  DROP COLUMN IF EXISTS merge_snapshot,
  DROP COLUMN IF EXISTS merged_into_id,
  DROP COLUMN IF EXISTS sla_breached,
  DROP COLUMN IF EXISTS sla_due_at,
  DROP COLUMN IF EXISTS first_contacted_at,
  DROP COLUMN IF EXISTS temperature,
  DROP COLUMN IF EXISTS score_breakdown,
  DROP COLUMN IF EXISTS score;

ALTER TABLE workspace_settings
  DROP COLUMN IF EXISTS scoring_weights;

ALTER TABLE sources
  DROP COLUMN IF EXISTS sla_minutes;

ALTER TABLE users
  DROP COLUMN IF EXISTS onboarding_completed;
