-- Fix audit_write() agar jalan di tabel tanpa kolom 'id' (seperti form_access dengan composite PK)
CREATE OR REPLACE FUNCTION public.audit_write()
RETURNS trigger
LANGUAGE plpgsql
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
