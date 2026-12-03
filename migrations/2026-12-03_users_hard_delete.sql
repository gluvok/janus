-- Drops soft delete on users (users.deleted_at) and adds users_view, for a database that already
-- holds data. Users are hard-deleted by the app, so the column only hid rows.
-- Users that were soft-deleted are handled first, so none comes back as an active account:
--   - those no record references are deleted (their sessions go with them);
--   - the rest are kept for history but locked: their password hash becomes LOCKED_PASSWORD_HASH
--     (scripts/migrate-gluvok/transform.ts), a hash of a random secret that was thrown away, so
--     nobody can sign in. Their usernames stay taken.
-- users_view lists each user with is_linked: whether a manual entry, changelog or support request
-- references the account, so it can't be deleted. The users table reads it.
-- Run it in the Supabase SQL editor before the app deploy that stops reading deleted_at.
-- The trigger and view definitions below are copies of schema/06_triggers.sql and
-- schema/05_views.sql.

BEGIN;

DELETE FROM public.users u
WHERE u.deleted_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.manual_entries e WHERE e.creator_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.automatic_changelogs l WHERE l.actor_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.manual_changelogs l WHERE l.actor_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.support_requests s WHERE s.created_by = u.id);

-- The password change also clears their sessions, through trg_invalidate_sessions.
UPDATE public.users
SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$EOiaJ3eSReZTkdLZGNg+tw$9t72VlFnNOzyfq6wapqZHoL747wT5lDhGQWAar3kJNY'
WHERE deleted_at IS NOT NULL;

-- The trigger names deleted_at, so it is recreated without it before the column goes.
CREATE OR REPLACE FUNCTION trigger_invalidate_sessions()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.password_hash <> OLD.password_hash
     OR NEW.username <> OLD.username
     OR NEW.role <> OLD.role THEN
    DELETE FROM public.sessions WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_invalidate_sessions ON public.users;
CREATE TRIGGER trg_invalidate_sessions
  AFTER UPDATE OF password_hash, username, role ON users
  FOR EACH ROW EXECUTE FUNCTION trigger_invalidate_sessions();

ALTER TABLE public.users DROP COLUMN deleted_at;

-- Users with is_linked: true when another record references the user through an ON DELETE
-- RESTRICT key (a manual entry they created, a changelog they wrote, or a support request), so
-- the account can't be deleted. The users table reads this so it can explain that up front
-- instead of sending a delete the database refuses.
CREATE OR REPLACE VIEW users_view WITH (security_invoker = true) AS
SELECT
  u.id,
  u.factory_id,
  u.username,
  u.name,
  u.role,
  u.created_at,
  u.updated_at,
  (
    EXISTS (SELECT 1 FROM public.manual_entries e WHERE e.creator_id = u.id)
    OR EXISTS (SELECT 1 FROM public.automatic_changelogs l WHERE l.actor_id = u.id)
    OR EXISTS (SELECT 1 FROM public.manual_changelogs l WHERE l.actor_id = u.id)
    OR EXISTS (SELECT 1 FROM public.support_requests s WHERE s.created_by = u.id)
  ) AS is_linked
FROM public.users u;

-- New views pick up the default grants again; keep it server-only like the rest.
REVOKE ALL ON public.users_view FROM anon, authenticated;

COMMIT;
