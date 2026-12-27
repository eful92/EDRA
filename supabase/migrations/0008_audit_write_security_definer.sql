-- audit_write() harus SECURITY DEFINER karena menulis ke audit_logs yang RLS-ON tanpa policy INSERT.
-- Tanpa ini, user non-admin (termasuk ADMIN via web biasa) tidak bisa INSERT/UPDATE/DELETE tabel yang punya trigger audit.
CREATE OR REPLACE FUNCTION public.audit_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  uid uuid := auth.uid();
  entity_id_val text;
  row_json jsonb;
BEGIN
  IF tg_op = 'DELETE' THEN
    row_json := to_jsonb(OLD);
  ELSE
    row_json := to_jsonb(NEW);
  END IF;
  IF row_json ? 'id' THEN
    entity_id_val := row_json ->> 'id';
  ELSIF row_json ? 'user_id' AND row_json ? 'template_code' THEN
    entity_id_val := (row_json ->> 'user_id') || ':' || (row_json ->> 'template_code');
  ELSIF row_json ? 'user_id' THEN
    entity_id_val := row_json ->> 'user_id';
  ELSE
    entity_id_val := 'na';
  END IF;
  INSERT INTO audit_logs(user_id, action, entity, entity_id, before_json, after_json)
  VALUES (uid, tg_op, tg_table_name, entity_id_val,
    CASE WHEN tg_op IN ('UPDATE','DELETE') THEN to_jsonb(OLD) END,
    CASE WHEN tg_op IN ('INSERT','UPDATE') THEN to_jsonb(NEW) END);
  RETURN CASE WHEN tg_op = 'DELETE' THEN OLD ELSE NEW END;
END;
$function$;

-- Admin & Manager boleh baca audit_logs (view-only)
DROP POLICY IF EXISTS admin_read_audit ON audit_logs;
CREATE POLICY admin_read_audit ON audit_logs FOR SELECT USING (is_admin() OR is_manager());
