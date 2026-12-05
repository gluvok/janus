-- Stops new tables, sequences and functions from being reachable by anon or authenticated.
-- Supabase grants those roles access to every new object in public by default; the existing
-- objects were revoked by hand, but each later migration had to remember to do it too.
-- Run it in the Supabase SQL editor after 2026-12-06_01_migration_ledger.sql.
-- The statements are a copy of schema/08_rls.sql.

BEGIN;

INSERT INTO public.schema_migrations (name) VALUES ('2026-12-06_02_default_privileges');

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

COMMIT;
