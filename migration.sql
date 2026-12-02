-- ==============================================================================
-- ONE-TIME MIGRATION FOR AN EXISTING DATABASE
-- Brings a live database in line with schema.sql without touching kept data.
-- Safe to re-run: every step is guarded. Runs in one transaction; any failure
-- rolls everything back. Take a backup before running.
--
-- Removes: customers, commodities, rates, notifications, tickets, the 'base' role,
--          entries.customer_id, entries.approved_by,
--          weighments.type, weighments.rate_id, weighments.unit.
-- ==============================================================================

BEGIN;

-- 1. NOTIFICATIONS (only present if the old realtime.sql was ever applied)
DROP TRIGGER IF EXISTS trg_entries_notify ON entries;
DROP TRIGGER IF EXISTS trg_entries_soft_delete ON entries;
DROP TRIGGER IF EXISTS trg_entries_hard_delete ON entries;
DROP TRIGGER IF EXISTS trg_entries_sync ON entries;
DROP TRIGGER IF EXISTS trg_weighments_notify ON weighments;
DROP TRIGGER IF EXISTS trg_weighments_soft_delete ON weighments;
DROP TRIGGER IF EXISTS trg_weighments_hard_delete ON weighments;

DROP FUNCTION IF EXISTS entries_notify();
DROP FUNCTION IF EXISTS weighments_notify();
DROP FUNCTION IF EXISTS notifications_cleanup();
DROP FUNCTION IF EXISTS notifications_sync_entry();

DO $$
BEGIN
    IF to_regclass('realtime.messages') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "notifications_listen" ON realtime.messages';
    END IF;
END $$;

-- CASCADE also removes push_notification(notifications), which takes the row type.
DROP TABLE IF EXISTS notifications CASCADE;
ALTER TABLE users DROP COLUMN IF EXISTS notifications_seen_at;

-- 2. CUSTOMER RPC FUNCTIONS (every overload)
DO $$
DECLARE f regprocedure;
BEGIN
    FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace
               AND p.proname IN ('create_customer_with_user', 'update_customer_with_user', 'delete_customers_with_user') LOOP
        EXECUTE format('DROP FUNCTION %s', f);
    END LOOP;
END $$;

-- 3. ENTRIES: drop customer_id and approved_by
DROP INDEX IF EXISTS idx_entries_customer;
DROP INDEX IF EXISTS idx_entries_approved_by;
ALTER TABLE entries DROP COLUMN IF EXISTS customer_id;
ALTER TABLE entries DROP COLUMN IF EXISTS approved_by;

-- 4. WEIGHMENTS: drop type, rate_id and unit
DROP INDEX IF EXISTS idx_weighments_rate;
ALTER TABLE weighments DROP COLUMN IF EXISTS type;
ALTER TABLE weighments DROP COLUMN IF EXISTS rate_id;
ALTER TABLE weighments DROP COLUMN IF EXISTS unit;

-- 5. REMOVED TABLES (no CASCADE: an unexpected dependant aborts the migration)
DROP TABLE IF EXISTS rates;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS commodities;
DROP TABLE IF EXISTS tickets;

-- 6. REMOVED ENUM TYPES
DROP TYPE IF EXISTS weighment_type;
DROP TYPE IF EXISTS unit_enum;
DROP TYPE IF EXISTS ticket_status;

-- 7. ROLE ENUM: remove 'base'. Postgres cannot drop an enum value, so swap the type.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'role_enum' AND t.typnamespace = 'public'::regnamespace AND e.enumlabel = 'base'
    ) THEN
        IF EXISTS (SELECT 1 FROM users WHERE role::text = 'base') THEN
            RAISE EXCEPTION 'users still has rows with role = base; change or delete them, then re-run';
        END IF;

        ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
        ALTER TYPE role_enum RENAME TO role_enum_old;
        CREATE TYPE role_enum AS ENUM ('admin', 'manager', 'operator', 'hardware');
        ALTER TABLE users ALTER COLUMN role TYPE role_enum USING role::text::role_enum;
        ALTER TABLE users ALTER COLUMN role SET DEFAULT 'operator';
        DROP TYPE role_enum_old;
    END IF;
END $$;

-- 8. SEQUENCE RESET HELPER: without the removed tables
CREATE OR REPLACE FUNCTION reset_all_sequences()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    t text;
    tbls text[] := ARRAY['factory_processed_entries', 'factory_processed_weighments', 'weighments', 'entries', 'sessions', 'centers', 'users', 'factories'];
    seq_name text;
BEGIN
    FOREACH t IN ARRAY tbls LOOP
        seq_name := pg_get_serial_sequence(t, 'id');
        IF seq_name IS NOT NULL THEN
            PERFORM setval(seq_name, 1, false);
        ELSE
            EXECUTE format('ALTER SEQUENCE IF EXISTS %I_id_seq RESTART WITH 1', t);
        END IF;
    END LOOP;
END;
$$;

-- 9. HARDENING: the server uses the service role, so nothing else needs access.
ALTER TABLE IF EXISTS factory_processed_entries ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE f regprocedure;
BEGIN
    FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END LOOP;
END $$;

COMMIT;

-- 10. RELOAD THE POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
