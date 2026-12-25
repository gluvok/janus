-- Total DATA reset for Janus/Mesto (keeps schema, RLS, functions, views, types, and pg_cron extension).
-- DESTRUCTIVE: unschedules ALL pg_cron jobs, deletes cron.job_run_details, truncates every
-- non-extension table in public, and resets every non-extension sequence in public to its start_value.
--
-- Use this in the Supabase SQL Editor when you also want all pg_cron jobs/history wiped
-- (or dynamic TRUNCATE across arbitrary tables/sequences). Images live in Cloudflare R2 and
-- are wiped by:
--   pnpm run reset --confirm=<project>.supabase.co --confirm-r2=<bucket>
--
-- To re-enable the hourly expired-session cleanup job afterward, run schema/09_jobs.sql.

BEGIN;

-- 1. Unschedule ALL pg_cron jobs and clear run history (leave the pg_cron extension installed).
DO $$
DECLARE
  v_job_ids bigint[];
  v_job_id bigint;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    SELECT array_agg(jobid) INTO v_job_ids FROM cron.job;
    IF v_job_ids IS NOT NULL THEN
      FOREACH v_job_id IN ARRAY v_job_ids LOOP
        PERFORM cron.unschedule(v_job_id);
      END LOOP;
    END IF;
  END IF;

  IF to_regclass('cron.job_run_details') IS NOT NULL THEN
    DELETE FROM cron.job_run_details;
  END IF;
END;
$$;

-- 2. Dynamically truncate every non-extension regular/partitioned table in public.
--    CASCADE satisfies foreign keys across the truncated set without firing row triggers.
DO $$
DECLARE
  v_tables text;
BEGIN
  SELECT string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY c.relname)
  INTO v_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND NOT EXISTS (
      SELECT 1
      FROM pg_depend d
      WHERE d.classid = 'pg_class'::regclass
        AND d.objid = c.oid
        AND d.deptype = 'e'
    );

  IF v_tables IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || v_tables || ' RESTART IDENTITY CASCADE';
  END IF;
END;
$$;

-- 3. Reset every non-extension sequence in public (catches standalone sequences too).
DO $$
DECLARE
  v_seq record;
BEGIN
  FOR v_seq IN
    SELECT s.schemaname, s.sequencename, s.start_value
    FROM pg_sequences s
    JOIN pg_class c ON c.relname = s.sequencename
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = s.schemaname
    WHERE s.schemaname = 'public'
      AND c.relkind = 'S'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_depend d
        WHERE d.classid = 'pg_class'::regclass
          AND d.objid = c.oid
          AND d.deptype = 'e'
      )
    ORDER BY s.sequencename
  LOOP
    PERFORM setval(
      format('%I.%I', v_seq.schemaname, v_seq.sequencename),
      v_seq.start_value,
      false
    );
  END LOOP;
END;
$$;

COMMIT;
