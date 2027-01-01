-- PostgreSQL Schema for Janus Weighments System
-- Target: Supabase Postgres 15+

-- ----------------------------------------------------------------------------
-- 0. Cleanup (Reverse Dependency Order)
-- DESTRUCTIVE: drops every table and its data. Rebuild the database from this file after
-- every schema change.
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

DROP FUNCTION IF EXISTS public.correct_automatic_weighment_plate(int, int, text, role_enum) CASCADE;
DROP FUNCTION IF EXISTS public.correct_automatic_weighment_plate(int, int, text, role_enum, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.delete_expired_sessions() CASCADE;
DROP FUNCTION IF EXISTS public.create_factory(text, text, text, text, text, jsonb) CASCADE;
DROP FUNCTION IF EXISTS public.create_factory(text, text, text, text, text, jsonb, text) CASCADE;
DROP FUNCTION IF EXISTS public.demote_factory_admin(int, int) CASCADE;
DROP FUNCTION IF EXISTS public.lock_automatic_plates(int, text[]) CASCADE;
DROP FUNCTION IF EXISTS public.lock_manual_plates(int, text[]) CASCADE;
DROP FUNCTION IF EXISTS public.lock_plates(text, int, text[]) CASCADE;
DROP FUNCTION IF EXISTS public.pairing_wait(int) CASCADE;
DROP FUNCTION IF EXISTS public.open_manual_entry(int, text) CASCADE;
DROP FUNCTION IF EXISTS public.split_automatic_weighments(int[]) CASCADE;
DROP FUNCTION IF EXISTS public.log_automatic_splits(int[], int[], text, int) CASCADE;
DROP FUNCTION IF EXISTS public.repair_automatic_pairs(int, text, timestamptz, int, int[], int[]) CASCADE;
DROP FUNCTION IF EXISTS public.create_automatic_entry(int, text, numeric, text[], uuid) CASCADE;
DROP FUNCTION IF EXISTS public.automatic_entry_replay(uuid, int) CASCADE;
DROP FUNCTION IF EXISTS public.correct_automatic_entry_plate(int, int, text, role_enum) CASCADE;
DROP FUNCTION IF EXISTS public.correct_automatic_entry_plate(int, int, text, role_enum, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_weighment(int, int, text, int, int, numeric, numeric) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[]) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[], uuid) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[], uuid, int) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_entry(int, int, int, text, numeric, text[]) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_entry(int, int, int, text, numeric, text[], uuid) CASCADE;
DROP FUNCTION IF EXISTS public.void_manual_weighment(int, int) CASCADE;
DROP FUNCTION IF EXISTS public.void_manual_weighment(int, int, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.void_automatic_weighment(int, int) CASCADE;
DROP FUNCTION IF EXISTS public.void_automatic_weighment(int, int, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.void_manual_entry(int, int) CASCADE;
DROP FUNCTION IF EXISTS public.void_manual_entry(int, int, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.void_automatic_entry(int, int) CASCADE;
DROP FUNCTION IF EXISTS public.void_automatic_entry(int, int, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.get_dashboard_stats(int, timestamptz, timestamptz) CASCADE;
DROP FUNCTION IF EXISTS public.set_created_at_from_uuidv7() CASCADE;
DROP FUNCTION IF EXISTS public.uuidv7_timestamp(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.trigger_set_entry_factory() CASCADE;
DROP FUNCTION IF EXISTS public.trigger_set_change_factory() CASCADE;
DROP FUNCTION IF EXISTS public.trigger_set_timestamp() CASCADE;
DROP FUNCTION IF EXISTS public.trigger_invalidate_sessions() CASCADE;
DROP FUNCTION IF EXISTS public.trigger_weighments_auto_populate() CASCADE;
DROP FUNCTION IF EXISTS public.reset_all_sequences() CASCADE;
DROP FUNCTION IF EXISTS public.reset_table_sequence(text) CASCADE;

DROP TYPE IF EXISTS public.change_action CASCADE;
DROP TYPE IF EXISTS public.entry_type CASCADE;
DROP TYPE IF EXISTS public.weighment_type CASCADE;
DROP TYPE IF EXISTS public.role_enum CASCADE;

