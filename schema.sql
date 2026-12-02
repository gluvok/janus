-- ==============================================================================
-- SUPABASE COMPLETE DATABASE SCHEMA & RLS SETUP
-- Destructive & Idempotent PostgreSQL / Supabase Schema Definition
-- ==============================================================================

-- 0. DESTRUCTIVE CLEANUP (Drop existing tables, types, and views to ensure a fresh schema build)
DROP TABLE IF EXISTS factory_processed_entries CASCADE;
DROP TABLE IF EXISTS factory_processed_weighments CASCADE;
DROP TABLE IF EXISTS tickets CASCADE;
DROP TABLE IF EXISTS weighments CASCADE;
DROP TABLE IF EXISTS entries CASCADE;
DROP TABLE IF EXISTS sessions CASCADE;
DROP TABLE IF EXISTS centers CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS factories CASCADE;

DROP TYPE IF EXISTS ticket_status CASCADE;

DROP TYPE IF EXISTS entry_status CASCADE;
DROP TYPE IF EXISTS field_requirement_mode CASCADE;
DROP TYPE IF EXISTS role_enum CASCADE;

-- EXTENSIONS
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. CREATE ENUM TYPES (IF NOT EXISTS)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_enum') THEN
        CREATE TYPE role_enum AS ENUM ('admin', 'manager', 'operator', 'hardware');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'entry_status') THEN
        CREATE TYPE entry_status AS ENUM ('pending', 'approved', 'rejected');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_status') THEN
        CREATE TYPE ticket_status AS ENUM ('pending', 'approved', 'rejected');
    END IF;
END $$;

-- 2. CREATE TABLES

-- FACTORIES TABLE (Contains factory details and weighment receipt configuration)
CREATE TABLE IF NOT EXISTS factories (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    check_center_on_merge BOOLEAN NOT NULL DEFAULT TRUE,
    receipt_images_per_row INT NOT NULL DEFAULT 3,
    camera_crops JSONB NOT NULL DEFAULT '[
      {"camera": 1, "top": 0, "bottom": 0, "left": 0, "right": 0},
      {"camera": 2, "top": 0, "bottom": 0, "left": 0, "right": 0}
    ]'::jsonb,
    api_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_receipt_images_per_row CHECK (receipt_images_per_row BETWEEN 1 AND 6)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_factories_api_key
ON factories (api_key)
WHERE deleted_at IS NULL;

-- CENTERS TABLE (Physical collection centers)
CREATE TABLE IF NOT EXISTS centers (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    auto_approve BOOLEAN NOT NULL DEFAULT FALSE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_centers_factory_name
ON centers (factory_id, name)
WHERE deleted_at IS NULL;

-- USERS TABLE (Custom authentication & user entity table, including hardware accounts)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role role_enum NOT NULL DEFAULT 'operator',
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_active 
ON users (username) 
WHERE deleted_at IS NULL;

-- SESSIONS TABLE (Server-side user sessions for immediate revocation)
CREATE TABLE IF NOT EXISTS sessions (
    id SERIAL PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions (token) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at) WHERE deleted_at IS NULL;

-- ENTRIES TABLE (Raw weighment events)
CREATE TABLE IF NOT EXISTS entries (
    id SERIAL PRIMARY KEY,
    detected_vehicle_number TEXT,
    vehicle_number TEXT NOT NULL,
    weight NUMERIC(10, 2) NOT NULL,
    status entry_status NOT NULL DEFAULT 'pending',
    auto_approved BOOLEAN NOT NULL DEFAULT FALSE,
    center_id INT NOT NULL REFERENCES centers(id) ON DELETE RESTRICT,
    created_by INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    images TEXT[] DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_entries_weight_positive CHECK (weight > 0)
);

CREATE INDEX IF NOT EXISTS idx_entries_vehicle_status_created 
ON entries (vehicle_number, status, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_center_created
ON entries (center_id, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_created
ON entries (created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_created_by
ON entries (created_by)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_center
ON entries (center_id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_fifo_approval
ON entries (center_id, vehicle_number, status, created_at ASC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_vehicle_trgm
ON entries USING gin (vehicle_number gin_trgm_ops)
WHERE deleted_at IS NULL;

-- WEIGHMENTS TABLE (Merged double-entry pair)
CREATE TABLE IF NOT EXISTS weighments (
    id SERIAL PRIMARY KEY,
    in_entry_id INT NOT NULL UNIQUE REFERENCES entries(id) ON DELETE RESTRICT,
    out_entry_id INT NOT NULL UNIQUE REFERENCES entries(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_weighments_distinct_entries CHECK (in_entry_id <> out_entry_id)
);

CREATE INDEX IF NOT EXISTS idx_weighments_created
ON weighments (created_at DESC)
WHERE deleted_at IS NULL;

-- TICKETS TABLE (Support tickets linked to either an entry or a weighment)
CREATE TABLE IF NOT EXISTS tickets (
    id SERIAL PRIMARY KEY,
    concern TEXT NOT NULL,
    reply TEXT,
    status ticket_status NOT NULL DEFAULT 'pending',
    entry_id INT REFERENCES entries(id) ON DELETE CASCADE,
    weighment_id INT REFERENCES weighments(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_ticket_link_one_only CHECK (
        (entry_id IS NOT NULL AND weighment_id IS NULL) OR
        (entry_id IS NULL AND weighment_id IS NOT NULL)
    )
);

-- FACTORY PROCESSED WEIGHMENTS TABLE (Tracks statefully processed weighment IDs per factory)
CREATE TABLE IF NOT EXISTS factory_processed_weighments (
    id SERIAL PRIMARY KEY,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    weighment_id INT NOT NULL REFERENCES weighments(id) ON DELETE CASCADE,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_factory_processed_weighments UNIQUE (factory_id, weighment_id)
);

CREATE INDEX IF NOT EXISTS idx_factory_processed_weighments_factory
ON factory_processed_weighments (factory_id);

-- FACTORY PROCESSED ENTRIES TABLE (Tracks statefully processed entry IDs per factory)
CREATE TABLE IF NOT EXISTS factory_processed_entries (
    id SERIAL PRIMARY KEY,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    entry_id INT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_factory_processed_entries UNIQUE (factory_id, entry_id)
);

CREATE INDEX IF NOT EXISTS idx_factory_processed_entries_factory
ON factory_processed_entries (factory_id);

CREATE INDEX IF NOT EXISTS idx_tickets_user_status 
ON tickets (user_id, status, created_at DESC) 
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_entry 
ON tickets (entry_id) 
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_weighment 
ON tickets (weighment_id) 
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_created_desc
ON tickets (created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_search_trgm
ON tickets USING gin (concern gin_trgm_ops, reply gin_trgm_ops)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_search_trgm
ON users USING gin (name gin_trgm_ops, username gin_trgm_ops)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_centers_factory
ON centers (factory_id)
WHERE deleted_at IS NULL;

-- COMPUTED COLUMNS FOR WEIGHMENTS DERIVED WEIGHTS
DROP FUNCTION IF EXISTS public.gross_weight(weighments);
CREATE OR REPLACE FUNCTION gross_weight(w weighments) 
RETURNS numeric 
LANGUAGE sql 
STABLE PARALLEL SAFE
AS $$
    SELECT GREATEST(e1.weight, e2.weight)
    FROM entries e1, entries e2
    WHERE e1.id = w.in_entry_id AND e2.id = w.out_entry_id;
$$;

DROP FUNCTION IF EXISTS public.tare_weight(weighments);
CREATE OR REPLACE FUNCTION tare_weight(w weighments) 
RETURNS numeric 
LANGUAGE sql 
STABLE PARALLEL SAFE
AS $$
    SELECT LEAST(e1.weight, e2.weight)
    FROM entries e1, entries e2
    WHERE e1.id = w.in_entry_id AND e2.id = w.out_entry_id;
$$;

DROP FUNCTION IF EXISTS public.net_weight(weighments);
CREATE OR REPLACE FUNCTION net_weight(w weighments) 
RETURNS numeric 
LANGUAGE sql 
STABLE PARALLEL SAFE
AS $$
    SELECT ABS(e1.weight - e2.weight)
    FROM entries e1, entries e2
    WHERE e1.id = w.in_entry_id AND e2.id = w.out_entry_id;
$$;

-- 2.1 AUTOMATIC UPDATED_AT TIMESTAMP TRIGGER
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_factories_updated_at ON factories;
CREATE TRIGGER trg_factories_updated_at
BEFORE UPDATE ON factories
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

DROP TRIGGER IF EXISTS trg_centers_updated_at ON centers;
CREATE TRIGGER trg_centers_updated_at
BEFORE UPDATE ON centers
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

DROP TRIGGER IF EXISTS trg_sessions_updated_at ON sessions;
CREATE TRIGGER trg_sessions_updated_at
BEFORE UPDATE ON sessions
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

DROP TRIGGER IF EXISTS trg_entries_updated_at ON entries;
CREATE TRIGGER trg_entries_updated_at
BEFORE UPDATE ON entries
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

DROP TRIGGER IF EXISTS trg_weighments_updated_at ON weighments;
CREATE TRIGGER trg_weighments_updated_at
BEFORE UPDATE ON weighments
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

DROP TRIGGER IF EXISTS trg_tickets_updated_at ON tickets;
CREATE TRIGGER trg_tickets_updated_at
BEFORE UPDATE ON tickets
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

-- 3. ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE IF EXISTS factories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS weighments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS factory_processed_weighments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS factory_processed_entries ENABLE ROW LEVEL SECURITY;

-- 4. THIN RLS POLICIES
DROP POLICY IF EXISTS "Allow access factories" ON factories;
DROP POLICY IF EXISTS "Allow access users" ON users;
DROP POLICY IF EXISTS "Allow access sessions" ON sessions;
DROP POLICY IF EXISTS "Allow access centers" ON centers;
DROP POLICY IF EXISTS "Allow access weighments" ON weighments;
DROP POLICY IF EXISTS "Allow access entries" ON entries;
DROP POLICY IF EXISTS "Allow access tickets" ON tickets;
DROP POLICY IF EXISTS "Allow access factory_processed_weighments" ON factory_processed_weighments;

-- 5. AUTO-INCREMENT SEQUENCE RESET FUNCTIONS
DROP FUNCTION IF EXISTS public.reset_table_sequence(text);
CREATE OR REPLACE FUNCTION reset_table_sequence(table_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    seq_name text;
BEGIN
    seq_name := pg_get_serial_sequence(table_name, 'id');
    IF seq_name IS NOT NULL THEN
        PERFORM setval(seq_name, 1, false);
    ELSE
        EXECUTE format('ALTER SEQUENCE IF EXISTS %I_id_seq RESTART WITH 1', table_name);
    END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.reset_all_sequences();
CREATE OR REPLACE FUNCTION reset_all_sequences()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    t text;
    tbls text[] := ARRAY['factory_processed_entries', 'factory_processed_weighments', 'tickets', 'weighments', 'entries', 'sessions', 'centers', 'users', 'factories'];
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

-- 6. FACTORY DATA API RPC FUNCTIONS

DROP FUNCTION IF EXISTS public.get_factory_weighment_data(TEXT, INT);
DROP FUNCTION IF EXISTS public.get_factory_weighment_data(TEXT);

CREATE OR REPLACE FUNCTION get_factory_weighment_data(
    p_api_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_factory_id INT;
    v_result JSONB;
BEGIN
    -- 1. Look up active factory by API key
    SELECT id INTO v_factory_id
    FROM factories
    WHERE api_key = p_api_key AND deleted_at IS NULL;

    IF v_factory_id IS NULL THEN
        RETURN jsonb_build_object('unauthorized', true);
    END IF;

    -- 2. Query unprocessed weighments with anti-join
    SELECT jsonb_build_object(
        'data', COALESCE(jsonb_agg(item), '[]'::jsonb),
        'count', COUNT(item)
    ) INTO v_result
    FROM (
        SELECT jsonb_build_object(
            'id', w.id,
            'vehicle_number', COALESCE(in_e.vehicle_number, out_e.vehicle_number, ''),
            'gross_weight', GREATEST(in_e.weight, COALESCE(out_e.weight, 0)),
            'tare_weight', LEAST(in_e.weight, COALESCE(out_e.weight, in_e.weight)),
            'net_weight', GREATEST(in_e.weight, COALESCE(out_e.weight, 0)) - LEAST(in_e.weight, COALESCE(out_e.weight, in_e.weight)),
            'images', COALESCE(
                (
                    SELECT jsonb_agg(x.img ORDER BY x.ord)
                    FROM (
                        SELECT elem AS img, MIN(ord) AS ord
                        FROM unnest(COALESCE(in_e.images, '{}'::text[]) || COALESCE(out_e.images, '{}'::text[])) WITH ORDINALITY AS u(elem, ord)
                        WHERE elem IS NOT NULL AND elem <> ''
                        GROUP BY elem
                    ) x
                ),
                '[]'::jsonb
            ),
            'in_entry_id', w.in_entry_id,
            'in_entry_time', COALESCE(to_char(in_e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), ''),
            'out_entry_id', w.out_entry_id,
            'out_entry_time', CASE WHEN out_e.created_at IS NOT NULL THEN to_char(out_e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ELSE '' END,
            'in_center_id', in_e.center_id,
            'in_center_name', COALESCE(in_c.name, ''),
            'out_center_id', out_e.center_id,
            'out_center_name', COALESCE(out_c.name, '')
        ) AS item
        FROM weighments w
        JOIN entries in_e ON in_e.id = w.in_entry_id AND in_e.deleted_at IS NULL
        JOIN centers in_c ON in_c.id = in_e.center_id AND in_c.deleted_at IS NULL AND in_c.factory_id = v_factory_id
        LEFT JOIN entries out_e ON out_e.id = w.out_entry_id AND out_e.deleted_at IS NULL
        LEFT JOIN centers out_c ON out_c.id = out_e.center_id AND out_c.deleted_at IS NULL
        LEFT JOIN factory_processed_weighments fpw ON fpw.factory_id = v_factory_id AND fpw.weighment_id = w.id
        WHERE w.deleted_at IS NULL
          AND fpw.id IS NULL
        ORDER BY w.created_at DESC
    ) sub;

    RETURN v_result;
END;
$$;

DROP FUNCTION IF EXISTS public.acknowledge_factory_weighment(TEXT, INT);

CREATE OR REPLACE FUNCTION acknowledge_factory_weighment(
    p_api_key TEXT,
    p_weighment_id INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_factory_id INT;
    v_exists BOOLEAN;
BEGIN
    -- 1. Look up active factory by API key
    SELECT id INTO v_factory_id
    FROM factories
    WHERE api_key = p_api_key AND deleted_at IS NULL;

    IF v_factory_id IS NULL THEN
        RETURN jsonb_build_object('unauthorized', true);
    END IF;

    -- 2. Validate that the weighment exists and belongs to this factory
    SELECT EXISTS (
        SELECT 1
        FROM weighments w
        JOIN entries in_e ON in_e.id = w.in_entry_id AND in_e.deleted_at IS NULL
        JOIN centers in_c ON in_c.id = in_e.center_id AND in_c.deleted_at IS NULL AND in_c.factory_id = v_factory_id
        WHERE w.id = p_weighment_id AND w.deleted_at IS NULL
    ) INTO v_exists;

    IF NOT v_exists THEN
        RETURN jsonb_build_object('not_found', true);
    END IF;

    -- 3. Idempotently insert into factory_processed_weighments
    INSERT INTO factory_processed_weighments (factory_id, weighment_id)
    VALUES (v_factory_id, p_weighment_id)
    ON CONFLICT (factory_id, weighment_id) DO NOTHING;

    RETURN jsonb_build_object('success', true, 'acknowledged_id', p_weighment_id);
END;
$$;

DROP FUNCTION IF EXISTS public.get_factory_entry_data(TEXT);

CREATE OR REPLACE FUNCTION get_factory_entry_data(
    p_api_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_factory_id INT;
    v_result JSONB;
BEGIN
    -- 1. Look up active factory by API key
    SELECT id INTO v_factory_id
    FROM factories
    WHERE api_key = p_api_key AND deleted_at IS NULL;

    IF v_factory_id IS NULL THEN
        RETURN jsonb_build_object('unauthorized', true);
    END IF;

    -- 2. Query unprocessed entries for centers belonging to this factory
    SELECT jsonb_build_object(
        'data', COALESCE(jsonb_agg(item), '[]'::jsonb),
        'count', COUNT(item)
    ) INTO v_result
    FROM (
        SELECT jsonb_build_object(
            'id', e.id,
            'vehicle_number', e.vehicle_number,
            'weight', e.weight,
            'status', e.status,
            'images', COALESCE(
                (
                    SELECT jsonb_agg(elem ORDER BY ord)
                    FROM unnest(COALESCE(e.images, '{}'::text[])) WITH ORDINALITY AS u(elem, ord)
                    WHERE elem IS NOT NULL AND elem <> ''
                ),
                '[]'::jsonb
            ),
            'center_id', e.center_id,
            'created_at', to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        ) AS item
        FROM entries e
        JOIN centers c ON c.id = e.center_id AND c.deleted_at IS NULL AND c.factory_id = v_factory_id
        LEFT JOIN factory_processed_entries fpe ON fpe.factory_id = v_factory_id AND fpe.entry_id = e.id
        WHERE e.deleted_at IS NULL
          AND fpe.id IS NULL
        ORDER BY e.created_at DESC
    ) sub;

    RETURN v_result;
END;
$$;

DROP FUNCTION IF EXISTS public.acknowledge_factory_entry(TEXT, INT);

CREATE OR REPLACE FUNCTION acknowledge_factory_entry(
    p_api_key TEXT,
    p_entry_id INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_factory_id INT;
    v_exists BOOLEAN;
BEGIN
    -- 1. Look up active factory by API key
    SELECT id INTO v_factory_id
    FROM factories
    WHERE api_key = p_api_key AND deleted_at IS NULL;

    IF v_factory_id IS NULL THEN
        RETURN jsonb_build_object('unauthorized', true);
    END IF;

    -- 2. Validate that the entry exists and belongs to this factory
    SELECT EXISTS (
        SELECT 1
        FROM entries e
        JOIN centers c ON c.id = e.center_id AND c.deleted_at IS NULL AND c.factory_id = v_factory_id
        WHERE e.id = p_entry_id AND e.deleted_at IS NULL
    ) INTO v_exists;

    IF NOT v_exists THEN
        RETURN jsonb_build_object('not_found', true);
    END IF;

    -- 3. Idempotently insert into factory_processed_entries
    INSERT INTO factory_processed_entries (factory_id, entry_id)
    VALUES (v_factory_id, p_entry_id)
    ON CONFLICT (factory_id, entry_id) DO NOTHING;

    RETURN jsonb_build_object('success', true, 'acknowledged_id', p_entry_id);
END;
$$;

-- 7. SESSION INVALIDATION TRIGGER (Instant revocation on password change or user deactivation)
CREATE OR REPLACE FUNCTION trigger_invalidate_sessions_on_user_update()
RETURNS TRIGGER AS $$
BEGIN
    -- Soft-delete active sessions when password changes, username changes, OR user is soft deleted / deactivated
    IF (NEW.password_hash <> OLD.password_hash)
       OR (NEW.username <> OLD.username)
       OR (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL) THEN
        UPDATE sessions
        SET deleted_at = NOW(), updated_at = NOW()
        WHERE user_id = NEW.id AND deleted_at IS NULL;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_invalidate_sessions_on_user_update ON users;
CREATE TRIGGER trg_invalidate_sessions_on_user_update
AFTER UPDATE OF password_hash, deleted_at, username ON users
FOR EACH ROW
EXECUTE FUNCTION trigger_invalidate_sessions_on_user_update();

-- 8. RPC LOCKDOWN: every SECURITY DEFINER function is server-only (the server uses the service role).
DO $$
DECLARE f regprocedure;
BEGIN
    FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END LOOP;
END $$;

-- 9. NOTIFY SUPABASE POSTGREST TO RELOAD SCHEMA CACHE IMMEDIATELY
NOTIFY pgrst, 'reload schema';

