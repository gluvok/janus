-- Drops two unique constraints and one index that nothing uses, for a database that already
-- holds data. id is already the primary key of centers and users, and no foreign key references
-- (id, factory_id); no query filters or sorts sessions by expires_at. No data changes.
-- Run it in the Supabase SQL editor. It can run before or after the app deploy.

BEGIN;

ALTER TABLE public.centers DROP CONSTRAINT IF EXISTS uq_centers_id_factory;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS uq_users_id_factory;
DROP INDEX IF EXISTS public.idx_sessions_expires_at;

COMMIT;
