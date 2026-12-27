-- Integrations hub — kelola koneksi external service (Drive, Calendar,
-- Webhook, WhatsApp, SMTP, dll) via UI admin, tidak perlu edit env lagi.

CREATE TABLE IF NOT EXISTS integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN (
    'google_drive',      -- OAuth token + folder root ID
    'google_calendar',   -- OAuth token + calendar ID
    'google_sheets',     -- OAuth token (opsional, default: public gviz)
    'webhook',           -- Slack/Discord/Telegram generic webhook
    'whatsapp',          -- WhatsApp Business API token
    'smtp',              -- Custom SMTP override
    'gas',               -- GAS Web App URL + health
    'wms_qad'            -- QAD API connector (future)
  )),
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  description text,
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT false,
  last_tested_at timestamp with time zone,
  last_test_status text,         -- 'success' | 'error:<message>' | NULL
  last_test_detail jsonb,        -- misc info: response headers, rate limit, dll
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_integrations_kind ON integrations(kind);
CREATE INDEX IF NOT EXISTS idx_integrations_active ON integrations(is_active) WHERE is_active;

CREATE OR REPLACE FUNCTION tg_integrations_updated() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS integrations_updated ON integrations;
CREATE TRIGGER integrations_updated BEFORE UPDATE ON integrations
  FOR EACH ROW EXECUTE FUNCTION tg_integrations_updated();

ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;

-- Admin-only CRUD. SPV/Manager read-only kalau butuh untuk dashboard.
DROP POLICY IF EXISTS "integrations_admin_all" ON integrations;
CREATE POLICY "integrations_admin_all" ON integrations FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "integrations_spv_read" ON integrations;
CREATE POLICY "integrations_spv_read" ON integrations FOR SELECT TO authenticated USING (is_spv());

-- Log test attempts untuk troubleshooting
CREATE TABLE IF NOT EXISTS integration_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  tested_at timestamp with time zone NOT NULL DEFAULT now(),
  tested_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  status text NOT NULL,            -- 'success' | 'error' | 'timeout'
  duration_ms integer,
  error_message text,
  response_meta jsonb
);

CREATE INDEX IF NOT EXISTS idx_int_tests_int ON integration_tests(integration_id, tested_at DESC);

ALTER TABLE integration_tests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "int_tests_admin_all" ON integration_tests;
CREATE POLICY "int_tests_admin_all" ON integration_tests FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());
