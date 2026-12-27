-- Master Categories — registry kategori master yang bisa di-CRUD admin.
-- Setiap kategori bisa dua mode storage:
-- - supabase: data di-store di table master_options (default, legacy)
-- - spreadsheet: data di-fetch dari Google Sheet via gviz (auto-sync,
--   zero maintenance, portable)

CREATE TABLE IF NOT EXISTS master_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (name ~ '^[a-z][a-z0-9_]{1,30}$'),  -- slug lowercase snake_case
  label text NOT NULL CHECK (length(trim(label)) >= 2),
  description text,
  storage_mode text NOT NULL DEFAULT 'supabase' CHECK (storage_mode IN ('supabase','spreadsheet')),
  -- Spreadsheet config (NULL kalau mode supabase)
  sheet_url text,
  sheet_tab text DEFAULT 'Sheet1',
  sheet_label_col text DEFAULT 'label',   -- nama kolom yang jadi label pilihan
  sheet_value_col text DEFAULT 'value',   -- nama kolom yang jadi value
  sheet_cache_minutes integer NOT NULL DEFAULT 15 CHECK (sheet_cache_minutes BETWEEN 1 AND 1440),
  is_active boolean NOT NULL DEFAULT true,
  icon text,                              -- icon key (opsional, dari IconPicker)
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_cat_active ON master_categories(is_active) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_master_cat_mode ON master_categories(storage_mode);

CREATE OR REPLACE FUNCTION tg_master_cat_updated() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS master_cat_updated ON master_categories;
CREATE TRIGGER master_cat_updated BEFORE UPDATE ON master_categories
  FOR EACH ROW EXECUTE FUNCTION tg_master_cat_updated();

ALTER TABLE master_categories ENABLE ROW LEVEL SECURITY;

-- Admin CRUD, semua authenticated user read (karena dipakai di form sebagai pilihan)
DROP POLICY IF EXISTS "mc_admin_all" ON master_categories;
CREATE POLICY "mc_admin_all" ON master_categories FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "mc_read_all" ON master_categories;
CREATE POLICY "mc_read_all" ON master_categories FOR SELECT TO authenticated USING (true);

-- Seed 11 existing hardcoded categories ke registry (idempotent via ON CONFLICT)
INSERT INTO master_categories (name, label, storage_mode, icon)
VALUES
  ('ekspedisi',      'Ekspedisi',       'supabase', 'truck'),
  ('plant',          'Plant',           'supabase', 'factory'),
  ('kendaraan',      'Kendaraan',       'supabase', 'truck'),
  ('keterangan',     'Keterangan Muat', 'supabase', 'clipboard'),
  ('severity',       'Tingkat Severity','supabase', 'alert'),
  ('lokasi_penyok',  'Lokasi Penyok',   'supabase', 'map'),
  ('kategori_cuci',  'Kategori Cuci',   'supabase', 'droplet'),
  ('kotor',          'Jenis Kotor',     'supabase', 'droplet'),
  ('hasil_cuci',     'Hasil Cuci',      'supabase', 'check'),
  ('ot_kategori',    'Kategori OT',     'supabase', 'timer'),
  ('checker',        'Checker',         'supabase', 'user')
ON CONFLICT (name) DO NOTHING;
