-- Modul Dynamic Spreadsheet-to-Dashboard (zero coupling existing)
CREATE TABLE IF NOT EXISTS sheet_dashboards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null check (length(trim(name)) >= 2),
  description text,
  source_url text not null,
  source_sheet_id text not null,
  source_tab text not null default 'Sheet1',
  config_json jsonb not null default '{}'::jsonb,
  shared_with_roles text[] not null default '{}',
  sync_minutes integer not null default 15,
  last_synced_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);
CREATE INDEX IF NOT EXISTS idx_sheet_dashboards_owner ON sheet_dashboards(owner_id);

CREATE OR REPLACE FUNCTION tg_sheet_dashboards_updated() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sheet_dashboards_updated ON sheet_dashboards;
CREATE TRIGGER sheet_dashboards_updated BEFORE UPDATE ON sheet_dashboards
  FOR EACH ROW EXECUTE FUNCTION tg_sheet_dashboards_updated();

ALTER TABLE sheet_dashboards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sd_owner_all" ON sheet_dashboards;
CREATE POLICY "sd_owner_all" ON sheet_dashboards FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "sd_shared_read" ON sheet_dashboards;
CREATE POLICY "sd_shared_read" ON sheet_dashboards FOR SELECT TO authenticated USING (
  shared_with_roles && ARRAY[(SELECT role::text FROM profiles WHERE id = auth.uid())]
);
