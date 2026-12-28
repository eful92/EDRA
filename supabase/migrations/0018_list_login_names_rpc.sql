-- Replace v_login_profiles view dengan RPC
-- View SECURITY DEFINER flagged ERROR oleh Supabase linter — RPC lebih eksplisit & aman
DROP VIEW IF EXISTS v_login_profiles;

CREATE OR REPLACE FUNCTION list_login_names()
RETURNS TABLE(id uuid, full_name text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, full_name
  FROM profiles
  WHERE full_name IS NOT NULL
    AND length(trim(full_name)) > 0
    AND is_active IS NOT FALSE
  ORDER BY full_name;
$$;

REVOKE ALL ON FUNCTION list_login_names() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION list_login_names() TO anon, authenticated;

COMMENT ON FUNCTION list_login_names IS
  'List nama user aktif untuk dropdown login "Pilih Nama". Public (anon) karena dipakai sebelum auth.';
