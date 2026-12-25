-- ----------------------------------------------------------------------------
-- 9. Scheduled Jobs (pg_cron)
-- ----------------------------------------------------------------------------
-- Hourly; scheduling by name replaces an existing job of that name.
SELECT cron.schedule(
  'delete-expired-sessions',
  '0 * * * *',
  'SELECT public.delete_expired_sessions()'
);

-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
