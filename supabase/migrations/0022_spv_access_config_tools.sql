-- SPV sekarang punya akses ke konfigurasi tools (master data, user tim, template)
-- yang sebelumnya admin-only. Rationale: SPV di lapangan perlu update opsi
-- master, set PIN tim PIC-nya, lihat template — tidak perlu nunggu admin.

CREATE OR REPLACE FUNCTION admin_set_user_pin(p_user_id uuid, p_new_pin text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, extensions AS $$
BEGIN
  IF NOT (is_admin() OR is_spv()) THEN
    RAISE EXCEPTION 'Hanya admin atau SPV yang bisa reset PIN';
  END IF;
  IF p_new_pin IS NULL OR length(p_new_pin) < 3 THEN
    RAISE EXCEPTION 'PIN minimal 3 karakter';
  END IF;
  UPDATE auth.users
  SET encrypted_password = crypt(p_new_pin, gen_salt('bf'))
  WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'User tidak ditemukan'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_create_user(
  p_email text, p_password text, p_full_name text,
  p_username text, p_role text, p_warehouse_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, extensions AS $$
DECLARE v_uid uuid; v_email text;
BEGIN
  IF NOT (is_admin() OR is_spv()) THEN RAISE EXCEPTION 'Hanya admin atau SPV yang bisa tambah user'; END IF;
  IF p_role IN ('ADMIN','MANAGER') AND NOT is_admin() THEN
    RAISE EXCEPTION 'Role ADMIN/MANAGER hanya bisa dibuat oleh admin';
  END IF;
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
