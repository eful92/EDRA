-- Admin set PIN langsung untuk user. PIC warehouse biasa pakai PIN 3-6 digit.
CREATE OR REPLACE FUNCTION admin_set_user_pin(p_user_id uuid, p_new_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang bisa reset PIN';
  END IF;
  IF p_new_pin IS NULL OR length(p_new_pin) < 3 THEN
    RAISE EXCEPTION 'PIN minimal 3 karakter';
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(p_new_pin, gen_salt('bf'))
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User tidak ditemukan';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION admin_set_user_pin(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_set_user_pin(uuid, text) TO authenticated;

COMMENT ON FUNCTION admin_set_user_pin IS
  'Admin set PIN user tanpa harus kirim email. Dipakai untuk PIC warehouse yang jarang buka email.';
