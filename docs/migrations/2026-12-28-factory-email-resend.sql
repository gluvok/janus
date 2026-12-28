-- ----------------------------------------------------------------------------
-- Migration: Factory email column + create_factory p_email parameter
-- Date: 2026-12-28
-- Apply in Supabase SQL Editor. Safe to re-run (idempotent).
-- ----------------------------------------------------------------------------

ALTER TABLE public.factories
  ADD COLUMN IF NOT EXISTS email TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_factories_email'
      AND conrelid = 'public.factories'::regclass
  ) THEN
    ALTER TABLE public.factories
      ADD CONSTRAINT chk_factories_email CHECK (
        email IS NULL OR (
          email = lower(btrim(email))
          AND length(email) <= 254
          AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
        )
      );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_factories_email_unique
  ON public.factories (lower(email))
  WHERE email IS NOT NULL;

DROP FUNCTION IF EXISTS public.create_factory(text, text, text, text, text, jsonb);

CREATE OR REPLACE FUNCTION public.create_factory(
  p_name text,
  p_api_key_hash text,
  p_admin_username text,
  p_admin_name text,
  p_admin_password_hash text,
  p_centers jsonb,
  p_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_factory_id int;
BEGIN
  INSERT INTO public.factories (name, email, api_key_hash)
  VALUES (p_name, NULLIF(lower(btrim(p_email)), ''), p_api_key_hash)
  RETURNING id INTO v_factory_id;

  INSERT INTO public.users (factory_id, username, name, role, password_hash)
  VALUES (v_factory_id, p_admin_username, p_admin_name, 'admin'::role_enum, p_admin_password_hash);

  INSERT INTO public.centers (factory_id, name, api_key_hash)
  SELECT v_factory_id, c.name, c.api_key_hash
  FROM jsonb_to_recordset(p_centers) AS c(name text, api_key_hash text);

  RETURN jsonb_build_object('id', v_factory_id, 'name', p_name);
END;
$$;

REVOKE ALL ON FUNCTION public.create_factory(text, text, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_factory(text, text, text, text, text, jsonb, text) TO service_role;

NOTIFY pgrst, 'reload schema';
