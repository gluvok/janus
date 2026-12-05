-- Adds create_factory, which onboards a factory, its first admin user and its centers in one
-- transaction. The onboarding route made three separate inserts and deleted a half-made factory
-- by hand when a later one failed. No data changes.
-- Run it in the Supabase SQL editor after 2026-12-06_03_plate_correction_locks.sql and before the
-- app deploy: the new route calls create_factory, so onboarding fails until it exists.
-- The function definition below is a copy of schema/07_functions.sql.

BEGIN;

INSERT INTO public.schema_migrations (name) VALUES ('2026-12-06_04_create_factory_rpc');

-- Onboards a factory with its first admin user and its centers in one transaction, so a failed
-- insert leaves nothing behind. The caller hashes every key and the password; p_centers is a
-- JSON array of {name, api_key_hash}. Returns the factory's id and name.
CREATE OR REPLACE FUNCTION create_factory(
  p_name text,
  p_api_key_hash text,
  p_admin_username text,
  p_admin_name text,
  p_admin_password_hash text,
  p_centers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_factory_id int;
BEGIN
  INSERT INTO public.factories (name, api_key_hash)
  VALUES (p_name, p_api_key_hash)
  RETURNING id INTO v_factory_id;

  INSERT INTO public.users (factory_id, username, name, role, password_hash)
  VALUES (v_factory_id, p_admin_username, p_admin_name, 'admin'::role_enum, p_admin_password_hash);

  INSERT INTO public.centers (factory_id, name, api_key_hash)
  SELECT v_factory_id, c.name, c.api_key_hash
  FROM jsonb_to_recordset(p_centers) AS c(name text, api_key_hash text);

  RETURN jsonb_build_object('id', v_factory_id, 'name', p_name);
END;
$$;

REVOKE ALL ON FUNCTION public.create_factory(text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_factory(text, text, text, text, text, jsonb) TO service_role;

COMMIT;
