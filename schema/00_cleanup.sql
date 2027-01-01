-- PostgreSQL Schema for Janus Weighments System
-- Target: Supabase Postgres 15+

-- ----------------------------------------------------------------------------
-- 0. Cleanup (Reverse Dependency Order)
-- DESTRUCTIVE: drops every table and its data. Only for a new, empty database: one with records
-- takes the file in docs/migrations/ instead.
-- ----------------------------------------------------------------------------
-- pg_cron may not be installed yet on a fresh database.
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'delete-expired-sessions';
  END IF;
END;
$$;

DROP VIEW IF EXISTS public.users_view CASCADE;
DROP VIEW IF EXISTS public.manual_changes_view CASCADE;
DROP VIEW IF EXISTS public.automatic_changes_view CASCADE;
DROP VIEW IF EXISTS public.manual_weighments_view CASCADE;
DROP VIEW IF EXISTS public.automatic_weighments_view CASCADE;
DROP VIEW IF EXISTS public.manual_entries_view CASCADE;
DROP VIEW IF EXISTS public.automatic_entries_view CASCADE;
DROP VIEW IF EXISTS public.weighments_view CASCADE;
DROP VIEW IF EXISTS public.entries_view CASCADE;

DROP TABLE IF EXISTS public.manual_changes CASCADE;
DROP TABLE IF EXISTS public.automatic_changes CASCADE;
DROP TABLE IF EXISTS public.manual_weighments CASCADE;
DROP TABLE IF EXISTS public.automatic_weighments CASCADE;
DROP TABLE IF EXISTS public.manual_entries CASCADE;
DROP TABLE IF EXISTS public.automatic_entries CASCADE;
DROP TABLE IF EXISTS public.weighments CASCADE;
DROP TABLE IF EXISTS public.entries CASCADE;
DROP TABLE IF EXISTS public.support_requests CASCADE;
DROP TABLE IF EXISTS public.sessions CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.centers CASCADE;
DROP TABLE IF EXISTS public.factories CASCADE;
-- The old migration ledger: the schema no longer has it, but databases built before still do.
DROP TABLE IF EXISTS public.schema_migrations CASCADE;

-- By name, whatever the arguments, so an older version can't stay beside the new one.
DO $$
DECLARE
  v_function regprocedure;
BEGIN
  FOR v_function IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname = ANY (ARRAY[
        'automatic_entry_replay', 'correct_automatic_entry_plate',
        'correct_automatic_weighment_plate', 'create_automatic_entry', 'create_factory',
        'create_manual_entry', 'create_manual_weighment', 'delete_expired_sessions',
        'demote_factory_admin', 'get_dashboard_stats', 'lock_automatic_plates',
        'lock_manual_plates', 'lock_plates', 'log_automatic_splits', 'open_manual_entry',
        'pairing_wait', 'repair_automatic_pairs', 'reset_all_sequences', 'reset_table_sequence',
        'set_created_at_from_uuidv7', 'split_automatic_weighments',
        'trigger_invalidate_sessions', 'trigger_set_change_factory',
        'trigger_set_entry_factory', 'trigger_set_timestamp',
        'trigger_weighments_auto_populate', 'uuidv7_timestamp', 'void_automatic_entry',
        'void_automatic_weighment', 'void_manual_entry', 'void_manual_weighment'
      ])
  LOOP
    -- CASCADE takes the triggers that use it
    EXECUTE format('DROP FUNCTION %s CASCADE', v_function);
  END LOOP;
END;
$$;

DROP TYPE IF EXISTS public.change_action CASCADE;
DROP TYPE IF EXISTS public.entry_type CASCADE;
DROP TYPE IF EXISTS public.weighment_type CASCADE;
DROP TYPE IF EXISTS public.role_enum CASCADE;

