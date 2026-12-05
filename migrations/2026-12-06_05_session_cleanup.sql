-- Removes expired sessions on a schedule. They were only deleted when their cookie came back,
-- so sessions that were never used again stayed forever. Enables pg_cron, restores the
-- expires_at index the hourly job needs (dropped in 2026-12-01_drop_unused_constraints.sql),
-- adds delete_expired_sessions() and schedules it hourly. Expired rows are deleted; nothing
-- else changes.
-- Run it in the Supabase SQL editor after 2026-12-06_04_create_factory_rpc.sql. No app deploy
-- depends on it.
-- The definitions below are a copy of schema/01_extensions.sql, schema/03_core_tables.sql,
-- schema/07_functions.sql and schema/10_jobs.sql.

BEGIN;

INSERT INTO public.schema_migrations (name) VALUES ('2026-12-06_05_session_cleanup');

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON public.sessions (expires_at);

-- Removes expired sessions, at most one batch per call so a backlog never holds a long lock.
-- A pg_cron job (schema/10_jobs.sql) calls it hourly; an expired session is also removed when
-- its cookie is next used.
CREATE OR REPLACE FUNCTION delete_expired_sessions()
RETURNS int
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  c_batch_size CONSTANT int := 10000;
  v_deleted int;
BEGIN
  DELETE FROM public.sessions
  WHERE id IN (
    SELECT id FROM public.sessions WHERE expires_at < now() LIMIT c_batch_size
  );
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_expired_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_expired_sessions() TO service_role;

-- Hourly; scheduling by name replaces an existing job of that name.
SELECT cron.schedule(
  'delete-expired-sessions',
  '0 * * * *',
  'SELECT public.delete_expired_sessions()'
);

COMMIT;
