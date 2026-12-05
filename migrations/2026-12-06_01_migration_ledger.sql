-- Adds schema_migrations, the ledger of applied migrations, for a database that already holds
-- data. From now on every migration inserts its own name first, so running one twice fails on
-- the primary key and its transaction rolls back.
-- The backfill below records the migrations already in migrations/. Delete the line for any of
-- them that has NOT been applied to this database before running this file.
-- Run it in the Supabase SQL editor first, before the other 2026-12-06 migrations.
-- The table definition is a copy of schema/03_core_tables.sql and schema/08_rls.sql.

BEGIN;

CREATE TABLE public.schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schema_migrations FROM anon, authenticated;

INSERT INTO public.schema_migrations (name) VALUES
  ('2026-12-01_changelog_views'),
  ('2026-12-01_drop_unused_constraints'),
  ('2026-12-01_entry_weighment_column'),
  ('2026-12-02_changelog_vehicle_number'),
  ('2026-12-02_entry_weights_and_write_guards'),
  ('2026-12-03_api_key_hash'),
  ('2026-12-03_changelog_entry_details'),
  ('2026-12-03_dashboard_net_weight'),
  ('2026-12-03_users_hard_delete'),
  ('2026-12-06_01_migration_ledger');

COMMIT;
