-- FILE: server/migrations/002_notifications_and_followup.sql
-- PURPOSE (plain English): Adds the notifications table for in-app alerts and adds a follow-up due date column to leads so reps get reminded on due leads.
-- TECHNICAL NOTES: Run via `node-pg-migrate up`. Includes `-- Down Migration` for clean rollback.

-- Up Migration
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_leads_follow_up_at
  ON leads (follow_up_at)
  WHERE follow_up_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(64) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body TEXT,
  lead_id UUID REFERENCES leads(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created
  ON notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_lead_type
  ON notifications (lead_id, type, created_at DESC);

-- Down Migration
DROP INDEX IF EXISTS idx_notifications_lead_type;
DROP INDEX IF EXISTS idx_notifications_user_read_created;
DROP TABLE IF EXISTS notifications;

DROP INDEX IF EXISTS idx_leads_follow_up_at;
ALTER TABLE leads
  DROP COLUMN IF EXISTS follow_up_at;
