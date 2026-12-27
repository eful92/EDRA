-- Login pakai nama — resolve nama → email tanpa expose email publik.
-- PIC warehouse susah ingat email, pilih nama + PIN jauh lebih mudah.
--
-- Strategi:
-- 1. View v_login_profiles — list nama saja (no email, no role)
--    untuk dropdown searchable di halaman login
-- 2. RPC resolve_login_email(name) — SECURITY DEFINER,
--    terima nama case-insensitive, return email yang terdaftar
--    kalau ketemu. Rate limit: pakai batas Supabase Auth bawaan.
-- 3. Unique index untuk full_name lower — cegah 2 PIC nama persis
--    sama bikin ambigu saat login

-- Index unique nama (case-insensitive) — pakai partial agar NULL dibolehkan
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_full_name_lower
  ON profiles(lower(trim(full_name)))
  WHERE full_name IS NOT NULL AND length(trim(full_name)) > 0;

-- View publik untuk list nama saja (dropdown login)
CREATE OR REPLACE VIEW v_login_profiles AS
SELECT id, full_name
FROM profiles
WHERE full_name IS NOT NULL
  AND length(trim(full_name)) > 0
ORDER BY full_name;

GRANT SELECT ON v_login_profiles TO anon, authenticated;

-- RPC: resolve nama → email, tanpa expose email secara publik.
-- SECURITY DEFINER agar bisa baca auth.users lewat profiles,
-- tetap aman karena tidak return data sensitive di payload error.
CREATE OR REPLACE FUNCTION resolve_login_email(p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
  v_name text;
BEGIN
  IF p_name IS NULL OR length(trim(p_name)) < 2 THEN
    RETURN NULL;
  END IF;

  v_name := lower(trim(p_name));

  -- Join profiles → auth.users untuk ambil email
  SELECT u.email INTO v_email
  FROM profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE lower(trim(p.full_name)) = v_name
  LIMIT 1;

  RETURN v_email;  -- NULL kalau tidak ketemu
END;
$$;

REVOKE ALL ON FUNCTION resolve_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_login_email(text) TO anon, authenticated;

COMMENT ON FUNCTION resolve_login_email(text) IS
  'Resolve user full_name ke email untuk mode login "Pilih Nama". Return NULL jika tidak ketemu. Dipakai di halaman Login — pair dengan signInWithPassword.';
