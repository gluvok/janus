-- GENERATED FILE: do not edit. Edit the files in schema/ and run `pnpm schema:build`.

-- PostgreSQL Schema for Janus Weighments System
-- Target: Supabase Postgres 15+

-- ----------------------------------------------------------------------------
-- 0. Cleanup (Reverse Dependency Order)
-- DESTRUCTIVE: drops every table and its data. Use this file only to build a fresh
-- database; change a live one with the files in migrations/.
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
DROP TABLE IF EXISTS public.schema_migrations CASCADE;

DROP FUNCTION IF EXISTS public.correct_automatic_weighment_plate(int, int, text, role_enum) CASCADE;
DROP FUNCTION IF EXISTS public.correct_automatic_weighment_plate(int, int, text, role_enum, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.delete_expired_sessions() CASCADE;
DROP FUNCTION IF EXISTS public.create_factory(text, text, text, text, text, jsonb) CASCADE;
DROP FUNCTION IF EXISTS public.lock_automatic_plates(int, text[]) CASCADE;
DROP FUNCTION IF EXISTS public.lock_manual_plates(int, text[]) CASCADE;
DROP FUNCTION IF EXISTS public.create_automatic_entry(int, text, numeric, text[], uuid) CASCADE;
DROP FUNCTION IF EXISTS public.correct_automatic_entry_plate(int, int, text, role_enum) CASCADE;
DROP FUNCTION IF EXISTS public.correct_automatic_entry_plate(int, int, text, role_enum, int, text) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_weighment(int, int, text, int, int, numeric, numeric) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[]) CASCADE;
DROP FUNCTION IF EXISTS public.create_manual_entry(int, int, int, text, numeric, text[]) CASCADE;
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
DROP FUNCTION IF EXISTS public.trigger_set_timestamp() CASCADE;
DROP FUNCTION IF EXISTS public.trigger_invalidate_sessions() CASCADE;
DROP FUNCTION IF EXISTS public.trigger_weighments_auto_populate() CASCADE;
DROP FUNCTION IF EXISTS public.reset_all_sequences() CASCADE;
DROP FUNCTION IF EXISTS public.reset_table_sequence(text) CASCADE;

DROP TYPE IF EXISTS public.change_action CASCADE;
DROP TYPE IF EXISTS public.entry_type CASCADE;
DROP TYPE IF EXISTS public.weighment_type CASCADE;
DROP TYPE IF EXISTS public.role_enum CASCADE;

-- ----------------------------------------------------------------------------
-- 1. Extensions
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pg_cron;
-- ----------------------------------------------------------------------------
-- 2. Custom Enumerated Types
-- ----------------------------------------------------------------------------
CREATE TYPE role_enum      AS ENUM ('admin', 'manager', 'operator');
-- 'split': an automatic weighment broken up by a plate correction on one of its entries. It is
-- kept (records are never deleted) but no longer pairs its entries; see correct_automatic_entry_plate.
CREATE TYPE weighment_type AS ENUM ('inbound', 'outbound', 'void', 'split');
CREATE TYPE entry_type AS ENUM ('in', 'out', 'void');
-- 'split': the former partner of an entry whose plate correction split their weighment.
CREATE TYPE change_action AS ENUM ('void', 'plate_correction', 'split');
-- ----------------------------------------------------------------------------
-- 3. Core Tables: Factories, Centers, Users, Sessions
-- ----------------------------------------------------------------------------

-- Factories table
CREATE TABLE factories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  receipt_images_per_row INT NOT NULL DEFAULT 2 CHECK (receipt_images_per_row BETWEEN 1 AND 2),
  api_key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_factories_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_factories_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);

-- Centers table
CREATE TABLE centers (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_centers_factory_name UNIQUE (factory_id, name),
  CONSTRAINT chk_centers_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_centers_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);

-- Users table
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role role_enum NOT NULL DEFAULT 'operator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_users_username CHECK (length(trim(username)) BETWEEN 3 AND 50),
  CONSTRAINT chk_users_name CHECK (length(trim(name)) BETWEEN 3 AND 50)
);
CREATE INDEX idx_users_factory_id ON users (factory_id);
CREATE INDEX idx_users_search_trgm ON users USING gin (name gin_trgm_ops, username gin_trgm_ops);

-- Sessions table
CREATE TABLE sessions (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);

-- Support requests (free-text messages from staff, reviewed in a future admin dashboard)
CREATE TABLE support_requests (
  id SERIAL PRIMARY KEY,
  created_by INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_support_requests_message CHECK (length(trim(message)) BETWEEN 1 AND 2000)
);
CREATE INDEX idx_support_requests_created_by ON support_requests (created_by);
CREATE INDEX idx_support_requests_created_at ON support_requests (created_at DESC);


-- Migration ledger: each file in migrations/ inserts its own name first, so applying one twice
-- fails on the primary key and rolls back. A database built from schema.sql already holds every
-- migration, so they are all recorded here; add each new migration's name to this list too.
CREATE TABLE schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO schema_migrations (name) VALUES
  ('2026-12-01_changelog_views'),
  ('2026-12-01_drop_unused_constraints'),
  ('2026-12-01_entry_weighment_column'),
  ('2026-12-02_changelog_vehicle_number'),
  ('2026-12-02_entry_weights_and_write_guards'),
  ('2026-12-03_api_key_hash'),
  ('2026-12-03_changelog_entry_details'),
  ('2026-12-03_dashboard_net_weight'),
  ('2026-12-03_users_hard_delete'),
  ('2026-12-06_01_migration_ledger'),
  ('2026-12-06_02_default_privileges'),
  ('2026-12-06_03_plate_correction_locks'),
  ('2026-12-06_04_create_factory_rpc'),
  ('2026-12-06_05_session_cleanup');
-- ----------------------------------------------------------------------------
-- 4. Weighment Tables: Automatic & Manual Entries, Weighments
-- ----------------------------------------------------------------------------

-- Automatic Entries table (raw automated scale readings at centers)
CREATE TABLE automatic_entries (
  id SERIAL PRIMARY KEY,
  center_id INT NOT NULL REFERENCES centers(id) ON DELETE RESTRICT,
  vehicle_number TEXT NOT NULL DEFAULT 'NO_PLATE_DETECTED',
  weight DECIMAL(10, 2) NOT NULL CHECK (weight > 0),
  type entry_type NOT NULL DEFAULT 'in',
  images TEXT[] NOT NULL DEFAULT '{}',
  idempotency_key UUID UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_automatic_entries_vehicle CHECK (
    vehicle_number = 'NO_PLATE_DETECTED' OR length(trim(vehicle_number)) BETWEEN 8 AND 11
  )
);
CREATE INDEX idx_automatic_entries_center_created ON automatic_entries (center_id, created_at DESC);
CREATE INDEX idx_automatic_entries_vehicle_latest ON automatic_entries (vehicle_number, id DESC);
CREATE INDEX idx_automatic_entries_type ON automatic_entries (type);
CREATE INDEX idx_automatic_entries_created_at ON automatic_entries (created_at DESC);
CREATE INDEX idx_automatic_entries_vehicle_trgm ON automatic_entries USING gin (vehicle_number gin_trgm_ops);
CREATE OR REPLACE FUNCTION set_created_at_from_uuidv7()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  raw bytea;
  ms_epoch bigint;
BEGIN
  -- First 48 bits of a UUIDv7 = Unix epoch milliseconds. Works on PG < 18,
  -- where uuid_extract_timestamp() returns NULL for v7.
  raw := uuid_send(NEW.idempotency_key);
  ms_epoch := (get_byte(raw, 0)::bigint << 40)
            | (get_byte(raw, 1)::bigint << 32)
            | (get_byte(raw, 2)::bigint << 24)
            | (get_byte(raw, 3)::bigint << 16)
            | (get_byte(raw, 4)::bigint << 8)
            |  get_byte(raw, 5)::bigint;
  NEW.created_at := to_timestamp(ms_epoch / 1000.0);
  IF TG_OP = 'INSERT' THEN
    NEW.updated_at := NEW.created_at;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_automatic_entries_created_at_from_uuidv7
BEFORE INSERT OR UPDATE OF idempotency_key ON automatic_entries
FOR EACH ROW
EXECUTE FUNCTION set_created_at_from_uuidv7();
-- Manual Entries table (raw operator-entered scale readings at centers)
CREATE TABLE manual_entries (
  id SERIAL PRIMARY KEY,
  center_id INT NOT NULL REFERENCES centers(id) ON DELETE RESTRICT,
  creator_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  vehicle_number TEXT NOT NULL,
  weight DECIMAL(10, 2) NOT NULL CHECK (weight > 0),
  type entry_type NOT NULL DEFAULT 'in',
  images TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_manual_entries_vehicle CHECK (length(trim(vehicle_number)) BETWEEN 8 AND 11)
);
CREATE INDEX idx_manual_entries_center_created ON manual_entries (center_id, created_at DESC);
CREATE INDEX idx_manual_entries_creator_id ON manual_entries (creator_id);
CREATE INDEX idx_manual_entries_vehicle_latest ON manual_entries (vehicle_number, id DESC);
CREATE INDEX idx_manual_entries_type ON manual_entries (type);
CREATE INDEX idx_manual_entries_created_at ON manual_entries (created_at DESC);
CREATE INDEX idx_manual_entries_vehicle_trgm ON manual_entries USING gin (vehicle_number gin_trgm_ops);

-- Automatic Weighments table (pairs automatic in-entry and out-entry)
CREATE TABLE automatic_weighments (
  id SERIAL PRIMARY KEY,
  in_entry_id INT NOT NULL REFERENCES automatic_entries(id) ON DELETE RESTRICT,
  out_entry_id INT NOT NULL REFERENCES automatic_entries(id) ON DELETE RESTRICT,
  gross DECIMAL(10, 2) NOT NULL CHECK (gross > 0),
  tare  DECIMAL(10, 2) NOT NULL CHECK (tare > 0),
  net   DECIMAL(10, 2) GENERATED ALWAYS AS (gross - tare) STORED,
  type  weighment_type NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- An entry is in at most one weighment that isn't split; a split weighment keeps its entries
  -- for the record but no longer pairs them. active_*_entry_id is the entry id until the
  -- weighment is split and NULL after, so a plain UNIQUE enforces this. Every "which weighment
  -- is this entry in" query joins on these columns: unlike a partial unique index, a plain one
  -- lets the planner prove the join unique and drop it when nothing reads it.
  active_in_entry_id INT GENERATED ALWAYS AS (
    CASE WHEN type <> 'split'::weighment_type THEN in_entry_id END
  ) STORED,
  active_out_entry_id INT GENERATED ALWAYS AS (
    CASE WHEN type <> 'split'::weighment_type THEN out_entry_id END
  ) STORED,
  CONSTRAINT uq_automatic_weighments_in_entry UNIQUE (active_in_entry_id),
  CONSTRAINT uq_automatic_weighments_out_entry UNIQUE (active_out_entry_id),
  CONSTRAINT chk_automatic_weighments_distinct_entries CHECK (out_entry_id <> in_entry_id),
  CONSTRAINT chk_automatic_weighments_gross_tare CHECK (gross >= tare)
);
-- The UNIQUEs are on the active_* columns, so the FK columns need indexes of their own
CREATE INDEX idx_automatic_weighments_in_entry_id ON automatic_weighments (in_entry_id);
CREATE INDEX idx_automatic_weighments_out_entry_id ON automatic_weighments (out_entry_id);
CREATE INDEX idx_automatic_weighments_created_at ON automatic_weighments (created_at DESC);
CREATE INDEX idx_automatic_weighments_gross ON automatic_weighments (gross);
CREATE INDEX idx_automatic_weighments_tare  ON automatic_weighments (tare);
CREATE INDEX idx_automatic_weighments_net   ON automatic_weighments (net);
CREATE INDEX idx_automatic_weighments_type  ON automatic_weighments (type);

-- Manual Weighments table (pairs manual in-entry and out-entry)
CREATE TABLE manual_weighments (
  id SERIAL PRIMARY KEY,
  in_entry_id INT NOT NULL REFERENCES manual_entries(id) ON DELETE RESTRICT,
  out_entry_id INT NOT NULL REFERENCES manual_entries(id) ON DELETE RESTRICT,
  gross DECIMAL(10, 2) NOT NULL CHECK (gross > 0),
  tare  DECIMAL(10, 2) NOT NULL CHECK (tare >= 0),
  net   DECIMAL(10, 2) GENERATED ALWAYS AS (gross - tare) STORED,
  type  weighment_type NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_manual_weighments_in_entry UNIQUE (in_entry_id),
  CONSTRAINT uq_manual_weighments_out_entry UNIQUE (out_entry_id),
  CONSTRAINT chk_manual_weighments_distinct_entries CHECK (out_entry_id <> in_entry_id),
  CONSTRAINT chk_manual_weighments_gross_tare CHECK (gross >= tare),
  -- Manual weighments are never split (there is no manual entry plate correction)
  CONSTRAINT chk_manual_weighments_not_split CHECK (type <> 'split'::weighment_type)
);
CREATE INDEX idx_manual_weighments_created_at ON manual_weighments (created_at DESC);
CREATE INDEX idx_manual_weighments_gross ON manual_weighments (gross);
CREATE INDEX idx_manual_weighments_tare  ON manual_weighments (tare);
CREATE INDEX idx_manual_weighments_net   ON manual_weighments (net);
CREATE INDEX idx_manual_weighments_type  ON manual_weighments (type);

-- Automatic changes: one row per entry affected by a void, a plate correction or a split.
-- Insert-only. weighment_id is the weighment the entry was in before the change and
-- new_weighment_id the one it is in after (each NULL when there is none):
--   weighment plate correction / weighment void: both the weighment's id;
--   entry void (only unlinked entries): both NULL;
--   plate correction of an unlinked entry: NULL -> the weighment the re-match paired it into;
--   plate correction of a paired entry: the weighment is marked 'split' (kept, never deleted);
--     the corrected entry gets a 'plate_correction' row and its former partner a 'split' row,
--     both with weighment_id = the split weighment and new_weighment_id = wherever the re-match
--     left each one.
-- An entry the re-match pulls into a new weighment as the candidate gets no row of its own; the
-- new weighment's history shows how it was formed through new_weighment_id. A correction that
-- re-forms the same pair still splits the old weighment and forms a new one.
CREATE TABLE automatic_changes (
  id SERIAL PRIMARY KEY,
  entry_id INT NOT NULL REFERENCES automatic_entries(id) ON DELETE RESTRICT,
  weighment_id INT REFERENCES automatic_weighments(id) ON DELETE RESTRICT,
  new_weighment_id INT REFERENCES automatic_weighments(id) ON DELETE RESTRICT,
  action change_action NOT NULL,
  entry_type entry_type NOT NULL,
  old_vehicle_number TEXT,
  new_vehicle_number TEXT,
  reason TEXT NOT NULL,
  actor_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_automatic_changes_reason CHECK (length(trim(reason)) BETWEEN 5 AND 500),
  CONSTRAINT chk_automatic_changes_plates CHECK (
    (action = 'plate_correction') = (old_vehicle_number IS NOT NULL AND new_vehicle_number IS NOT NULL)
    AND (old_vehicle_number IS NULL) = (new_vehicle_number IS NULL)
  ),
  CONSTRAINT chk_automatic_changes_split CHECK (action <> 'split'::change_action OR weighment_id IS NOT NULL)
);
CREATE INDEX idx_automatic_changes_entry_id ON automatic_changes (entry_id);
CREATE INDEX idx_automatic_changes_weighment_id ON automatic_changes (weighment_id)
  WHERE weighment_id IS NOT NULL;
CREATE INDEX idx_automatic_changes_new_weighment_id ON automatic_changes (new_weighment_id)
  WHERE new_weighment_id IS NOT NULL;
CREATE INDEX idx_automatic_changes_actor_id ON automatic_changes (actor_id);
CREATE INDEX idx_automatic_changes_created_at ON automatic_changes (created_at DESC);

-- Manual changes: one row per entry affected by a void or plate correction. Insert-only, with
-- the same weighment_id / new_weighment_id meaning as automatic_changes. Manual weighments are
-- never split, so there are no 'split' rows.
CREATE TABLE manual_changes (
  id SERIAL PRIMARY KEY,
  entry_id INT NOT NULL REFERENCES manual_entries(id) ON DELETE RESTRICT,
  weighment_id INT REFERENCES manual_weighments(id) ON DELETE RESTRICT,
  new_weighment_id INT REFERENCES manual_weighments(id) ON DELETE RESTRICT,
  action change_action NOT NULL,
  entry_type entry_type NOT NULL,
  old_vehicle_number TEXT,
  new_vehicle_number TEXT,
  reason TEXT NOT NULL,
  actor_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_manual_changes_reason CHECK (length(trim(reason)) BETWEEN 5 AND 500),
  CONSTRAINT chk_manual_changes_plates CHECK (
    (action = 'plate_correction') = (old_vehicle_number IS NOT NULL AND new_vehicle_number IS NOT NULL)
    AND (old_vehicle_number IS NULL) = (new_vehicle_number IS NULL)
  ),
  CONSTRAINT chk_manual_changes_not_split CHECK (action <> 'split'::change_action)
);
CREATE INDEX idx_manual_changes_entry_id ON manual_changes (entry_id);
CREATE INDEX idx_manual_changes_weighment_id ON manual_changes (weighment_id)
  WHERE weighment_id IS NOT NULL;
CREATE INDEX idx_manual_changes_new_weighment_id ON manual_changes (new_weighment_id)
  WHERE new_weighment_id IS NOT NULL;
CREATE INDEX idx_manual_changes_actor_id ON manual_changes (actor_id);
CREATE INDEX idx_manual_changes_created_at ON manual_changes (created_at DESC);
-- ----------------------------------------------------------------------------
-- 5. Views
-- ----------------------------------------------------------------------------

-- in_weight and out_weight are each entry's own reading. gross and tare say which is heavier
-- but not which came first once a weighment is void. They are the last columns so that
-- CREATE OR REPLACE VIEW can add them in place.
-- The manual view's in_entry_updated_at and out_entry_updated_at were added later, so they come
-- after the weights.

-- Security invoker view joining paired automatic weighments with in/out entries & centers.
-- A split weighment's vehicle_number is the plate it had when it was split (the old plate of the
-- plate correction that split it), not its entries' current plates.
CREATE OR REPLACE VIEW automatic_weighments_view WITH (security_invoker = true) AS
SELECT
  w.id,
  ic.factory_id,
  w.in_entry_id,
  w.out_entry_id,
  CASE
    WHEN w.type = 'split'::weighment_type THEN (
      SELECT l.old_vehicle_number
      FROM public.automatic_changes l
      WHERE l.weighment_id = w.id
        AND l.action = 'plate_correction'::change_action
        AND l.new_weighment_id IS DISTINCT FROM w.id
      ORDER BY l.id DESC
      LIMIT 1
    )
    ELSE ie.vehicle_number
  END AS vehicle_number,
  w.gross,
  w.tare,
  w.net,
  w.type,
  ie.created_at AS in_time,
  oe.created_at AS out_time,
  ie.center_id AS in_center_id,
  ic.name AS in_center_name,
  oe.center_id AS out_center_id,
  oc.name AS out_center_name,
  ie.images AS in_images,
  oe.images AS out_images,
  ie.images || oe.images AS images,
  ie.created_at AS in_entry_created_at,
  ie.updated_at AS in_entry_updated_at,
  oe.created_at AS out_entry_created_at,
  oe.updated_at AS out_entry_updated_at,
  COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'entry_id', l.entry_id,
        'weighment_id', l.weighment_id,
        'new_weighment_id', l.new_weighment_id,
        'action', l.action,
        'entry_type', l.entry_type,
        'old_vehicle_number', l.old_vehicle_number,
        'new_vehicle_number', l.new_vehicle_number,
        'reason', l.reason,
        'actor_id', l.actor_id,
        'actor_name', lu.name,
        'actor_username', lu.username,
        'actor_role', lu.role,
        'created_at', l.created_at
      )
      ORDER BY l.created_at DESC, l.id DESC
    )
    FROM public.automatic_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.weighment_id = w.id
       OR l.new_weighment_id = w.id
       -- A change made while the entry was unpaired belongs to the weighment the entry was in
       -- next: the first later row on the entry that names a weighment says which (weighment_id
       -- if it was in one then, else the one the change paired it into), and with no such row it
       -- is the weighment the entry is in now. Row ids order changes on one entry by the plate
       -- lock they are written under; created_at is the transaction start and doesn't.
       OR (l.entry_id IN (w.in_entry_id, w.out_entry_id)
           AND l.weighment_id IS NULL
           AND l.new_weighment_id IS NULL
           AND COALESCE(
             (
               SELECT COALESCE(s.weighment_id, s.new_weighment_id)
               FROM public.automatic_changes s
               WHERE s.entry_id = l.entry_id
                 AND s.id > l.id
                 AND COALESCE(s.weighment_id, s.new_weighment_id) IS NOT NULL
               ORDER BY s.id
               LIMIT 1
             ),
             CASE WHEN w.type <> 'split'::weighment_type THEN w.id END
           ) = w.id)
  ), '[]'::jsonb) AS changes,
  w.created_at,
  w.updated_at,
  ie.weight AS in_weight,
  oe.weight AS out_weight
FROM public.automatic_weighments w
JOIN public.automatic_entries ie ON ie.id = w.in_entry_id
JOIN public.centers ic ON ic.id = ie.center_id
JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
JOIN public.centers oc ON oc.id = oe.center_id;

-- Security invoker view joining paired manual weighments with in/out entries, centers & creators
CREATE OR REPLACE VIEW manual_weighments_view WITH (security_invoker = true) AS
SELECT
  w.id,
  ic.factory_id,
  w.in_entry_id,
  w.out_entry_id,
  ie.vehicle_number,
  w.gross,
  w.tare,
  w.net,
  w.type,
  ie.created_at AS in_time,
  oe.created_at AS out_time,
  ie.center_id AS in_center_id,
  ic.name AS in_center_name,
  oe.center_id AS out_center_id,
  oc.name AS out_center_name,
  ie.images AS in_images,
  oe.images AS out_images,
  ie.images || oe.images AS images,
  ie.creator_id AS in_creator_id,
  iu.name AS in_creator_name,
  iu.username AS in_creator_username,
  iu.role AS in_creator_role,
  oe.creator_id AS out_creator_id,
  ou.name AS out_creator_name,
  ou.username AS out_creator_username,
  ou.role AS out_creator_role,
  COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'entry_id', l.entry_id,
        'weighment_id', l.weighment_id,
        'new_weighment_id', l.new_weighment_id,
        'action', l.action,
        'entry_type', l.entry_type,
        'old_vehicle_number', l.old_vehicle_number,
        'new_vehicle_number', l.new_vehicle_number,
        'reason', l.reason,
        'actor_id', l.actor_id,
        'actor_name', lu.name,
        'actor_username', lu.username,
        'actor_role', lu.role,
        'created_at', l.created_at
      )
      ORDER BY l.created_at DESC, l.id DESC
    )
    FROM public.manual_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.weighment_id = w.id
       OR l.new_weighment_id = w.id
       -- A change made while the entry was unpaired belongs to the weighment the entry was in
       -- next: the first later row on the entry that names a weighment says which (weighment_id
       -- if it was in one then, else the one the change paired it into), and with no such row it
       -- is the weighment the entry is in now. Row ids order changes on one entry by the plate
       -- lock they are written under; created_at is the transaction start and doesn't.
       OR (l.entry_id IN (w.in_entry_id, w.out_entry_id)
           AND l.weighment_id IS NULL
           AND l.new_weighment_id IS NULL
           AND COALESCE(
             (
               SELECT COALESCE(s.weighment_id, s.new_weighment_id)
               FROM public.manual_changes s
               WHERE s.entry_id = l.entry_id
                 AND s.id > l.id
                 AND COALESCE(s.weighment_id, s.new_weighment_id) IS NOT NULL
               ORDER BY s.id
               LIMIT 1
             ),
             CASE WHEN w.type <> 'split'::weighment_type THEN w.id END
           ) = w.id)
  ), '[]'::jsonb) AS changes,
  w.created_at,
  w.updated_at,
  ie.weight AS in_weight,
  oe.weight AS out_weight,
  ie.updated_at AS in_entry_updated_at,
  oe.updated_at AS out_entry_updated_at
FROM public.manual_weighments w
JOIN public.manual_entries ie ON ie.id = w.in_entry_id
JOIN public.centers ic ON ic.id = ie.center_id
JOIN public.users iu ON iu.id = ie.creator_id
JOIN public.manual_entries oe ON oe.id = w.out_entry_id
JOIN public.centers oc ON oc.id = oe.center_id
JOIN public.users ou ON ou.id = oe.creator_id;

-- Entry views: an entry is either the in entry (wi) or the out entry (wo) of its weighment, and
-- lo/li are the partner entry in each case. Every LEFT JOIN is a plain equality on a unique key,
-- so the planner drops the ones a query doesn't read (notably the row count behind each page).
-- changes is the record's own history, newest first, so the tables know which rows have one
-- without a second request. A weighment's history is every change whose weighment_id or
-- new_weighment_id is the weighment (so a split weighment keeps the correction that split it, and
-- a weighment formed by a re-match shows the correction that formed it), plus the changes made to
-- its entries before they were paired (rows with neither id, up to the weighment's creation).
-- The automatic view joins on active_in_entry_id / active_out_entry_id, which are NULL on a split
-- weighment, so an entry still has one row, for the weighment it is in now, and the joins stay
-- on unique keys. Manual weighments are never split, so the manual view joins the entry ids.
-- weighment is the entry's full weighment row (as its weighments view returns it), so the tables
-- can show the weighment without a second request. It is the last column so that
-- CREATE OR REPLACE VIEW can add it in place, and the weighment views come first because the
-- entry views read them.

-- Security invoker view exposing automatic entries with center, weighment, and paired entry details
CREATE OR REPLACE VIEW automatic_entries_view WITH (security_invoker = true) AS
SELECT
  e.id,
  c.factory_id,
  e.center_id,
  c.name AS center_name,
  e.vehicle_number,
  e.weight,
  e.type,
  COALESCE(wi.id, wo.id) AS weighment_id,
  COALESCE(wi.type, wo.type) AS weighment_type,
  COALESCE(wi.out_entry_id, wo.in_entry_id) AS linked_entry_id,
  COALESCE(wi.created_at, wo.created_at) AS weighment_created_at,
  COALESCE(wi.updated_at, wo.updated_at) AS weighment_updated_at,
  COALESCE(lo.created_at, li.created_at) AS linked_entry_created_at,
  COALESCE(lo.updated_at, li.updated_at) AS linked_entry_updated_at,
  COALESCE(lo.vehicle_number, li.vehicle_number) AS linked_entry_vehicle_number,
  COALESCE(lo.weight, li.weight) AS linked_entry_weight,
  COALESCE(lco.id, lci.id) AS linked_entry_center_id,
  COALESCE(lco.name, lci.name) AS linked_entry_center_name,
  e.images,
  COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'entry_id', l.entry_id,
        'weighment_id', l.weighment_id,
        'new_weighment_id', l.new_weighment_id,
        'action', l.action,
        'entry_type', l.entry_type,
        'old_vehicle_number', l.old_vehicle_number,
        'new_vehicle_number', l.new_vehicle_number,
        'reason', l.reason,
        'actor_id', l.actor_id,
        'actor_name', lu.name,
        'actor_username', lu.username,
        'actor_role', lu.role,
        'created_at', l.created_at
      )
      ORDER BY l.created_at DESC, l.id DESC
    )
    FROM public.automatic_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id = e.id
  ), '[]'::jsonb) AS changes,
  e.created_at,
  e.updated_at,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = COALESCE(wi.id, wo.id)
  ) AS weighment
FROM public.automatic_entries e
JOIN public.centers c ON c.id = e.center_id
LEFT JOIN public.automatic_weighments wi ON wi.active_in_entry_id = e.id
LEFT JOIN public.automatic_weighments wo ON wo.active_out_entry_id = e.id
LEFT JOIN public.automatic_entries lo ON lo.id = wi.out_entry_id
LEFT JOIN public.automatic_entries li ON li.id = wo.in_entry_id
LEFT JOIN public.centers lco ON lco.id = lo.center_id
LEFT JOIN public.centers lci ON lci.id = li.center_id;

-- Security invoker view exposing manual entries with center, creator, weighment, and paired entry details
CREATE OR REPLACE VIEW manual_entries_view WITH (security_invoker = true) AS
SELECT
  e.id,
  c.factory_id,
  e.center_id,
  c.name AS center_name,
  e.creator_id,
  u.name AS creator_name,
  u.username AS creator_username,
  u.role AS creator_role,
  e.vehicle_number,
  e.weight,
  e.type,
  COALESCE(wi.id, wo.id) AS weighment_id,
  COALESCE(wi.type, wo.type) AS weighment_type,
  COALESCE(wi.out_entry_id, wo.in_entry_id) AS linked_entry_id,
  COALESCE(wi.created_at, wo.created_at) AS weighment_created_at,
  COALESCE(wi.updated_at, wo.updated_at) AS weighment_updated_at,
  COALESCE(lo.created_at, li.created_at) AS linked_entry_created_at,
  COALESCE(lo.updated_at, li.updated_at) AS linked_entry_updated_at,
  COALESCE(lo.vehicle_number, li.vehicle_number) AS linked_entry_vehicle_number,
  COALESCE(lo.weight, li.weight) AS linked_entry_weight,
  COALESCE(lco.id, lci.id) AS linked_entry_center_id,
  COALESCE(lco.name, lci.name) AS linked_entry_center_name,
  e.images,
  COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'entry_id', l.entry_id,
        'weighment_id', l.weighment_id,
        'new_weighment_id', l.new_weighment_id,
        'action', l.action,
        'entry_type', l.entry_type,
        'old_vehicle_number', l.old_vehicle_number,
        'new_vehicle_number', l.new_vehicle_number,
        'reason', l.reason,
        'actor_id', l.actor_id,
        'actor_name', lu.name,
        'actor_username', lu.username,
        'actor_role', lu.role,
        'created_at', l.created_at
      )
      ORDER BY l.created_at DESC, l.id DESC
    )
    FROM public.manual_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id = e.id
  ), '[]'::jsonb) AS changes,
  e.created_at,
  e.updated_at,
  (
    SELECT to_jsonb(wv)
    FROM public.manual_weighments_view wv
    WHERE wv.id = COALESCE(wi.id, wo.id)
  ) AS weighment
FROM public.manual_entries e
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = e.creator_id
LEFT JOIN public.manual_weighments wi ON wi.in_entry_id = e.id
LEFT JOIN public.manual_weighments wo ON wo.out_entry_id = e.id
LEFT JOIN public.manual_entries lo ON lo.id = wi.out_entry_id
LEFT JOIN public.manual_entries li ON li.id = wo.in_entry_id
LEFT JOIN public.centers lco ON lco.id = lo.center_id
LEFT JOIN public.centers lci ON lci.id = li.center_id;

-- Changes views: entry is the changed entry's full row (as its entries view returns it), which
-- embeds the entry's current weighment. weighment and new_weighment are the full weighments view
-- rows of the weighment the entry was in before the change and the one it is in after (NULL when
-- there is none), so the Changes page can open either without a second request. New columns go
-- last so that CREATE OR REPLACE VIEW can add them in place, and the entry and weighment views
-- come first because the changes views read them.

-- Security invoker view exposing automatic changes with center and actor details
CREATE OR REPLACE VIEW automatic_changes_view WITH (security_invoker = true) AS
SELECT
  l.id,
  c.factory_id,
  l.entry_id,
  l.weighment_id,
  l.action,
  l.entry_type,
  l.old_vehicle_number,
  l.new_vehicle_number,
  l.reason,
  e.center_id,
  c.name AS center_name,
  l.actor_id,
  u.name AS actor_name,
  u.username AS actor_username,
  u.role AS actor_role,
  l.created_at,
  e.vehicle_number,
  (
    SELECT to_jsonb(ev)
    FROM public.automatic_entries_view ev
    WHERE ev.id = l.entry_id
  ) AS entry,
  l.new_weighment_id,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = l.weighment_id
  ) AS weighment,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = l.new_weighment_id
  ) AS new_weighment
FROM public.automatic_changes l
JOIN public.automatic_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

-- Security invoker view exposing manual changes with center and actor details
CREATE OR REPLACE VIEW manual_changes_view WITH (security_invoker = true) AS
SELECT
  l.id,
  c.factory_id,
  l.entry_id,
  l.weighment_id,
  l.action,
  l.entry_type,
  l.old_vehicle_number,
  l.new_vehicle_number,
  l.reason,
  e.center_id,
  c.name AS center_name,
  l.actor_id,
  u.name AS actor_name,
  u.username AS actor_username,
  u.role AS actor_role,
  l.created_at,
  e.vehicle_number,
  (
    SELECT to_jsonb(ev)
    FROM public.manual_entries_view ev
    WHERE ev.id = l.entry_id
  ) AS entry,
  l.new_weighment_id,
  (
    SELECT to_jsonb(wv)
    FROM public.manual_weighments_view wv
    WHERE wv.id = l.weighment_id
  ) AS weighment,
  (
    SELECT to_jsonb(wv)
    FROM public.manual_weighments_view wv
    WHERE wv.id = l.new_weighment_id
  ) AS new_weighment
FROM public.manual_changes l
JOIN public.manual_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

-- Users with is_linked: true when another record references the user through an ON DELETE
-- RESTRICT key (a manual entry they created, a change they made, or a support request), so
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
    OR EXISTS (SELECT 1 FROM public.automatic_changes l WHERE l.actor_id = u.id)
    OR EXISTS (SELECT 1 FROM public.manual_changes l WHERE l.actor_id = u.id)
    OR EXISTS (SELECT 1 FROM public.support_requests s WHERE s.created_by = u.id)
  ) AS is_linked
FROM public.users u;
-- ----------------------------------------------------------------------------
-- 6. Triggers & Stored Procedures
-- ----------------------------------------------------------------------------

-- Automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_factories_timestamp
  BEFORE UPDATE ON factories FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_centers_timestamp
  BEFORE UPDATE ON centers FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_users_timestamp
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_sessions_timestamp
  BEFORE UPDATE ON sessions FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_automatic_entries_timestamp
  BEFORE UPDATE OF vehicle_number, weight, center_id, images ON automatic_entries
  FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_manual_entries_timestamp
  BEFORE UPDATE ON manual_entries FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_automatic_weighments_timestamp
  BEFORE UPDATE ON automatic_weighments FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER trg_manual_weighments_timestamp
  BEFORE UPDATE ON manual_weighments FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

-- Invalidate user sessions when password, username, or role changes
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

CREATE TRIGGER trg_invalidate_sessions
  AFTER UPDATE OF password_hash, username, role ON users
  FOR EACH ROW EXECUTE FUNCTION trigger_invalidate_sessions();

-- Enforce cross-tenant isolation, reject voided entries, compute weighment metrics, and update entry types
CREATE OR REPLACE FUNCTION trigger_weighments_auto_populate()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  entry_table text := TG_ARGV[0];
  in_rec RECORD;
  out_rec RECORD;
BEGIN
  IF entry_table NOT IN ('automatic_entries', 'manual_entries') THEN
    RAISE EXCEPTION 'Invalid entry table argument: %', entry_table;
  END IF;

  EXECUTE format(
    'SELECT e.weight, e.vehicle_number, e.type, c.factory_id
       FROM public.%I e
       JOIN public.centers c ON c.id = e.center_id
      WHERE e.id = $1',
    entry_table
  ) INTO in_rec USING NEW.in_entry_id;

  EXECUTE format(
    'SELECT e.weight, e.vehicle_number, e.type, c.factory_id
       FROM public.%I e
       JOIN public.centers c ON c.id = e.center_id
      WHERE e.id = $1',
    entry_table
  ) INTO out_rec USING NEW.out_entry_id;

  IF in_rec IS NULL OR out_rec IS NULL THEN
    RAISE EXCEPTION 'Referenced in_entry (%) or out_entry (%) not found', NEW.in_entry_id, NEW.out_entry_id;
  END IF;

  IF in_rec.factory_id <> out_rec.factory_id THEN
    RAISE EXCEPTION 'Cross-factory pairing rejected: in_center factory % <> out_center factory %', 
      in_rec.factory_id, out_rec.factory_id;
  END IF;

  IF in_rec.type = 'void'::entry_type OR out_rec.type = 'void'::entry_type THEN
    RAISE EXCEPTION 'Cannot pair voided entries into a weighment';
  END IF;

  IF in_rec.vehicle_number = 'NO_PLATE_DETECTED' OR out_rec.vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Cannot pair NO_PLATE_DETECTED entries into a weighment';
  END IF;

  -- Auto-compute gross, tare, type
  NEW.gross := GREATEST(in_rec.weight, out_rec.weight);
  NEW.tare  := LEAST(in_rec.weight, out_rec.weight);
  NEW.type  := CASE
                 WHEN in_rec.weight > out_rec.weight THEN 'inbound'::weighment_type
                 WHEN in_rec.weight < out_rec.weight THEN 'outbound'::weighment_type
                 ELSE 'void'::weighment_type
               END;

  -- Sync paired entry types, writing only the rows whose type actually changes
  IF NEW.type = 'void'::weighment_type THEN
    EXECUTE format(
      'UPDATE public.%I SET type = ''void''::entry_type, updated_at = now()
        WHERE id IN ($1, $2) AND type <> ''void''::entry_type',
      entry_table
    ) USING NEW.in_entry_id, NEW.out_entry_id;
  ELSE
    EXECUTE format(
      'UPDATE public.%I SET type = ''in''::entry_type WHERE id = $1 AND type <> ''in''::entry_type',
      entry_table
    ) USING NEW.in_entry_id;

    EXECUTE format(
      'UPDATE public.%I SET type = ''out''::entry_type WHERE id = $1 AND type <> ''out''::entry_type',
      entry_table
    ) USING NEW.out_entry_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_automatic_weighments_auto_populate
  BEFORE INSERT OR UPDATE OF in_entry_id, out_entry_id ON automatic_weighments
  FOR EACH ROW EXECUTE FUNCTION trigger_weighments_auto_populate('automatic_entries');

CREATE TRIGGER trg_manual_weighments_auto_populate
  BEFORE INSERT OR UPDATE OF in_entry_id, out_entry_id ON manual_weighments
  FOR EACH ROW EXECUTE FUNCTION trigger_weighments_auto_populate('manual_entries');

-- Sequence reset procedures for database testing and seed isolation
CREATE OR REPLACE FUNCTION reset_table_sequence(p_table text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  seq_name text;
  max_id bigint;
BEGIN
  SELECT pg_get_serial_sequence(p_table, 'id') INTO seq_name;
  IF seq_name IS NOT NULL THEN
    EXECUTE format('SELECT COALESCE(MAX(id), 0) FROM %I', p_table) INTO max_id;
    -- setval, unlike ALTER SEQUENCE, needs no ownership, so service_role can run this.
    -- is_called = false on an empty table makes the next id 1.
    PERFORM setval(seq_name, GREATEST(max_id, 1), max_id > 0);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION reset_all_sequences()
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM reset_table_sequence('factories');
  PERFORM reset_table_sequence('centers');
  PERFORM reset_table_sequence('users');
  PERFORM reset_table_sequence('sessions');
  PERFORM reset_table_sequence('support_requests');
  PERFORM reset_table_sequence('automatic_entries');
  PERFORM reset_table_sequence('manual_entries');
  PERFORM reset_table_sequence('automatic_weighments');
  PERFORM reset_table_sequence('manual_weighments');
  PERFORM reset_table_sequence('automatic_changes');
  PERFORM reset_table_sequence('manual_changes');
END;
$$;

-- Takes the per-plate pairing locks create_automatic_entry takes, for every plate a plate
-- correction reads or writes. Sorted, so two corrections that share plates can't deadlock.
CREATE OR REPLACE FUNCTION lock_automatic_plates(p_factory_id int, p_plates text[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plate text;
BEGIN
  FOR v_plate IN SELECT DISTINCT plate FROM unnest(p_plates) AS plate WHERE plate IS NOT NULL ORDER BY plate LOOP
    PERFORM pg_advisory_xact_lock(p_factory_id, hashtext('automatic:' || v_plate));
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION lock_manual_plates(p_factory_id int, p_plates text[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plate text;
BEGIN
  FOR v_plate IN SELECT DISTINCT plate FROM unnest(p_plates) AS plate WHERE plate IS NOT NULL ORDER BY plate LOOP
    PERFORM pg_advisory_xact_lock(p_factory_id, hashtext('manual:' || v_plate));
  END LOOP;
END;
$$;

-- Correct vehicle plate on an automatic weighment and its paired entries (role & edit-once aware)
CREATE OR REPLACE FUNCTION correct_automatic_weighment_plate(
  p_weighment_id int,
  p_factory_id int,
  p_vehicle_number text,
  p_role role_enum,
  p_actor_id int,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_weighment RECORD;
  v_locked_plates text[];
BEGIN
  IF p_role NOT IN ('admin'::role_enum, 'manager'::role_enum, 'operator'::role_enum) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_vehicle_number IS NULL OR p_vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Vehicle number cannot be NO_PLATE_DETECTED';
  END IF;

  -- The plates must be locked before the rows, in the order create_automatic_entry uses, so a
  -- reading that arrives meanwhile can't pair against a plate this correction is changing.
  SELECT array_agg(e.vehicle_number) || p_vehicle_number
  INTO v_locked_plates
  FROM public.automatic_weighments w
  JOIN public.automatic_entries e ON e.id IN (w.in_entry_id, w.out_entry_id)
  WHERE w.id = p_weighment_id;
  PERFORM lock_automatic_plates(p_factory_id, v_locked_plates);

  SELECT
    w.id,
    w.in_entry_id,
    w.out_entry_id,
    w.type,
    w.created_at AS w_created_at,
    w.updated_at AS w_updated_at,
    ie.type AS in_type,
    ie.created_at AS in_created_at,
    ie.updated_at AS in_updated_at,
    ie.vehicle_number AS in_vehicle_number,
    oe.type AS out_type,
    oe.created_at AS out_created_at,
    oe.updated_at AS out_updated_at,
    oe.vehicle_number AS out_vehicle_number
  INTO v_weighment
  FROM public.automatic_weighments w
  JOIN public.automatic_entries ie ON ie.id = w.in_entry_id
  JOIN public.centers ic ON ic.id = ie.center_id
  JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
  WHERE w.id = p_weighment_id
    AND ic.factory_id = p_factory_id
  FOR UPDATE OF w, ie, oe;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Weighment not found';
  END IF;

  IF v_weighment.type = 'split'::weighment_type THEN
    RAISE EXCEPTION 'Weighment was split by a plate correction';
  END IF;

  IF NOT (v_weighment.in_vehicle_number = ANY (v_locked_plates)
          AND v_weighment.out_vehicle_number = ANY (v_locked_plates)) THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_weighment.type = 'void'::weighment_type
     OR v_weighment.in_type = 'void'::entry_type
     OR v_weighment.out_type = 'void'::entry_type THEN
    RAISE EXCEPTION 'Cannot correct plate on a voided weighment';
  END IF;

  IF p_role IN ('operator'::role_enum, 'manager'::role_enum) THEN
    IF v_weighment.w_created_at <> v_weighment.w_updated_at
       OR v_weighment.in_created_at <> v_weighment.in_updated_at
       OR v_weighment.out_created_at <> v_weighment.out_updated_at THEN
      RAISE EXCEPTION 'Plate has already been edited once';
    END IF;
  END IF;

  -- A correction that changes nothing must not use up the single edit or mark the record edited
  IF NOT EXISTS (
    SELECT 1
    FROM public.automatic_entries e
    WHERE e.id IN (v_weighment.in_entry_id, v_weighment.out_entry_id)
      AND e.vehicle_number <> p_vehicle_number
  ) THEN
    RAISE EXCEPTION 'Plate is unchanged';
  END IF;

  INSERT INTO public.automatic_changes
    (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
  SELECT e.id, p_weighment_id, p_weighment_id, 'plate_correction', e.type, e.vehicle_number, p_vehicle_number, p_reason, p_actor_id
  FROM public.automatic_entries e
  WHERE e.id IN (v_weighment.in_entry_id, v_weighment.out_entry_id)
    AND e.vehicle_number <> p_vehicle_number;

  UPDATE public.automatic_entries
  SET vehicle_number = p_vehicle_number
  WHERE id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);

  UPDATE public.automatic_weighments
  SET updated_at = now()
  WHERE id = p_weighment_id;
END;
$$;

-- Correct the plate on a single automatic entry. If it was linked, its weighment is marked
-- 'split' (kept, never deleted) and both entries are re-matched by plate (backward first, then
-- forward) among unlinked, non-void entries in the same factory. "Linked" always means in a
-- weighment that isn't split, read through active_in_entry_id / active_out_entry_id. Returns the
-- weighments created.
-- The corrected entry gets a 'plate_correction' row and, if it was linked, its former partner a
-- 'split' row; both carry the split weighment as weighment_id and the weighment the re-match put
-- each in (or NULL) as new_weighment_id. They are written after the re-match, so the table stays
-- insert-only. A candidate the re-match pulls in gets no row of its own (the new weighment's
-- history shows it through new_weighment_id); re-forming the same pair still splits the old
-- weighment and forms a new one.
CREATE OR REPLACE FUNCTION correct_automatic_entry_plate(
  p_entry_id int,
  p_factory_id int,
  p_vehicle_number text,
  p_role role_enum,
  p_actor_id int,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_entry RECORD;
  v_weighment RECORD;
  v_rematch_ids int[] := ARRAY[p_entry_id];
  v_id int;
  v_plate text;
  v_candidate_id int;
  v_weighment_id int;
  v_created_ids int[] := '{}';
  v_locked_plates text[];
BEGIN
  IF p_role NOT IN ('admin'::role_enum, 'manager'::role_enum, 'operator'::role_enum) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_vehicle_number IS NULL OR p_vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Vehicle number cannot be NO_PLATE_DETECTED';
  END IF;

  -- Lock the entry's plate, its partner's (re-matched below) and the new one before any row, in
  -- the order create_automatic_entry uses, so a reading that arrives meanwhile can't pair
  -- against a plate this correction is changing.
  SELECT array_agg(e.vehicle_number) || p_vehicle_number
  INTO v_locked_plates
  FROM public.automatic_entries e
  WHERE e.id = p_entry_id
     OR e.id IN (
       SELECT CASE WHEN w.in_entry_id = p_entry_id THEN w.out_entry_id ELSE w.in_entry_id END
       FROM public.automatic_weighments w
       WHERE (w.active_in_entry_id = p_entry_id OR w.active_out_entry_id = p_entry_id)
     );
  PERFORM lock_automatic_plates(p_factory_id, v_locked_plates);

  SELECT e.id, e.type, e.vehicle_number, e.created_at, e.updated_at
  INTO v_entry
  FROM public.automatic_entries e
  JOIN public.centers c ON c.id = e.center_id
  WHERE e.id = p_entry_id
    AND c.factory_id = p_factory_id
  FOR UPDATE OF e;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found';
  END IF;

  IF NOT (v_entry.vehicle_number = ANY (v_locked_plates)) THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_entry.type = 'void'::entry_type THEN
    RAISE EXCEPTION 'Cannot correct plate on a voided entry';
  END IF;

  IF p_role IN ('operator'::role_enum, 'manager'::role_enum)
     AND v_entry.created_at <> v_entry.updated_at THEN
    RAISE EXCEPTION 'Plate has already been edited once';
  END IF;

  -- A correction that changes nothing must not use up the single edit or mark the record edited
  IF v_entry.vehicle_number = p_vehicle_number THEN
    RAISE EXCEPTION 'Plate is unchanged';
  END IF;

  -- The partner's type is read before the reset below, for its 'split' row
  SELECT
    w.id,
    w.in_entry_id,
    w.out_entry_id,
    pe.id AS partner_id,
    pe.type AS partner_type,
    pe.vehicle_number AS partner_vehicle_number
  INTO v_weighment
  FROM public.automatic_weighments w
  JOIN public.automatic_entries pe
    ON pe.id = CASE WHEN w.in_entry_id = p_entry_id THEN w.out_entry_id ELSE w.in_entry_id END
  WHERE (w.active_in_entry_id = p_entry_id OR w.active_out_entry_id = p_entry_id)
  FOR UPDATE OF w, pe;

  IF v_weighment.id IS NOT NULL
     AND NOT (v_weighment.partner_vehicle_number = ANY (v_locked_plates)) THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_weighment.id IS NOT NULL THEN
    -- Only type changes, so trg_automatic_weighments_auto_populate (which fires on the entry
    -- columns) leaves the split weighment's figures as they were.
    UPDATE public.automatic_weighments
    SET type = 'split'::weighment_type
    WHERE id = v_weighment.id;

    UPDATE public.automatic_entries
    SET type = 'in'::entry_type
    WHERE id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);

    v_rematch_ids := v_rematch_ids || v_weighment.partner_id;
  END IF;

  UPDATE public.automatic_entries
  SET vehicle_number = p_vehicle_number
  WHERE id = p_entry_id;

  FOREACH v_id IN ARRAY v_rematch_ids LOOP
    -- Already re-paired (the edited entry matched its former partner)
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.automatic_weighments w
      WHERE (w.active_in_entry_id = v_id OR w.active_out_entry_id = v_id)
    );

    SELECT e.vehicle_number INTO v_plate FROM public.automatic_entries e WHERE e.id = v_id;

    SELECT e.id
    INTO v_candidate_id
    FROM public.automatic_entries e
    JOIN public.centers c ON c.id = e.center_id
    WHERE c.factory_id = p_factory_id
      AND e.vehicle_number = v_plate
      AND e.type <> 'void'::entry_type
      AND e.id < v_id
      AND NOT EXISTS (
        SELECT 1 FROM public.automatic_weighments w
        WHERE (w.active_in_entry_id = e.id OR w.active_out_entry_id = e.id)
      )
    ORDER BY e.id DESC
    LIMIT 1;

    IF v_candidate_id IS NULL THEN
      SELECT e.id
      INTO v_candidate_id
      FROM public.automatic_entries e
      JOIN public.centers c ON c.id = e.center_id
      WHERE c.factory_id = p_factory_id
        AND e.vehicle_number = v_plate
        AND e.type <> 'void'::entry_type
        AND e.id > v_id
        AND NOT EXISTS (
          SELECT 1 FROM public.automatic_weighments w
          WHERE (w.active_in_entry_id = e.id OR w.active_out_entry_id = e.id)
        )
      ORDER BY e.id ASC
      LIMIT 1;
    END IF;

    IF v_candidate_id IS NOT NULL THEN
      -- trg_automatic_weighments_auto_populate computes gross/tare/type and syncs entry types
      INSERT INTO public.automatic_weighments (in_entry_id, out_entry_id)
      VALUES (LEAST(v_id, v_candidate_id), GREATEST(v_id, v_candidate_id))
      RETURNING id INTO v_weighment_id;
      v_created_ids := v_created_ids || v_weighment_id;
    END IF;
  END LOOP;

  -- v_weighment.id stays NULL when the entry was unlinked; new_weighment_id is the weighment each
  -- entry is in now, after the re-match
  INSERT INTO public.automatic_changes
    (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
  SELECT
    x.entry_id,
    v_weighment.id,
    (
      SELECT w.id FROM public.automatic_weighments w
      WHERE (w.active_in_entry_id = x.entry_id OR w.active_out_entry_id = x.entry_id)
    ),
    x.action,
    x.entry_type,
    x.old_vehicle_number,
    x.new_vehicle_number,
    p_reason,
    p_actor_id
  FROM (
    VALUES
      (p_entry_id, 'plate_correction'::change_action, v_entry.type, v_entry.vehicle_number, p_vehicle_number, 1),
      (v_weighment.partner_id, 'split'::change_action, v_weighment.partner_type, NULL::text, NULL::text, 2)
  ) AS x(entry_id, action, entry_type, old_vehicle_number, new_vehicle_number, ord)
  WHERE x.entry_id IS NOT NULL
  ORDER BY x.ord;

  RETURN jsonb_build_object('weighment_ids', to_jsonb(v_created_ids));
END;
$$;

-- Onboards a factory with its first admin user and its centers in one transaction, so a failed
-- insert leaves nothing behind. The caller hashes every key and the password; p_centers is a
-- JSON array of {name, api_key_hash}. Returns the factory's id and name.
CREATE OR REPLACE FUNCTION create_factory(
  p_name text,
  p_api_key_hash text,
  p_admin_username text,
  p_admin_name text,
  p_admin_password_hash text,
  p_centers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_factory_id int;
BEGIN
  INSERT INTO public.factories (name, api_key_hash)
  VALUES (p_name, p_api_key_hash)
  RETURNING id INTO v_factory_id;

  INSERT INTO public.users (factory_id, username, name, role, password_hash)
  VALUES (v_factory_id, p_admin_username, p_admin_name, 'admin'::role_enum, p_admin_password_hash);

  INSERT INTO public.centers (factory_id, name, api_key_hash)
  SELECT v_factory_id, c.name, c.api_key_hash
  FROM jsonb_to_recordset(p_centers) AS c(name text, api_key_hash text);

  RETURN jsonb_build_object('id', v_factory_id, 'name', p_name);
END;
$$;

-- Removes expired sessions, at most one batch per call so a backlog never holds a long lock.
-- A pg_cron job (schema/10_jobs.sql) calls it hourly; an expired session is also removed when
-- its cookie is next used.
CREATE OR REPLACE FUNCTION delete_expired_sessions()
RETURNS int
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  c_batch_size CONSTANT int := 10000;
  v_deleted int;
BEGIN
  DELETE FROM public.sessions
  WHERE id IN (
    SELECT id FROM public.sessions WHERE expires_at < now() LIMIT c_batch_size
  );
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- Atomically mark an unlinked automatic entry as void
CREATE OR REPLACE FUNCTION void_automatic_entry(
  p_entry_id int,
  p_factory_id int,
  p_actor_id int,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plate text;
  v_entry RECORD;
BEGIN
  -- The plate is locked before the row, in the order create_automatic_entry uses, so a reading
  -- can't pair this entry into a weighment between the link check and the void.
  SELECT e.vehicle_number INTO v_plate FROM public.automatic_entries e WHERE e.id = p_entry_id;
  PERFORM lock_automatic_plates(p_factory_id, ARRAY[v_plate]);

  SELECT e.id, e.type, e.vehicle_number
  INTO v_entry
  FROM public.automatic_entries e
  JOIN public.centers c ON c.id = e.center_id
  WHERE e.id = p_entry_id
    AND c.factory_id = p_factory_id
  FOR UPDATE OF e;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found';
  END IF;

  IF v_entry.vehicle_number IS DISTINCT FROM v_plate THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_entry.type = 'void'::entry_type THEN
    RAISE EXCEPTION 'Entry is already voided';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.automatic_weighments w
    WHERE (w.active_in_entry_id = p_entry_id OR w.active_out_entry_id = p_entry_id)
  ) THEN
    RAISE EXCEPTION 'Entry is linked to a weighment and cannot be voided directly';
  END IF;

  UPDATE public.automatic_entries
  SET type = 'void'::entry_type, updated_at = now()
  WHERE id = p_entry_id;

  INSERT INTO public.automatic_changes (entry_id, action, entry_type, reason, actor_id)
  VALUES (p_entry_id, 'void', v_entry.type, p_reason, p_actor_id);
END;
$$;

-- Atomically mark an unlinked manual entry as void
CREATE OR REPLACE FUNCTION void_manual_entry(
  p_entry_id int,
  p_factory_id int,
  p_actor_id int,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plate text;
  v_entry RECORD;
BEGIN
  -- The plate is locked before the row, in the order create_manual_entry uses, so a reading
  -- can't pair this entry into a weighment between the link check and the void.
  SELECT e.vehicle_number INTO v_plate FROM public.manual_entries e WHERE e.id = p_entry_id;
  PERFORM lock_manual_plates(p_factory_id, ARRAY[v_plate]);

  SELECT e.id, e.type, e.vehicle_number
  INTO v_entry
  FROM public.manual_entries e
  JOIN public.centers c ON c.id = e.center_id
  WHERE e.id = p_entry_id
    AND c.factory_id = p_factory_id
  FOR UPDATE OF e;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found';
  END IF;

  IF v_entry.vehicle_number IS DISTINCT FROM v_plate THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_entry.type = 'void'::entry_type THEN
    RAISE EXCEPTION 'Entry is already voided';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.manual_weighments w
    WHERE w.in_entry_id = p_entry_id OR w.out_entry_id = p_entry_id
  ) THEN
    RAISE EXCEPTION 'Entry is linked to a weighment and cannot be voided directly';
  END IF;

  UPDATE public.manual_entries
  SET type = 'void'::entry_type
  WHERE id = p_entry_id;

  INSERT INTO public.manual_changes (entry_id, action, entry_type, reason, actor_id)
  VALUES (p_entry_id, 'void', v_entry.type, p_reason, p_actor_id);
END;
$$;

-- Atomically mark an automatic weighment and both paired entries as void
CREATE OR REPLACE FUNCTION void_automatic_weighment(
  p_weighment_id int,
  p_factory_id int,
  p_actor_id int,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plates text[];
  v_weighment RECORD;
BEGIN
  -- Plates before rows, as the pairing and plate-correction functions lock them, so two voids
  -- (or a void and a correction) of one weighment run one after the other.
  SELECT array_agg(e.vehicle_number)
  INTO v_plates
  FROM public.automatic_weighments w
  JOIN public.automatic_entries e ON e.id IN (w.in_entry_id, w.out_entry_id)
  WHERE w.id = p_weighment_id;
  PERFORM lock_automatic_plates(p_factory_id, v_plates);

  SELECT
    w.id,
    w.in_entry_id,
    w.out_entry_id,
    w.type,
    ie.vehicle_number AS in_vehicle_number,
    oe.vehicle_number AS out_vehicle_number
  INTO v_weighment
  FROM public.automatic_weighments w
  JOIN public.automatic_entries ie ON ie.id = w.in_entry_id
  JOIN public.centers ic ON ic.id = ie.center_id
  JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
  WHERE w.id = p_weighment_id
    AND ic.factory_id = p_factory_id
  FOR UPDATE OF w, ie, oe;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Weighment not found';
  END IF;

  IF v_weighment.type = 'split'::weighment_type THEN
    RAISE EXCEPTION 'Weighment was split by a plate correction';
  END IF;

  IF NOT (v_weighment.in_vehicle_number = ANY (v_plates)
          AND v_weighment.out_vehicle_number = ANY (v_plates)) THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_weighment.type = 'void'::weighment_type THEN
    RAISE EXCEPTION 'Weighment is already voided';
  END IF;

  UPDATE public.automatic_weighments
  SET type = 'void'::weighment_type
  WHERE id = p_weighment_id;

  -- Log before the update so entry_type records each entry's type before the void
  INSERT INTO public.automatic_changes (entry_id, weighment_id, new_weighment_id, action, entry_type, reason, actor_id)
  SELECT e.id, p_weighment_id, p_weighment_id, 'void', e.type, p_reason, p_actor_id
  FROM public.automatic_entries e
  WHERE e.id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);

  UPDATE public.automatic_entries
  SET type = 'void'::entry_type, updated_at = now()
  WHERE id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);
END;
$$;

-- Atomically mark a manual weighment and both paired entries as void
CREATE OR REPLACE FUNCTION void_manual_weighment(
  p_weighment_id int,
  p_factory_id int,
  p_actor_id int,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plates text[];
  v_weighment RECORD;
BEGIN
  -- Plates before rows, as the pairing and plate-correction functions lock them, so two voids
  -- (or a void and a correction) of one weighment run one after the other.
  SELECT array_agg(e.vehicle_number)
  INTO v_plates
  FROM public.manual_weighments w
  JOIN public.manual_entries e ON e.id IN (w.in_entry_id, w.out_entry_id)
  WHERE w.id = p_weighment_id;
  PERFORM lock_manual_plates(p_factory_id, v_plates);

  SELECT
    w.id,
    w.in_entry_id,
    w.out_entry_id,
    w.type,
    ie.vehicle_number AS in_vehicle_number,
    oe.vehicle_number AS out_vehicle_number
  INTO v_weighment
  FROM public.manual_weighments w
  JOIN public.manual_entries ie ON ie.id = w.in_entry_id
  JOIN public.centers ic ON ic.id = ie.center_id
  JOIN public.manual_entries oe ON oe.id = w.out_entry_id
  WHERE w.id = p_weighment_id
    AND ic.factory_id = p_factory_id
  FOR UPDATE OF w, ie, oe;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Weighment not found';
  END IF;

  IF NOT (v_weighment.in_vehicle_number = ANY (v_plates)
          AND v_weighment.out_vehicle_number = ANY (v_plates)) THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  IF v_weighment.type = 'void'::weighment_type THEN
    RAISE EXCEPTION 'Weighment is already voided';
  END IF;

  UPDATE public.manual_weighments
  SET type = 'void'::weighment_type
  WHERE id = p_weighment_id;

  -- Log before the update so entry_type records each entry's type before the void
  INSERT INTO public.manual_changes (entry_id, weighment_id, new_weighment_id, action, entry_type, reason, actor_id)
  SELECT e.id, p_weighment_id, p_weighment_id, 'void', e.type, p_reason, p_actor_id
  FROM public.manual_entries e
  WHERE e.id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);

  UPDATE public.manual_entries
  SET type = 'void'::entry_type
  WHERE id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);
END;
$$;

-- Atomically ingest a hardware reading: idempotent on idempotency_key; pairs it as an
-- out entry (creating the weighment) when the vehicle's latest non-void entry in the
-- factory is unlinked, otherwise records it as an in entry
CREATE OR REPLACE FUNCTION create_automatic_entry(
  p_center_id int,
  p_vehicle_number text,
  p_weight numeric,
  p_images text[],
  p_idempotency_key uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_vehicle_number text := COALESCE(p_vehicle_number, 'NO_PLATE_DETECTED');
  v_existing RECORD;
  v_factory_id int;
  v_candidate_id int;
  v_is_out boolean;
  v_entry_id int;
  v_weighment_id int;
BEGIN
  SELECT e.id, e.center_id, e.type, w.id AS weighment_id
  INTO v_existing
  FROM public.automatic_entries e
  LEFT JOIN public.automatic_weighments w
    ON w.active_in_entry_id = e.id OR w.active_out_entry_id = e.id
  WHERE e.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing.center_id <> p_center_id THEN
      RAISE EXCEPTION 'Idempotency key conflict';
    END IF;
    RETURN jsonb_build_object(
      'entry_id', v_existing.id,
      'type', v_existing.type,
      'weighment_id', v_existing.weighment_id,
      'created', false
    );
  END IF;

  SELECT c.factory_id INTO v_factory_id FROM public.centers c WHERE c.id = p_center_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Center not found';
  END IF;

  IF v_vehicle_number = 'NO_PLATE_DETECTED' THEN
    -- Serialize duplicate-key retries globally per idempotency key without blocking valid-plate matching
    PERFORM pg_advisory_xact_lock(
      hashtextextended('automatic_no_plate:' || p_idempotency_key::text, 0)
    );
  ELSE
    -- Serialize pairing per (factory_id, vehicle_number) across concurrent transactions
    PERFORM lock_automatic_plates(v_factory_id, ARRAY[v_vehicle_number]);
  END IF;

  -- Re-check idempotency key after acquiring lock in case a concurrent duplicate committed
  SELECT e.id, e.center_id, e.type, w.id AS weighment_id
  INTO v_existing
  FROM public.automatic_entries e
  LEFT JOIN public.automatic_weighments w
    ON w.active_in_entry_id = e.id OR w.active_out_entry_id = e.id
  WHERE e.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing.center_id <> p_center_id THEN
      RAISE EXCEPTION 'Idempotency key conflict';
    END IF;
    RETURN jsonb_build_object(
      'entry_id', v_existing.id,
      'type', v_existing.type,
      'weighment_id', v_existing.weighment_id,
      'created', false
    );
  END IF;

  IF v_vehicle_number = 'NO_PLATE_DETECTED' THEN
    INSERT INTO public.automatic_entries (center_id, vehicle_number, weight, images, idempotency_key, type)
    VALUES (p_center_id, v_vehicle_number, p_weight, p_images, p_idempotency_key, 'in'::entry_type)
    RETURNING id INTO v_entry_id;

    RETURN jsonb_build_object(
      'entry_id', v_entry_id,
      'type', 'in'::entry_type,
      'weighment_id', NULL,
      'created', true
    );
  END IF;

  SELECT e.id
  INTO v_candidate_id
  FROM public.automatic_entries e
  JOIN public.centers c ON c.id = e.center_id
  WHERE c.factory_id = v_factory_id
    AND e.vehicle_number = v_vehicle_number
    AND e.type <> 'void'::entry_type
  ORDER BY e.id DESC
  LIMIT 1;

  v_is_out := v_candidate_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.automatic_weighments w
    WHERE (w.active_in_entry_id = v_candidate_id OR w.active_out_entry_id = v_candidate_id)
  );

  INSERT INTO public.automatic_entries (center_id, vehicle_number, weight, images, idempotency_key, type)
  VALUES (
    p_center_id,
    v_vehicle_number,
    p_weight,
    p_images,
    p_idempotency_key,
    CASE WHEN v_is_out THEN 'out'::entry_type ELSE 'in'::entry_type END
  )
  RETURNING id INTO v_entry_id;

  IF v_is_out THEN
    -- trg_automatic_weighments_auto_populate computes gross/tare/type and syncs entry types
    INSERT INTO public.automatic_weighments (in_entry_id, out_entry_id)
    VALUES (v_candidate_id, v_entry_id)
    RETURNING id INTO v_weighment_id;
  END IF;

  RETURN jsonb_build_object(
    'entry_id', v_entry_id,
    'type', (SELECT e.type FROM public.automatic_entries e WHERE e.id = v_entry_id),
    'weighment_id', v_weighment_id,
    'created', true
  );
END;
$$;

-- Atomically record a manual weighment: in entry, out entry, and their pairing.
-- trg_manual_weighments_auto_populate computes gross/tare/type and syncs entry types.
CREATE OR REPLACE FUNCTION create_manual_weighment(
  p_factory_id int,
  p_creator_id int,
  p_vehicle_number text,
  p_in_center_id int,
  p_out_center_id int,
  p_in_weight numeric,
  p_out_weight numeric,
  p_in_images text[],
  p_out_images text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_center_count int;
  v_in_entry_id int;
  v_out_entry_id int;
  v_weighment_id int;
BEGIN
  SELECT count(*) INTO v_center_count
  FROM public.centers c
  WHERE c.id IN (p_in_center_id, p_out_center_id) AND c.factory_id = p_factory_id;

  IF v_center_count < 1 OR (p_in_center_id <> p_out_center_id AND v_center_count < 2) THEN
    RAISE EXCEPTION 'Center not found';
  END IF;

  INSERT INTO public.manual_entries (center_id, creator_id, vehicle_number, weight, images)
  VALUES (p_in_center_id, p_creator_id, p_vehicle_number, p_in_weight, p_in_images)
  RETURNING id INTO v_in_entry_id;

  INSERT INTO public.manual_entries (center_id, creator_id, vehicle_number, weight, images)
  VALUES (p_out_center_id, p_creator_id, p_vehicle_number, p_out_weight, p_out_images)
  RETURNING id INTO v_out_entry_id;

  INSERT INTO public.manual_weighments (in_entry_id, out_entry_id)
  VALUES (v_in_entry_id, v_out_entry_id)
  RETURNING id INTO v_weighment_id;

  RETURN jsonb_build_object(
    'weighment_id', v_weighment_id,
    'in_entry_id', v_in_entry_id,
    'out_entry_id', v_out_entry_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[]) TO service_role;

-- Record one manual reading. Pairs it as an out entry (creating the manual weighment) when the
-- plate's latest non-void manual entry in the factory is unlinked, otherwise records an in entry.
-- Rejects a repeat of the same reading (center, creator, plate and weight) within a minute.
CREATE OR REPLACE FUNCTION create_manual_entry(
  p_factory_id int,
  p_creator_id int,
  p_center_id int,
  p_vehicle_number text,
  p_weight numeric,
  p_images text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_candidate_id int;
  v_is_out boolean;
  v_entry_id int;
  v_weighment_id int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.centers c WHERE c.id = p_center_id AND c.factory_id = p_factory_id
  ) THEN
    RAISE EXCEPTION 'Center not found';
  END IF;

  -- Serialize pairing per (factory_id, vehicle_number) across concurrent transactions
  PERFORM lock_manual_plates(p_factory_id, ARRAY[p_vehicle_number]);

  -- The same reading sent again (a double submit, or a retry after a lost response) would pair
  -- with its own copy, and equal weights void both entries.
  IF EXISTS (
    SELECT 1
    FROM public.manual_entries e
    WHERE e.center_id = p_center_id
      AND e.creator_id = p_creator_id
      AND e.vehicle_number = p_vehicle_number
      AND e.weight = p_weight
      AND e.created_at > now() - interval '1 minute'
  ) THEN
    RAISE EXCEPTION 'Duplicate entry';
  END IF;

  SELECT e.id
  INTO v_candidate_id
  FROM public.manual_entries e
  JOIN public.centers c ON c.id = e.center_id
  WHERE c.factory_id = p_factory_id
    AND e.vehicle_number = p_vehicle_number
    AND e.type <> 'void'::entry_type
  ORDER BY e.id DESC
  LIMIT 1;

  v_is_out := v_candidate_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.manual_weighments w
    WHERE w.in_entry_id = v_candidate_id OR w.out_entry_id = v_candidate_id
  );

  INSERT INTO public.manual_entries (center_id, creator_id, vehicle_number, weight, images, type)
  VALUES (
    p_center_id,
    p_creator_id,
    p_vehicle_number,
    p_weight,
    p_images,
    CASE WHEN v_is_out THEN 'out'::entry_type ELSE 'in'::entry_type END
  )
  RETURNING id INTO v_entry_id;

  IF v_is_out THEN
    -- trg_manual_weighments_auto_populate computes gross/tare/type and syncs entry types
    INSERT INTO public.manual_weighments (in_entry_id, out_entry_id)
    VALUES (v_candidate_id, v_entry_id)
    RETURNING id INTO v_weighment_id;
  END IF;

  RETURN jsonb_build_object(
    'entry_id', v_entry_id,
    'type', (SELECT e.type FROM public.manual_entries e WHERE e.id = v_entry_id),
    'weighment_id', v_weighment_id
  );
END;
$$;

-- Compute dashboard entry counts, weighment counts and net weight (kg) for a factory and time
-- range in one query. Void entries and weighments are left out of every figure.
CREATE OR REPLACE FUNCTION get_dashboard_stats(
  p_factory_id int,
  p_from timestamptz,
  p_to timestamptz
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'automatic', jsonb_build_object(
      'inEntries', ae.in_entries,
      'outEntries', ae.out_entries,
      'inbound', aw.inbound,
      'outbound', aw.outbound,
      'inboundNet', aw.inbound_net,
      'outboundNet', aw.outbound_net
    ),
    'manual', jsonb_build_object(
      'inEntries', me.in_entries,
      'outEntries', me.out_entries,
      'inbound', mw.inbound,
      'outbound', mw.outbound,
      'inboundNet', mw.inbound_net,
      'outboundNet', mw.outbound_net
    ),
    'totals', jsonb_build_object(
      'entries', ae.in_entries + ae.out_entries + me.in_entries + me.out_entries,
      'weighments', aw.inbound + aw.outbound + mw.inbound + mw.outbound,
      'net', aw.inbound_net + aw.outbound_net + mw.inbound_net + mw.outbound_net
    )
  )
  FROM (
    SELECT
      COUNT(*) FILTER (WHERE e.type = 'in'::entry_type) AS in_entries,
      COUNT(*) FILTER (WHERE e.type = 'out'::entry_type) AS out_entries
    FROM public.automatic_entries e
    JOIN public.centers c ON c.id = e.center_id
    WHERE c.factory_id = p_factory_id
      AND e.created_at >= p_from
      AND e.created_at <= p_to
      AND e.type IN ('in'::entry_type, 'out'::entry_type)
  ) ae,
  (
    SELECT
      COUNT(*) FILTER (WHERE w.type = 'inbound'::weighment_type) AS inbound,
      COUNT(*) FILTER (WHERE w.type = 'outbound'::weighment_type) AS outbound,
      COALESCE(SUM(w.net) FILTER (WHERE w.type = 'inbound'::weighment_type), 0) AS inbound_net,
      COALESCE(SUM(w.net) FILTER (WHERE w.type = 'outbound'::weighment_type), 0) AS outbound_net
    FROM public.automatic_weighments w
    JOIN public.automatic_entries ie ON ie.id = w.in_entry_id
    JOIN public.centers ic ON ic.id = ie.center_id
    WHERE ic.factory_id = p_factory_id
      AND w.created_at >= p_from
      AND w.created_at <= p_to
  ) aw,
  (
    SELECT
      COUNT(*) FILTER (WHERE e.type = 'in'::entry_type) AS in_entries,
      COUNT(*) FILTER (WHERE e.type = 'out'::entry_type) AS out_entries
    FROM public.manual_entries e
    JOIN public.centers c ON c.id = e.center_id
    WHERE c.factory_id = p_factory_id
      AND e.created_at >= p_from
      AND e.created_at <= p_to
      AND e.type IN ('in'::entry_type, 'out'::entry_type)
  ) me,
  (
    SELECT
      COUNT(*) FILTER (WHERE w.type = 'inbound'::weighment_type) AS inbound,
      COUNT(*) FILTER (WHERE w.type = 'outbound'::weighment_type) AS outbound,
      COALESCE(SUM(w.net) FILTER (WHERE w.type = 'inbound'::weighment_type), 0) AS inbound_net,
      COALESCE(SUM(w.net) FILTER (WHERE w.type = 'outbound'::weighment_type), 0) AS outbound_net
    FROM public.manual_weighments w
    JOIN public.manual_entries ie ON ie.id = w.in_entry_id
    JOIN public.centers ic ON ic.id = ie.center_id
    WHERE ic.factory_id = p_factory_id
      AND w.created_at >= p_from
      AND w.created_at <= p_to
  ) mw;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_stats(int, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(int, timestamptz, timestamptz) TO service_role;

REVOKE ALL ON FUNCTION public.reset_table_sequence(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_table_sequence(text) TO service_role;

REVOKE ALL ON FUNCTION public.reset_all_sequences() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_all_sequences() TO service_role;

REVOKE ALL ON FUNCTION public.set_created_at_from_uuidv7() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_set_timestamp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_invalidate_sessions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_weighments_auto_populate() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_manual_entry(int, int, int, text, numeric, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manual_entry(int, int, int, text, numeric, text[]) TO service_role;

REVOKE ALL ON FUNCTION public.create_automatic_entry(int, text, numeric, text[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_automatic_entry(int, text, numeric, text[], uuid) TO service_role;

REVOKE ALL ON FUNCTION public.lock_automatic_plates(int, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_automatic_plates(int, text[]) TO service_role;
REVOKE ALL ON FUNCTION public.lock_manual_plates(int, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_manual_plates(int, text[]) TO service_role;

REVOKE ALL ON FUNCTION public.correct_automatic_weighment_plate(int, int, text, role_enum, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_automatic_weighment_plate(int, int, text, role_enum, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.correct_automatic_entry_plate(int, int, text, role_enum, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_automatic_entry_plate(int, int, text, role_enum, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.void_automatic_entry(int, int, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_automatic_entry(int, int, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.void_manual_entry(int, int, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_manual_entry(int, int, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.void_automatic_weighment(int, int, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_automatic_weighment(int, int, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.void_manual_weighment(int, int, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_manual_weighment(int, int, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.create_factory(text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_factory(text, text, text, text, text, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.delete_expired_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_expired_sessions() TO service_role;
-- ----------------------------------------------------------------------------
-- 7. Row Level Security (Deny-All for anon/authenticated; server uses service_role)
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
ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;


-- Objects created later (by migrations run as postgres) get no grants for anon or authenticated,
-- and new functions are not executable by PUBLIC: each one grants service_role explicitly.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
-- ----------------------------------------------------------------------------
-- 8. Storage Bucket & Policies Setup
-- Target Bucket: 'mesto'
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('mesto', 'mesto', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Allow read access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow insert access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow update access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow delete access for mesto bucket" ON storage.objects;

-- The bucket is public, so photos load by URL without any policy. Reading object rows
-- (listing the bucket) is limited to the server, so anon clients can't enumerate photos.
CREATE POLICY "Allow read access for mesto bucket"
ON storage.objects FOR SELECT TO service_role
USING (bucket_id = 'mesto');

CREATE POLICY "Allow insert access for mesto bucket"
ON storage.objects FOR INSERT TO service_role
WITH CHECK (
  bucket_id = 'mesto' AND
  name ~ '^[0-9]+/[^/]+$'
);

CREATE POLICY "Allow update access for mesto bucket"
ON storage.objects FOR UPDATE TO service_role
USING (bucket_id = 'mesto')
WITH CHECK (bucket_id = 'mesto');

CREATE POLICY "Allow delete access for mesto bucket"
ON storage.objects FOR DELETE TO service_role
USING (bucket_id = 'mesto');

-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';

-- ----------------------------------------------------------------------------
-- 9. Scheduled Jobs (pg_cron)
-- ----------------------------------------------------------------------------
-- Hourly; scheduling by name replaces an existing job of that name.
SELECT cron.schedule(
  'delete-expired-sessions',
  '0 * * * *',
  'SELECT public.delete_expired_sessions()'
);
