-- CRITICAL: Supabase Auth GoLang SDK scan text columns sebagai non-nullable string.
-- NULL di confirmation_token, recovery_token, email_change dll bikin login crash:
-- "error finding user: Scan error: converting NULL to string is unsupported"
--
-- Fix: user hasil admin_create_user HARUS insert empty string '' bukan NULL.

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
  v_email text;
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Hanya admin yang bisa tambah user'; END IF;
  IF p_email IS NULL OR p_email !~ '^[^@]+@[^@]+\.[^@]+$' THEN RAISE EXCEPTION 'Email tidak valid'; END IF;
  IF p_password IS NULL OR length(p_password) < 3 THEN RAISE EXCEPTION 'Password minimal 3 karakter'; END IF;
  IF p_full_name IS NULL OR length(trim(p_full_name)) < 2 THEN RAISE EXCEPTION 'Nama lengkap minimal 2 karakter'; END IF;
  IF p_role NOT IN ('PIC','SPV','MANAGER','ADMIN') THEN RAISE EXCEPTION 'Role harus PIC/SPV/MANAGER/ADMIN'; END IF;

  v_email := lower(trim(p_email));

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN RAISE EXCEPTION 'Email sudah terdaftar'; END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE lower(trim(full_name)) = lower(trim(p_full_name))) THEN
    RAISE EXCEPTION 'Nama sudah terdaftar, pakai nama lain';
  END IF;

  v_uid := gen_random_uuid();

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, is_sso_user,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) VALUES (
    v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    v_email, crypt(p_password, gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, false, false,
    '', '', '', '', '', '', '', ''
  );

  INSERT INTO auth.identities (
    id, user_id, provider_id, provider, identity_data,
    last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), v_uid, v_uid::text, 'email',
    jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    now(), now(), now()
  );

  INSERT INTO profiles (id, username, full_name, role, warehouse_id, is_active)
  VALUES (v_uid, nullif(trim(p_username), ''), trim(p_full_name), p_role::role_t, p_warehouse_id, true);

  RETURN v_uid;
END;
$$;

-- Backfill: user existing dengan NULL token diperbaiki
UPDATE auth.users
SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  reauthentication_token = COALESCE(reauthentication_token, '')
WHERE confirmation_token IS NULL
   OR recovery_token IS NULL
   OR email_change_token_new IS NULL
   OR email_change IS NULL
   OR phone_change IS NULL
   OR phone_change_token IS NULL
   OR email_change_token_current IS NULL
   OR reauthentication_token IS NULL;
