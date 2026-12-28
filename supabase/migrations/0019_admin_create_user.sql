-- Admin buat user baru tanpa email confirmation dan tanpa logout session admin
CREATE OR REPLACE FUNCTION admin_create_user(
  p_email text,
  p_password text,
  p_full_name text,
  p_username text,
  p_role text,
  p_warehouse_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_uid uuid;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang bisa tambah user';
  END IF;
  IF p_email IS NULL OR p_email !~ '^[^@]+@[^@]+\.[^@]+$' THEN
    RAISE EXCEPTION 'Email tidak valid';
  END IF;
  IF p_password IS NULL OR length(p_password) < 3 THEN
    RAISE EXCEPTION 'Password minimal 3 karakter';
  END IF;
  IF p_full_name IS NULL OR length(trim(p_full_name)) < 2 THEN
    RAISE EXCEPTION 'Nama lengkap minimal 2 karakter';
  END IF;
  IF p_role NOT IN ('PIC','SPV','MANAGER','ADMIN') THEN
    RAISE EXCEPTION 'Role harus PIC/SPV/MANAGER/ADMIN';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE email = lower(trim(p_email))) THEN
    RAISE EXCEPTION 'Email sudah terdaftar';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE lower(trim(full_name)) = lower(trim(p_full_name))) THEN
    RAISE EXCEPTION 'Nama sudah terdaftar, pakai nama lain atau tambah pembeda';
  END IF;

  v_uid := gen_random_uuid();

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, is_sso_user
  ) VALUES (
    v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    lower(trim(p_email)), crypt(p_password, gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, false, false
  );

  -- Cast role text ke custom enum role_t
  INSERT INTO profiles (id, username, full_name, role, warehouse_id, is_active)
  VALUES (v_uid, nullif(trim(p_username), ''), trim(p_full_name), p_role::role_t, p_warehouse_id, true);

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION admin_create_user(text, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_create_user(text, text, text, text, text, uuid) TO authenticated;
