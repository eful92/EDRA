-- Modul Automated Reporting — scheduled digest/rekap otomatis
-- Config disimpan di sini; eksekusi di GAS time-driven trigger yang poll
-- tabel ini setiap 5 menit dan jalankan yang due.

CREATE TABLE IF NOT EXISTS scheduled_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  description text,

  -- Scope laporan apa yang di-rekap
  template_codes text[] NOT NULL DEFAULT '{}',   -- kosong = semua template
  period text NOT NULL DEFAULT 'daily' CHECK (period IN ('daily','weekly','monthly')),

  -- Schedule — cron-like sederhana
  cron_hour integer NOT NULL DEFAULT 8 CHECK (cron_hour BETWEEN 0 AND 23),
  cron_minute integer NOT NULL DEFAULT 0 CHECK (cron_minute BETWEEN 0 AND 59),
  cron_dow integer CHECK (cron_dow BETWEEN 0 AND 6),    -- NULL = tiap hari; 0=Minggu..6=Sabtu (weekly)
  cron_dom integer CHECK (cron_dom BETWEEN 1 AND 28),   -- NULL = akhir bulan; 1-28 safe (monthly)

  -- Delivery
  recipients text[] NOT NULL DEFAULT '{}',       -- email addresses
  format text NOT NULL DEFAULT 'html' CHECK (format IN ('html','csv','both')),
  include_charts boolean NOT NULL DEFAULT false, -- chart as PNG via GAS Charts service
  include_photos boolean NOT NULL DEFAULT false, -- lampirkan thumbnail foto

  -- State
  is_active boolean NOT NULL DEFAULT true,
  last_run_at timestamp with time zone,
  last_run_status text,                          -- 'success' / 'error:<msg>'
  next_run_at timestamp with time zone,

  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sched_reports_owner ON scheduled_reports(owner_id);
CREATE INDEX IF NOT EXISTS idx_sched_reports_next_run ON scheduled_reports(next_run_at) WHERE is_active;

-- Trigger updated_at
CREATE OR REPLACE FUNCTION tg_scheduled_reports_updated() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS scheduled_reports_updated ON scheduled_reports;
CREATE TRIGGER scheduled_reports_updated BEFORE UPDATE ON scheduled_reports
  FOR EACH ROW EXECUTE FUNCTION tg_scheduled_reports_updated();

-- RLS: owner-only CRUD; ADMIN full access
ALTER TABLE scheduled_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sched_owner_all" ON scheduled_reports;
CREATE POLICY "sched_owner_all" ON scheduled_reports FOR ALL TO authenticated
  USING (owner_id = auth.uid() OR is_admin())
  WITH CHECK (owner_id = auth.uid() OR is_admin());

-- Log eksekusi untuk audit
CREATE TABLE IF NOT EXISTS scheduled_report_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES scheduled_reports(id) ON DELETE CASCADE,
  run_at timestamp with time zone NOT NULL DEFAULT now(),
  status text NOT NULL,                          -- 'success' | 'error' | 'skipped'
  message text,
  rows_counted integer,
  recipients_sent text[],
  duration_ms integer
);

CREATE INDEX IF NOT EXISTS idx_sched_runs_schedule ON scheduled_report_runs(schedule_id, run_at DESC);

ALTER TABLE scheduled_report_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sched_runs_read" ON scheduled_report_runs;
CREATE POLICY "sched_runs_read" ON scheduled_report_runs FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM scheduled_reports sr WHERE sr.id = scheduled_report_runs.schedule_id AND (sr.owner_id = auth.uid() OR is_admin()))
);
