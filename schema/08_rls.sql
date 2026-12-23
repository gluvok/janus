-- ----------------------------------------------------------------------------
-- 8. Row Level Security (Deny-All for anon/authenticated; server uses service_role)
-- ----------------------------------------------------------------------------
ALTER TABLE public.factories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automatic_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automatic_weighments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_weighments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automatic_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_changes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- Objects created later (by SQL run as postgres) get no grants for anon or authenticated.
-- Postgres still lets PUBLIC execute every new function, and a per-schema default can't remove
-- that, so each function must REVOKE from PUBLIC itself, as 07_functions.sql does.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
