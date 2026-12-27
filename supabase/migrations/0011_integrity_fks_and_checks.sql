-- EDRA integrity hardening — FK constraints yang hilang + CHECK untuk kualitas data
-- Semua ini idempoten (IF NOT EXISTS / guard block)

-- 1. form_access.template_code → report_templates.code
-- Saat template di-delete, akses otomatis ikut terhapus (CASCADE)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname='form_access_template_code_fkey'
  ) THEN
    ALTER TABLE form_access
      ADD CONSTRAINT form_access_template_code_fkey
      FOREIGN KEY (template_code) REFERENCES report_templates(code) ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 2. reports.template_code → report_templates.code
-- Report history harus terpelihara — RESTRICT: template tidak bisa dihapus kalau masih punya reports
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname='reports_template_code_fkey'
  ) THEN
    ALTER TABLE reports
      ADD CONSTRAINT reports_template_code_fkey
      FOREIGN KEY (template_code) REFERENCES report_templates(code) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. menu_items.template_code → report_templates.code
-- Boleh NULL (menu non-form), kalau template dihapus, item kehilangan link saja
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname='menu_items_template_code_fkey'
  ) THEN
    ALTER TABLE menu_items
      ADD CONSTRAINT menu_items_template_code_fkey
      FOREIGN KEY (template_code) REFERENCES report_templates(code) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. CHECK length untuk nama & code template biar tidak ada "Hh" / "Uu"
-- NOT VALID — hanya enforce untuk insert/update baru, biarkan existing junk (akan di-clean manual)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='report_templates_code_min_length') THEN
    ALTER TABLE report_templates ADD CONSTRAINT report_templates_code_min_length CHECK (length(code) >= 3) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='report_templates_name_min_length') THEN
    ALTER TABLE report_templates ADD CONSTRAINT report_templates_name_min_length CHECK (length(trim(name)) >= 3) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='report_templates_code_format') THEN
    ALTER TABLE report_templates ADD CONSTRAINT report_templates_code_format CHECK (code ~ '^[a-z0-9_]+$') NOT VALID;
  END IF;
END $$;

-- 5. CHECK untuk field_key format (konsisten dengan template.code: lowercase snake_case)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='template_fields_field_key_format') THEN
    ALTER TABLE template_fields ADD CONSTRAINT template_fields_field_key_format CHECK (field_key ~ '^[a-z][a-z0-9_]*$') NOT VALID;
  END IF;
END $$;

-- 6. Index untuk query sidebar dinamis (filter is_active + sort group_name)
CREATE INDEX IF NOT EXISTS idx_report_templates_active_group ON report_templates(is_active, group_name, name) WHERE is_active = true;

-- 7. Index untuk form_access per user (dipakai Shell.tsx load menu PIC)
CREATE INDEX IF NOT EXISTS idx_form_access_user_view ON form_access(user_id, can_view) WHERE can_view = true;

-- 8. Index untuk reports.template_code (query by template sering terjadi)
CREATE INDEX IF NOT EXISTS idx_reports_template_code ON reports(template_code);
CREATE INDEX IF NOT EXISTS idx_reports_created_by ON reports(created_by);
