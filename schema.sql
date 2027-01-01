-- GENERATED FILE: do not edit. Edit the files in schema/ and run `pnpm schema:build`.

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
  email TEXT,
  receipt_images_per_row INT NOT NULL DEFAULT 2 CHECK (receipt_images_per_row BETWEEN 1 AND 2),
  -- How long an unpaired reading waits for its partner; up to a week
  pairing_wait_hours INT NOT NULL DEFAULT 24 CHECK (pairing_wait_hours BETWEEN 1 AND 168),
  api_key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_factories_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_factories_email CHECK (
    email IS NULL OR (
      email = lower(btrim(email))
      AND length(email) <= 254
      AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    )
  ),
  CONSTRAINT chk_factories_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);
CREATE UNIQUE INDEX idx_factories_email_unique
  ON factories (email)
  WHERE email IS NOT NULL;

-- Centers table
CREATE TABLE centers (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  -- shared by the centers that one Add Centers request in the onboarding panel added
  idempotency_key UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_centers_factory_name UNIQUE (factory_id, name),
  CONSTRAINT chk_centers_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_centers_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);
CREATE INDEX idx_centers_name_trgm ON centers USING gin (name gin_trgm_ops);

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

-- Support requests (free-text messages from staff, read in the onboarding panel)
CREATE TABLE support_requests (
  id SERIAL PRIMARY KEY,
  created_by INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_support_requests_message CHECK (length(trim(message)) BETWEEN 1 AND 2000)
);
CREATE INDEX idx_support_requests_created_by ON support_requests (created_by);
-- ----------------------------------------------------------------------------
-- 4. Weighment Tables: Automatic & Manual Entries, Weighments
-- ----------------------------------------------------------------------------

-- factory_id repeats the factory of the entry's center on every table below, set by the insert
-- triggers. Every read is for one factory, so each index that serves a list starts with it. Their
-- order is Postgres's default (NULLS FIRST when descending), which one index scan can read both
-- ways: a query that asks for NULLS LAST on a column that is never null can't use them.

-- Automatic Entries table (raw automated scale readings at centers)
CREATE TABLE automatic_entries (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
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
CREATE INDEX idx_automatic_entries_factory_created ON automatic_entries (factory_id, created_at DESC, id DESC) INCLUDE (type);
CREATE INDEX idx_automatic_entries_center_created ON automatic_entries (center_id, created_at DESC, id DESC);
CREATE INDEX idx_automatic_entries_factory_vehicle ON automatic_entries (factory_id, vehicle_number, created_at DESC, id DESC);
CREATE INDEX idx_automatic_entries_vehicle_trgm ON automatic_entries USING gin (vehicle_number gin_trgm_ops);

-- Manual Entries table (raw operator-entered scale readings at centers)
CREATE TABLE manual_entries (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  center_id INT NOT NULL REFERENCES centers(id) ON DELETE RESTRICT,
  creator_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  vehicle_number TEXT NOT NULL,
  weight DECIMAL(10, 2) NOT NULL CHECK (weight > 0),
  type entry_type NOT NULL DEFAULT 'in',
  images TEXT[] NOT NULL DEFAULT '{}',
  -- Sent by the form that recorded it, so sending the form again finds the entry
  idempotency_key UUID UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_manual_entries_vehicle CHECK (length(trim(vehicle_number)) BETWEEN 8 AND 11)
);
CREATE INDEX idx_manual_entries_factory_created ON manual_entries (factory_id, created_at DESC, id DESC) INCLUDE (type);
CREATE INDEX idx_manual_entries_center_created ON manual_entries (center_id, created_at DESC, id DESC);
CREATE INDEX idx_manual_entries_creator_id ON manual_entries (creator_id);
CREATE INDEX idx_manual_entries_factory_vehicle ON manual_entries (factory_id, vehicle_number, id DESC);
CREATE INDEX idx_manual_entries_vehicle_trgm ON manual_entries USING gin (vehicle_number gin_trgm_ops);

-- Automatic Weighments table (pairs automatic in-entry and out-entry)
CREATE TABLE automatic_weighments (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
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
CREATE INDEX idx_automatic_weighments_factory_created ON automatic_weighments (factory_id, created_at DESC, id DESC);
CREATE INDEX idx_automatic_weighments_factory_updated ON automatic_weighments (factory_id, updated_at, id);
CREATE INDEX idx_automatic_weighments_factory_gross ON automatic_weighments (factory_id, gross);
CREATE INDEX idx_automatic_weighments_factory_tare ON automatic_weighments (factory_id, tare);
CREATE INDEX idx_automatic_weighments_factory_net ON automatic_weighments (factory_id, net);

-- Manual Weighments table (pairs manual in-entry and out-entry)
CREATE TABLE manual_weighments (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  in_entry_id INT NOT NULL REFERENCES manual_entries(id) ON DELETE RESTRICT,
  out_entry_id INT NOT NULL REFERENCES manual_entries(id) ON DELETE RESTRICT,
  gross DECIMAL(10, 2) NOT NULL CHECK (gross > 0),
  tare  DECIMAL(10, 2) NOT NULL CHECK (tare >= 0),
  net   DECIMAL(10, 2) GENERATED ALWAYS AS (gross - tare) STORED,
  type  weighment_type NOT NULL,
  idempotency_key UUID UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_manual_weighments_in_entry UNIQUE (in_entry_id),
  CONSTRAINT uq_manual_weighments_out_entry UNIQUE (out_entry_id),
  CONSTRAINT chk_manual_weighments_distinct_entries CHECK (out_entry_id <> in_entry_id),
  CONSTRAINT chk_manual_weighments_gross_tare CHECK (gross >= tare),
  -- Manual weighments are never split (there is no manual entry plate correction)
  CONSTRAINT chk_manual_weighments_not_split CHECK (type <> 'split'::weighment_type)
);
CREATE INDEX idx_manual_weighments_factory_created ON manual_weighments (factory_id, created_at DESC, id DESC) INCLUDE (type, net);
CREATE INDEX idx_manual_weighments_factory_updated ON manual_weighments (factory_id, updated_at, id);
CREATE INDEX idx_manual_weighments_factory_gross ON manual_weighments (factory_id, gross);
CREATE INDEX idx_manual_weighments_factory_tare ON manual_weighments (factory_id, tare);
CREATE INDEX idx_manual_weighments_factory_net ON manual_weighments (factory_id, net);

-- Automatic changes: one row per entry affected by a void, a plate correction or a split.
-- Insert-only by convention: no function or route updates or deletes them, but the database
-- doesn't refuse it (scripts/test-seed clears them). weighment_id is the weighment the entry was
-- in before the change and new_weighment_id the one it is in after (each NULL when there is none):
--   weighment void: both the weighment's id;
--   weighment plate correction: its id -> its id again, or the one the re-pairing put the entry in;
--   entry void (only unlinked entries): both NULL;
--   plate correction of an unlinked entry: NULL -> the weighment the re-pairing put it in;
--   plate correction of a paired entry: its weighment -> the one the re-pairing put it in;
--   split: a plate correction re-pairs the readings of both plates, and each weighment that is no
--     longer right is marked 'split' (kept, never deleted). Every entry in one, apart from the
--     corrected ones, gets a 'split' row: the split weighment -> the one it is in now.
-- An entry that was unpaired before the re-pairing gets no row of its own; the new weighment's
-- history shows how it was formed through new_weighment_id.
CREATE TABLE automatic_changes (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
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
CREATE INDEX idx_automatic_changes_entry_id_id ON automatic_changes (entry_id, id);
CREATE INDEX idx_automatic_changes_weighment_id ON automatic_changes (weighment_id)
  WHERE weighment_id IS NOT NULL;
CREATE INDEX idx_automatic_changes_new_weighment_id ON automatic_changes (new_weighment_id)
  WHERE new_weighment_id IS NOT NULL;
CREATE INDEX idx_automatic_changes_actor_id ON automatic_changes (actor_id);
CREATE INDEX idx_automatic_changes_factory_created ON automatic_changes (factory_id, created_at DESC, id DESC);
CREATE INDEX idx_automatic_changes_factory_id_id ON automatic_changes (factory_id, id);

-- Manual changes: one row per entry affected by a void or plate correction. Insert-only by the
-- same convention, with the same weighment_id / new_weighment_id meaning as automatic_changes.
-- Manual weighments are never split, so there are no 'split' rows.
CREATE TABLE manual_changes (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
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
CREATE INDEX idx_manual_changes_factory_created ON manual_changes (factory_id, created_at DESC, id DESC);
CREATE INDEX idx_manual_changes_factory_id_id ON manual_changes (factory_id, id);
-- ----------------------------------------------------------------------------
-- 5. Views
-- ----------------------------------------------------------------------------

-- in_weight and out_weight are each entry's own reading. gross and tare say which is heavier
-- but not which came first once a weighment is void. They are the last columns so that
-- CREATE OR REPLACE VIEW can add them in place.
-- The manual view's in_entry_updated_at and out_entry_updated_at were added later, so they come
-- after the weights.
-- The join to the out entry repeats the factory, which both rows always share, so that a list
-- sorted by out_time can walk the factory's entries by time. The in entry's join doesn't: Postgres
-- takes each repeat for a filter, expects too few rows and then sorts the whole factory.

-- Security invoker view joining paired automatic weighments with in/out entries & centers.
-- A split weighment's vehicle_number is the plate it had when it was split, not its entries' current
-- plates: the old plate of its in entry's first plate correction from the split on, if any.
CREATE OR REPLACE VIEW automatic_weighments_view WITH (security_invoker = true) AS
SELECT
  w.id,
  w.factory_id,
  w.in_entry_id,
  w.out_entry_id,
  CASE
    WHEN w.type = 'split'::weighment_type THEN COALESCE(
      (
        SELECT l.old_vehicle_number
        FROM public.automatic_changes l
        WHERE l.entry_id = w.in_entry_id
          AND l.action = 'plate_correction'::change_action
          AND l.id >= (
            SELECT min(s.id)
            FROM public.automatic_changes s
            WHERE s.weighment_id = w.id
              AND s.new_weighment_id IS DISTINCT FROM w.id
          )
        ORDER BY l.id
        LIMIT 1
      ),
      ie.vehicle_number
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
  ie.created_at AS in_entry_created_at,
  ie.updated_at AS in_entry_updated_at,
  oe.created_at AS out_entry_created_at,
  oe.updated_at AS out_entry_updated_at,
  COALESCE((
    SELECT jsonb_agg(
      to_jsonb(l) - 'factory_id'
        || jsonb_build_object('actor_name', lu.name, 'actor_username', lu.username, 'actor_role', lu.role)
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
JOIN public.automatic_entries oe ON oe.id = w.out_entry_id AND oe.factory_id = w.factory_id
JOIN public.centers oc ON oc.id = oe.center_id;

-- Security invoker view joining paired manual weighments with in/out entries, centers & creators
CREATE OR REPLACE VIEW manual_weighments_view WITH (security_invoker = true) AS
SELECT
  w.id,
  w.factory_id,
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
      to_jsonb(l) - 'factory_id'
        || jsonb_build_object('actor_name', lu.name, 'actor_username', lu.username, 'actor_role', lu.role)
      ORDER BY l.created_at DESC, l.id DESC
    )
    FROM public.manual_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    -- Manual changes are only voids: a voided entry is never paired later, and a weighment's
    -- void names it here.
    WHERE l.weighment_id = w.id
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
JOIN public.manual_entries oe ON oe.id = w.out_entry_id AND oe.factory_id = w.factory_id
JOIN public.centers oc ON oc.id = oe.center_id
JOIN public.users ou ON ou.id = oe.creator_id;

-- Entry views: an entry is either the in entry (wi) or the out entry (wo) of its weighment.
-- Every LEFT JOIN is a plain equality on a unique key, so the planner drops the ones a query
-- doesn't read (notably the row count behind each page).
-- changes is the record's own history, newest first, so the tables know which rows have one
-- without a second request. Each item is the *_changes row (without the factory, which is the
-- record's) plus its actor, so a column added to those tables also reaches recordChangeSchema,
-- which must accept it. On automatic_weighments_view, a weighment's history is every change
-- whose weighment_id or new_weighment_id is the weighment (so a split weighment keeps the
-- correction that split it, and a weighment formed by a re-match shows the correction that formed
-- it), plus changes made while unpaired that precede the entry's next weighment-naming change row,
-- or belong to its current unsplit weighment.
-- The automatic view joins on active_in_entry_id / active_out_entry_id, which are NULL on a split
-- weighment, so an entry still has one row, for the weighment it is in now, and the joins stay
-- on unique keys. Manual weighments are never split, so the manual view joins the entry ids.
-- weighment is the entry's full weighment row (as its weighments view returns it), so the tables
-- can show the weighment, and the entry's partner, without a second request. It is the last
-- column so that CREATE OR REPLACE VIEW can add it in place, and the weighment views come first
-- because the entry views read them.

-- Security invoker view exposing automatic entries with center and weighment details
CREATE OR REPLACE VIEW automatic_entries_view WITH (security_invoker = true) AS
SELECT
  e.id,
  e.factory_id,
  e.center_id,
  c.name AS center_name,
  e.vehicle_number,
  e.weight,
  e.type,
  COALESCE(wi.id, wo.id) AS weighment_id,
  e.images,
  COALESCE((
    SELECT jsonb_agg(
      to_jsonb(l) - 'factory_id'
        || jsonb_build_object('actor_name', lu.name, 'actor_username', lu.username, 'actor_role', lu.role)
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
LEFT JOIN public.automatic_weighments wo ON wo.active_out_entry_id = e.id;

-- Security invoker view exposing manual entries with center, creator, and weighment details
CREATE OR REPLACE VIEW manual_entries_view WITH (security_invoker = true) AS
SELECT
  e.id,
  e.factory_id,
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
  e.images,
  COALESCE((
    SELECT jsonb_agg(
      to_jsonb(l) - 'factory_id'
        || jsonb_build_object('actor_name', lu.name, 'actor_username', lu.username, 'actor_role', lu.role)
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
LEFT JOIN public.manual_weighments wo ON wo.out_entry_id = e.id;

-- Changes views: entry is the changed entry's full row (as its entries view returns it), which
-- embeds the entry's current weighment. weighment and new_weighment are the full weighments view
-- rows of the weighment the entry was in before the change and the one it is in after (NULL when
-- there is none), so the Changes page can open either without a second request. All three are
-- scalar subqueries, not joins, so Postgres builds them only for the rows a page returns. New
-- columns go last so that CREATE OR REPLACE VIEW can add them in place, and the entry and
-- weighment views come first because the changes views read them.

-- Security invoker view exposing automatic changes with center and actor details
CREATE OR REPLACE VIEW automatic_changes_view WITH (security_invoker = true) AS
SELECT
  l.id,
  l.factory_id,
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
  (SELECT to_jsonb(ev) FROM public.automatic_entries_view ev WHERE ev.id = l.entry_id) AS entry,
  l.new_weighment_id,
  (SELECT to_jsonb(wv) FROM public.automatic_weighments_view wv WHERE wv.id = l.weighment_id) AS weighment,
  (SELECT to_jsonb(wv) FROM public.automatic_weighments_view wv WHERE wv.id = l.new_weighment_id) AS new_weighment
FROM public.automatic_changes l
JOIN public.automatic_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

-- Security invoker view exposing manual changes with center and actor details
CREATE OR REPLACE VIEW manual_changes_view WITH (security_invoker = true) AS
SELECT
  l.id,
  l.factory_id,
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
  (SELECT to_jsonb(ev) FROM public.manual_entries_view ev WHERE ev.id = l.entry_id) AS entry,
  l.new_weighment_id,
  (SELECT to_jsonb(wv) FROM public.manual_weighments_view wv WHERE wv.id = l.weighment_id) AS weighment,
  (SELECT to_jsonb(wv) FROM public.manual_weighments_view wv WHERE wv.id = l.new_weighment_id) AS new_weighment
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
-- 6. Triggers
-- ----------------------------------------------------------------------------

-- The time a UUIDv7 carries
CREATE OR REPLACE FUNCTION uuidv7_timestamp(p_uuid uuid)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  raw bytea;
  ms_epoch bigint;
BEGIN
  -- First 48 bits of a UUIDv7 = Unix epoch milliseconds. Works on PG < 18,
  -- where uuid_extract_timestamp() returns NULL for v7.
  raw := uuid_send(p_uuid);
  ms_epoch := (get_byte(raw, 0)::bigint << 40)
            | (get_byte(raw, 1)::bigint << 32)
            | (get_byte(raw, 2)::bigint << 24)
            | (get_byte(raw, 3)::bigint << 16)
            | (get_byte(raw, 4)::bigint << 8)
            |  get_byte(raw, 5)::bigint;
  RETURN to_timestamp(ms_epoch / 1000.0);
END;
$$;

-- An automatic entry is timestamped by its reading: created_at comes from its UUIDv7 idempotency
-- key, unless the insert gives one, as create_automatic_entry does
CREATE OR REPLACE FUNCTION set_created_at_from_uuidv7()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' OR NEW.created_at IS NULL THEN
    NEW.created_at := uuidv7_timestamp(NEW.idempotency_key);
  END IF;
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

-- factory_id is always the center's factory, whatever the insert says. A weighment's is set by
-- trigger_weighments_auto_populate.
CREATE OR REPLACE FUNCTION trigger_set_entry_factory()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  SELECT c.factory_id INTO NEW.factory_id FROM public.centers c WHERE c.id = NEW.center_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_automatic_entries_factory
  BEFORE INSERT ON automatic_entries FOR EACH ROW EXECUTE FUNCTION trigger_set_entry_factory();

CREATE TRIGGER trg_manual_entries_factory
  BEFORE INSERT ON manual_entries FOR EACH ROW EXECUTE FUNCTION trigger_set_entry_factory();

CREATE OR REPLACE FUNCTION trigger_set_change_factory()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  EXECUTE format('SELECT e.factory_id FROM public.%I e WHERE e.id = $1', TG_ARGV[0])
  INTO NEW.factory_id USING NEW.entry_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_automatic_changes_factory
  BEFORE INSERT ON automatic_changes
  FOR EACH ROW EXECUTE FUNCTION trigger_set_change_factory('automatic_entries');

CREATE TRIGGER trg_manual_changes_factory
  BEFORE INSERT ON manual_changes
  FOR EACH ROW EXECUTE FUNCTION trigger_set_change_factory('manual_entries');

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
  v_entry_sql text;
BEGIN
  IF entry_table NOT IN ('automatic_entries', 'manual_entries') THEN
    RAISE EXCEPTION 'Invalid entry table argument: %', entry_table;
  END IF;

  v_entry_sql := format(
    'SELECT e.weight, e.vehicle_number, e.type, e.factory_id FROM public.%I e WHERE e.id = $1',
    entry_table
  );
  EXECUTE v_entry_sql INTO in_rec USING NEW.in_entry_id;
  EXECUTE v_entry_sql INTO out_rec USING NEW.out_entry_id;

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

  NEW.factory_id := in_rec.factory_id;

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
-- ----------------------------------------------------------------------------
-- 7. Functions
-- ----------------------------------------------------------------------------

-- automatic_* and manual_* functions are deliberate twins: a table name can't be a parameter
-- without dynamic SQL, and their bodies differ in small real ways. Edit both.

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
  IF seq_name IS NULL THEN RETURN; END IF;
  EXECUTE format('SELECT COALESCE(MAX(id), 0) FROM %I', p_table) INTO max_id;
  -- setval, unlike ALTER SEQUENCE, needs no ownership, so service_role can run this.
  -- is_called = false on an empty table makes the next id 1.
  PERFORM setval(seq_name, GREATEST(max_id, 1), max_id > 0);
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

-- Takes the pairing lock of every given plate in one mode ('automatic' or 'manual'), so entries,
-- plate corrections and voids of a plate wait for each other. Sorted, so two callers that share
-- plates can't deadlock.
CREATE OR REPLACE FUNCTION lock_plates(p_mode text, p_factory_id int, p_plates text[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_plate text;
BEGIN
  FOR v_plate IN SELECT DISTINCT plate FROM unnest(p_plates) AS plate WHERE plate IS NOT NULL ORDER BY plate LOOP
    PERFORM pg_advisory_xact_lock(p_factory_id, hashtext(p_mode || ':' || v_plate));
  END LOOP;
END;
$$;

-- Correct the plate on both entries of an automatic weighment (role & edit-once aware), then
-- re-pair the readings of the old and the new plate as correct_automatic_entry_plate does. The
-- weighment is kept when its two readings are still each other's partner under the new plate.
-- Returns the weighments created and split.
CREATE OR REPLACE FUNCTION correct_automatic_weighment_plate(
  p_weighment_id int,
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
  v_weighment RECORD;
  v_from RECORD;
  v_corrected_ids int[];
  v_split_ids int[] := '{}';
  v_created_ids int[] := '{}';
  v_locked_plates text[];
BEGIN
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
  PERFORM lock_plates('automatic', p_factory_id, v_locked_plates);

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

  IF p_role IN ('operator'::role_enum, 'manager'::role_enum)
     AND (v_weighment.w_created_at <> v_weighment.w_updated_at
          OR v_weighment.in_created_at <> v_weighment.in_updated_at
          OR v_weighment.out_created_at <> v_weighment.out_updated_at) THEN
    RAISE EXCEPTION 'Plate has already been edited once';
  END IF;

  SELECT array_agg(e.id)
  INTO v_corrected_ids
  FROM public.automatic_entries e
  WHERE e.id IN (v_weighment.in_entry_id, v_weighment.out_entry_id)
    AND e.vehicle_number <> p_vehicle_number;

  -- A correction that changes nothing must not use up the single edit or mark the record edited
  IF v_corrected_ids IS NULL THEN
    RAISE EXCEPTION 'Plate is unchanged';
  END IF;

  UPDATE public.automatic_entries
  SET vehicle_number = p_vehicle_number
  WHERE id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);

  UPDATE public.automatic_weighments
  SET updated_at = now()
  WHERE id = p_weighment_id;

  SELECT e.created_at, e.id
  INTO v_from
  FROM public.automatic_entries e
  WHERE e.id IN (v_weighment.in_entry_id, v_weighment.out_entry_id)
  ORDER BY e.created_at, e.id
  LIMIT 1;

  SELECT r.p_split_ids, r.p_created_ids
  INTO v_split_ids, v_created_ids
  FROM repair_automatic_pairs(
    p_factory_id, v_weighment.in_vehicle_number, v_from.created_at, v_from.id, v_split_ids, v_created_ids
  ) r;

  SELECT r.p_split_ids, r.p_created_ids
  INTO v_split_ids, v_created_ids
  FROM repair_automatic_pairs(
    p_factory_id, p_vehicle_number, v_from.created_at, v_from.id, v_split_ids, v_created_ids
  ) r;

  INSERT INTO public.automatic_changes
    (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
  SELECT
    side.entry_id,
    p_weighment_id,
    (
      SELECT w.id FROM public.automatic_weighments w
      WHERE (w.active_in_entry_id = side.entry_id OR w.active_out_entry_id = side.entry_id)
    ),
    'plate_correction'::change_action,
    side.entry_type,
    side.vehicle_number,
    p_vehicle_number,
    p_reason,
    p_actor_id
  FROM (
    VALUES
      (v_weighment.in_entry_id, v_weighment.in_type, v_weighment.in_vehicle_number),
      (v_weighment.out_entry_id, v_weighment.out_type, v_weighment.out_vehicle_number)
  ) AS side(entry_id, entry_type, vehicle_number)
  WHERE side.entry_id = ANY (v_corrected_ids)
  ORDER BY side.entry_type;

  PERFORM log_automatic_splits(v_split_ids, v_corrected_ids, p_reason, p_actor_id);

  RETURN jsonb_build_object(
    'weighment_ids', to_jsonb(v_created_ids),
    'split_weighment_ids', to_jsonb(v_split_ids)
  );
END;
$$;

-- How long an unpaired reading waits for its partner: the factory's own setting. A reading older
-- than this is never paired, so a missed exit can't flip the vehicle's next visit.
CREATE OR REPLACE FUNCTION pairing_wait(p_factory_id int)
RETURNS interval
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT make_interval(hours => f.pairing_wait_hours) FROM public.factories f WHERE f.id = p_factory_id;
$$;

-- The manual entry that the plate's next manual reading would pair with: its latest non-void one,
-- if that is unpaired and within the factory's pairing wait. Call it with the plate locked.
CREATE OR REPLACE FUNCTION open_manual_entry(p_factory_id int, p_vehicle_number text)
RETURNS int
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT latest.id
  FROM (
    SELECT e.id, e.created_at
    FROM public.manual_entries e
    WHERE e.factory_id = p_factory_id
      AND e.vehicle_number = p_vehicle_number
      AND e.type <> 'void'::entry_type
    ORDER BY e.id DESC
    LIMIT 1
  ) latest
  WHERE latest.created_at >= now() - pairing_wait(p_factory_id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.manual_weighments w
      WHERE w.in_entry_id = latest.id OR w.out_entry_id = latest.id
    );
$$;

-- Marks weighments split (kept, never deleted) and their entries unpaired. Returns the ids of the
-- ones that weren't split already.
CREATE OR REPLACE FUNCTION split_automatic_weighments(p_ids int[])
RETURNS int[]
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_split_ids int[];
BEGIN
  -- Only type changes, so trg_automatic_weighments_auto_populate (which fires on the entry
  -- columns) leaves the split weighment's figures as they were.
  WITH split AS (
    UPDATE public.automatic_weighments
    SET type = 'split'::weighment_type
    WHERE id = ANY (p_ids) AND type <> 'split'::weighment_type
    RETURNING id
  )
  SELECT COALESCE(array_agg(id ORDER BY id), '{}') INTO v_split_ids FROM split;

  UPDATE public.automatic_entries e
  SET type = 'in'::entry_type
  FROM public.automatic_weighments w
  WHERE w.id = ANY (v_split_ids) AND e.id IN (w.in_entry_id, w.out_entry_id);

  RETURN v_split_ids;
END;
$$;

-- Re-pairs one plate's automatic readings in the order they were taken, after a plate correction
-- added a reading at (p_at, p_id) or took one away. It ends with the pairs the plate would have if
-- the reading had been right from the start: each open reading pairs with the next one, unless
-- the wait has passed or both weigh the same (a correction never voids anything, so those two
-- stay unpaired). It stops at the first later pair that starts in step, so pairs that are already
-- right are left alone. The caller holds the plate's lock.
-- Adds the weighments it splits and creates to the two arrays it is given.
CREATE OR REPLACE FUNCTION repair_automatic_pairs(
  p_factory_id int,
  p_plate text,
  p_at timestamptz,
  p_id int,
  INOUT p_split_ids int[],
  INOUT p_created_ids int[]
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_wait interval := pairing_wait(p_factory_id);
  v_start_at timestamptz := p_at;
  v_start_id int := p_id;
  v_previous RECORD;
  v_reading RECORD;
  v_open_id int;
  v_open_at timestamptz;
  v_open_weight numeric;
  v_open_weighment_id int;
  v_old_ids int[];
  v_weighment_id int;
BEGIN
  -- Start at the pair whose two readings lie on either side of the change, if there is one
  SELECT ie.created_at, ie.id
  INTO v_previous
  FROM public.automatic_entries ie
  JOIN public.automatic_weighments w ON w.active_in_entry_id = ie.id
  JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
  WHERE ie.factory_id = p_factory_id
    AND ie.vehicle_number = p_plate
    AND ie.type <> 'void'::entry_type
    AND (ie.created_at, ie.id) < (p_at, p_id)
    AND (oe.created_at, oe.id) > (p_at, p_id)
  ORDER BY ie.created_at, ie.id
  LIMIT 1;
  IF FOUND THEN
    v_start_at := v_previous.created_at;
    v_start_id := v_previous.id;
  END IF;

  -- and at the open readings right before that, which may now have a partner
  LOOP
    SELECT
      e.id,
      e.created_at,
      EXISTS (
        SELECT 1 FROM public.automatic_weighments w
        WHERE w.active_in_entry_id = e.id OR w.active_out_entry_id = e.id
      ) AS is_paired
    INTO v_previous
    FROM public.automatic_entries e
    WHERE e.factory_id = p_factory_id
      AND e.vehicle_number = p_plate
      AND e.type <> 'void'::entry_type
      AND (e.created_at, e.id) < (v_start_at, v_start_id)
    ORDER BY e.created_at DESC, e.id DESC
    LIMIT 1;
    EXIT WHEN NOT FOUND OR v_previous.is_paired OR v_previous.created_at < v_start_at - v_wait;
    v_start_at := v_previous.created_at;
    v_start_id := v_previous.id;
  END LOOP;

  -- The loop reads each entry's weighment as it was before the loop began
  FOR v_reading IN
    SELECT
      e.id,
      e.created_at,
      e.weight,
      COALESCE(wi.id, wo.id) AS weighment_id,
      wi.id IS NOT NULL AS starts_pair
    FROM public.automatic_entries e
    LEFT JOIN public.automatic_weighments wi ON wi.active_in_entry_id = e.id
    LEFT JOIN public.automatic_weighments wo ON wo.active_out_entry_id = e.id
    WHERE e.factory_id = p_factory_id
      AND e.vehicle_number = p_plate
      AND e.type <> 'void'::entry_type
      AND (e.created_at, e.id) >= (v_start_at, v_start_id)
    ORDER BY e.created_at, e.id
  LOOP
    IF v_open_id IS NOT NULL
       AND v_reading.created_at <= v_open_at + v_wait
       AND v_reading.weight <> v_open_weight THEN
      -- Already each other's partner when the ids match
      IF v_reading.weighment_id IS DISTINCT FROM v_open_weighment_id OR v_open_weighment_id IS NULL THEN
        v_old_ids := array_remove(ARRAY[v_open_weighment_id, v_reading.weighment_id], NULL);
        p_split_ids := p_split_ids || split_automatic_weighments(v_old_ids);

        INSERT INTO public.automatic_weighments (in_entry_id, out_entry_id)
        VALUES (v_open_id, v_reading.id)
        RETURNING id INTO v_weighment_id;
        p_created_ids := p_created_ids || v_weighment_id;
      END IF;
      v_open_id := NULL;
      CONTINUE;
    END IF;

    -- The open reading stays unpaired
    IF v_open_id IS NOT NULL AND v_open_weighment_id IS NOT NULL THEN
      p_split_ids := p_split_ids || split_automatic_weighments(ARRAY[v_open_weighment_id]);
    END IF;
    v_open_id := NULL;

    -- Back in step, unless a pair split above still has its later reading ahead
    EXIT WHEN v_reading.starts_pair
      AND (v_reading.created_at, v_reading.id) > (p_at, p_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.automatic_weighments w
        JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
        WHERE w.id = ANY (p_split_ids)
          AND oe.vehicle_number = p_plate
          AND (oe.created_at, oe.id) > (v_reading.created_at, v_reading.id)
      );

    v_open_id := v_reading.id;
    v_open_at := v_reading.created_at;
    v_open_weight := v_reading.weight;
    v_open_weighment_id := v_reading.weighment_id;
  END LOOP;

  IF v_open_id IS NOT NULL AND v_open_weighment_id IS NOT NULL THEN
    p_split_ids := p_split_ids || split_automatic_weighments(ARRAY[v_open_weighment_id]);
  END IF;
END;
$$;

-- Adds a 'split' change for every entry of the weighments a plate correction split, apart from the
-- corrected entries, whose own 'plate_correction' change says where they went. Called after the
-- re-pairing: new_weighment_id is the weighment each entry is in now.
CREATE OR REPLACE FUNCTION log_automatic_splits(
  p_split_ids int[],
  p_corrected_ids int[],
  p_reason text,
  p_actor_id int
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  -- In a weighment, the in entry's type is 'in' and the out entry's 'out', which is what each was
  -- before the split.
  INSERT INTO public.automatic_changes
    (entry_id, weighment_id, new_weighment_id, action, entry_type, reason, actor_id)
  SELECT
    side.entry_id,
    w.id,
    (
      SELECT n.id FROM public.automatic_weighments n
      WHERE (n.active_in_entry_id = side.entry_id OR n.active_out_entry_id = side.entry_id)
    ),
    'split'::change_action,
    side.entry_type,
    p_reason,
    p_actor_id
  FROM public.automatic_weighments w
  CROSS JOIN LATERAL (
    VALUES (w.in_entry_id, 'in'::entry_type), (w.out_entry_id, 'out'::entry_type)
  ) AS side(entry_id, entry_type)
  JOIN public.automatic_entries e ON e.id = side.entry_id
  WHERE w.id = ANY (p_split_ids) AND side.entry_id <> ALL (p_corrected_ids)
  ORDER BY e.created_at, e.id;
$$;

-- Correct the plate on a single automatic entry, then re-pair the readings of the old and the new
-- plate as if it had been read right the first time (repair_automatic_pairs). Weighments that are
-- no longer right are marked 'split' (kept, never deleted). "Linked" always means in a weighment
-- that isn't split, read through active_in_entry_id / active_out_entry_id. Returns the weighments
-- created and split.
-- The corrected entry gets a 'plate_correction' row and every other entry of a split weighment a
-- 'split' row; each carries the weighment the entry was in as weighment_id and the one it is in
-- now (or NULL) as new_weighment_id. They are written after the re-pairing, so the table stays
-- insert-only. An entry that wasn't in a weighment before gets no row of its own (the new
-- weighment's history shows it through new_weighment_id).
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
  v_from RECORD;
  v_split_ids int[] := '{}';
  v_created_ids int[] := '{}';
  v_locked_plates text[];
BEGIN
  IF p_vehicle_number IS NULL OR p_vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Vehicle number cannot be NO_PLATE_DETECTED';
  END IF;

  -- Lock the entry's plate, its partner's (re-paired below) and the new one before any row, in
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
  PERFORM lock_plates('automatic', p_factory_id, v_locked_plates);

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

  SELECT
    w.id,
    pe.id AS partner_id,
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
    v_split_ids := split_automatic_weighments(ARRAY[v_weighment.id]);
  END IF;

  UPDATE public.automatic_entries
  SET vehicle_number = p_vehicle_number
  WHERE id = p_entry_id;

  -- An unlinked entry took no other reading's partner, so its old plate needs no repair
  IF v_weighment.id IS NOT NULL THEN
    SELECT e.created_at, e.id
    INTO v_from
    FROM public.automatic_entries e
    WHERE e.id IN (p_entry_id, v_weighment.partner_id)
    ORDER BY e.created_at, e.id
    LIMIT 1;
    SELECT r.p_split_ids, r.p_created_ids
    INTO v_split_ids, v_created_ids
    FROM repair_automatic_pairs(
      p_factory_id, v_entry.vehicle_number, v_from.created_at, v_from.id, v_split_ids, v_created_ids
    ) r;
  END IF;

  SELECT r.p_split_ids, r.p_created_ids
  INTO v_split_ids, v_created_ids
  FROM repair_automatic_pairs(
    p_factory_id, p_vehicle_number, v_entry.created_at, p_entry_id, v_split_ids, v_created_ids
  ) r;

  -- v_weighment.id stays NULL when the entry was unlinked
  INSERT INTO public.automatic_changes
    (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
  VALUES (
    p_entry_id,
    v_weighment.id,
    (
      SELECT w.id FROM public.automatic_weighments w
      WHERE (w.active_in_entry_id = p_entry_id OR w.active_out_entry_id = p_entry_id)
    ),
    'plate_correction'::change_action,
    v_entry.type,
    v_entry.vehicle_number,
    p_vehicle_number,
    p_reason,
    p_actor_id
  );
  PERFORM log_automatic_splits(v_split_ids, ARRAY[p_entry_id], p_reason, p_actor_id);

  RETURN jsonb_build_object(
    'weighment_ids', to_jsonb(v_created_ids),
    'split_weighment_ids', to_jsonb(v_split_ids)
  );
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
  p_centers jsonb,
  p_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_factory_id int;
BEGIN
  INSERT INTO public.factories (name, email, api_key_hash)
  VALUES (p_name, NULLIF(lower(btrim(p_email)), ''), p_api_key_hash)
  RETURNING id INTO v_factory_id;

  INSERT INTO public.users (factory_id, username, name, role, password_hash)
  VALUES (v_factory_id, p_admin_username, p_admin_name, 'admin'::role_enum, p_admin_password_hash);

  INSERT INTO public.centers (factory_id, name, api_key_hash)
  SELECT v_factory_id, c.name, c.api_key_hash
  FROM jsonb_to_recordset(p_centers) AS c(name text, api_key_hash text);

  RETURN jsonb_build_object('id', v_factory_id, 'name', p_name);
END;
$$;

-- Makes one of a factory's admins an operator, but never its last admin. Returns the username.
CREATE OR REPLACE FUNCTION demote_factory_admin(p_factory_id int, p_user_id int)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_username text;
BEGIN
  -- One demotion per factory at a time, so two admins can't each be demoted because of the other.
  PERFORM 1 FROM public.factories WHERE id = p_factory_id FOR NO KEY UPDATE;

  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = p_user_id AND factory_id = p_factory_id AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'User is not an admin of this factory';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE id <> p_user_id AND factory_id = p_factory_id AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Factory needs at least one admin';
  END IF;

  UPDATE public.users SET role = 'operator'
  WHERE id = p_user_id AND factory_id = p_factory_id
  RETURNING username INTO v_username;
  RETURN v_username;
END;
$$;

-- Removes expired sessions, at most one batch per call so a backlog never holds a long lock.
-- A pg_cron job (schema/09_jobs.sql) calls it hourly; an expired session is also removed when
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
  PERFORM lock_plates('automatic', p_factory_id, ARRAY[v_plate]);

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
  PERFORM lock_plates('manual', p_factory_id, ARRAY[v_plate]);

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
  PERFORM lock_plates('automatic', p_factory_id, v_plates);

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
  PERFORM lock_plates('manual', p_factory_id, v_plates);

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

-- The response to a reading whose idempotency key is already stored (a device retry), or NULL
-- when the key is new. create_automatic_entry checks before and again after taking the plate
-- lock, in case a concurrent duplicate committed in between.
CREATE OR REPLACE FUNCTION automatic_entry_replay(p_idempotency_key uuid, p_center_id int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
BEGIN
  SELECT e.id, e.center_id, e.type, w.id AS weighment_id
  INTO v_existing
  FROM public.automatic_entries e
  LEFT JOIN public.automatic_weighments w
    ON w.active_in_entry_id = e.id OR w.active_out_entry_id = e.id
  WHERE e.idempotency_key = p_idempotency_key;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_existing.center_id <> p_center_id THEN
    RAISE EXCEPTION 'Idempotency key conflict';
  END IF;
  RETURN jsonb_build_object(
    'entry_id', v_existing.id,
    'type', v_existing.type,
    'weighment_id', v_existing.weighment_id,
    'created', false
  );
END;
$$;

-- Atomically ingest a hardware reading: idempotent on idempotency_key. Pairs it (creating the
-- weighment) with the reading taken right before it when that one is unpaired and within the
-- factory's pairing wait, otherwise records it as an in entry. Two readings of the same weight are
-- never paired, as in repair_automatic_pairs: pairing would void both, and a void reading's plate
-- can't be corrected. A reading that arrives late can also pair with the one right after it. One
-- taken between the two readings of a pair stays unpaired: a device upload has no person to record
-- the split under, so staff decide.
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
  -- The longest a scale is expected to stay offline
  c_max_offline CONSTANT interval := interval '30 days';
  v_vehicle_number text := COALESCE(p_vehicle_number, 'NO_PLATE_DETECTED');
  v_created_at timestamptz := uuidv7_timestamp(p_idempotency_key);
  v_replay jsonb;
  v_factory_id int;
  v_wait interval;
  v_candidate_id int;
  v_is_out boolean;
  v_entry_id int;
  v_weighment_id int;
BEGIN
  v_replay := automatic_entry_replay(p_idempotency_key, p_center_id);
  IF v_replay IS NOT NULL THEN
    RETURN v_replay;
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
    PERFORM lock_plates('automatic', v_factory_id, ARRAY[v_vehicle_number]);
  END IF;

  v_replay := automatic_entry_replay(p_idempotency_key, p_center_id);
  IF v_replay IS NOT NULL THEN
    RETURN v_replay;
  END IF;

  -- The key's time is the scale's own clock. A wrong clock would put the reading on the wrong side
  -- of its pair and flip the weighment's direction, so a time it can't have is replaced by the
  -- time the reading arrived. A clock that is slow by less than c_max_offline goes unnoticed: its
  -- readings look like those of a scale that was offline.
  IF v_created_at > now() OR v_created_at < now() - c_max_offline THEN
    v_created_at := now();
  END IF;

  -- Unread plates are never paired with each other.
  IF v_vehicle_number <> 'NO_PLATE_DETECTED' THEN
    v_wait := pairing_wait(v_factory_id);
    SELECT near.id
    INTO v_candidate_id
    FROM (
      (
        SELECT e.id, e.created_at, e.weight, 1 AS preference
        FROM public.automatic_entries e
        WHERE e.factory_id = v_factory_id
          AND e.vehicle_number = v_vehicle_number
          AND e.type <> 'void'::entry_type
          AND e.created_at <= v_created_at
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT 1
      )
      UNION ALL
      (
        SELECT e.id, e.created_at, e.weight, 2
        FROM public.automatic_entries e
        WHERE e.factory_id = v_factory_id
          AND e.vehicle_number = v_vehicle_number
          AND e.type <> 'void'::entry_type
          AND e.created_at > v_created_at
        ORDER BY e.created_at, e.id
        LIMIT 1
      )
    ) near
    WHERE near.created_at BETWEEN v_created_at - v_wait AND v_created_at + v_wait
      AND near.weight <> p_weight
      AND NOT EXISTS (
        SELECT 1
        FROM public.automatic_weighments w
        WHERE (w.active_in_entry_id = near.id OR w.active_out_entry_id = near.id)
      )
      -- Not taken between the two readings of a pair
      AND NOT EXISTS (
        SELECT 1
        FROM public.automatic_entries oe
        JOIN public.automatic_weighments w ON w.active_out_entry_id = oe.id
        JOIN public.automatic_entries ie ON ie.id = w.in_entry_id
        WHERE oe.factory_id = v_factory_id
          AND oe.vehicle_number = v_vehicle_number
          AND oe.type <> 'void'::entry_type
          AND oe.created_at > v_created_at
          AND ie.created_at <= v_created_at
      )
    ORDER BY near.preference
    LIMIT 1;
  END IF;

  v_is_out := v_candidate_id IS NOT NULL;

  INSERT INTO public.automatic_entries (center_id, vehicle_number, weight, images, idempotency_key, type, created_at)
  VALUES (
    p_center_id,
    v_vehicle_number,
    p_weight,
    p_images,
    p_idempotency_key,
    CASE WHEN v_is_out THEN 'out'::entry_type ELSE 'in'::entry_type END,
    v_created_at
  )
  RETURNING id INTO v_entry_id;

  IF v_is_out THEN
    -- trg_automatic_weighments_auto_populate computes gross/tare/type and syncs entry types
    -- The earlier reading is the in entry. created_at is when it was taken, which for a scale
    -- that was offline is not the order the readings arrived in.
    INSERT INTO public.automatic_weighments (in_entry_id, out_entry_id)
    SELECT p.ids[1], p.ids[2]
    FROM (
      SELECT array_agg(e.id ORDER BY e.created_at, e.id) AS ids
      FROM public.automatic_entries e
      WHERE e.id IN (v_entry_id, v_candidate_id)
    ) p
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
-- A repeat with the same idempotency key (the form sent again) returns the weighment already
-- saved, however late it comes. Without a key, a repeat of the same weighment (creator, plate,
-- centers and weights) is rejected within a minute.
-- While the plate has an open manual entry, nothing is saved and its id is returned, unless it is
-- p_kept_open_entry_id: this weighment would end that entry's chance to pair, so staff choose.
CREATE OR REPLACE FUNCTION create_manual_weighment(
  p_factory_id int,
  p_creator_id int,
  p_vehicle_number text,
  p_in_center_id int,
  p_out_center_id int,
  p_in_weight numeric,
  p_out_weight numeric,
  p_in_images text[],
  p_out_images text[],
  p_idempotency_key uuid DEFAULT NULL,
  p_kept_open_entry_id int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_center_count int;
  v_existing RECORD;
  v_open_entry_id int;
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

  -- Serialize per (factory_id, vehicle_number), so a repeat sees the weighment it repeats
  PERFORM lock_plates('manual', p_factory_id, ARRAY[p_vehicle_number]);

  SELECT
    w.id,
    w.in_entry_id,
    w.out_entry_id,
    (w.factory_id, ie.creator_id, ie.vehicle_number, ie.center_id, oe.center_id, ie.weight, oe.weight)
      = (p_factory_id, p_creator_id, p_vehicle_number, p_in_center_id, p_out_center_id, p_in_weight, p_out_weight)
      AS is_repeat
  INTO v_existing
  FROM public.manual_weighments w
  JOIN public.manual_entries ie ON ie.id = w.in_entry_id
  JOIN public.manual_entries oe ON oe.id = w.out_entry_id
  WHERE w.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF NOT v_existing.is_repeat THEN
      RAISE EXCEPTION 'Idempotency key conflict' USING DETAIL = v_existing.id;
    END IF;
    RETURN jsonb_build_object(
      'weighment_id', v_existing.id,
      'in_entry_id', v_existing.in_entry_id,
      'out_entry_id', v_existing.out_entry_id,
      'created', false
    );
  END IF;

  -- The same weighment sent again (a double submit, or a retry after a lost response) would be
  -- recorded twice. A voided one doesn't count: it can be entered again at once.
  IF EXISTS (
    SELECT 1
    FROM public.manual_weighments w
    JOIN public.manual_entries ie ON ie.id = w.in_entry_id
    JOIN public.manual_entries oe ON oe.id = w.out_entry_id
    WHERE w.type <> 'void'::weighment_type
      AND ie.creator_id = p_creator_id
      AND oe.creator_id = p_creator_id
      AND ie.vehicle_number = p_vehicle_number
      AND oe.vehicle_number = p_vehicle_number
      AND ie.center_id = p_in_center_id
      AND oe.center_id = p_out_center_id
      AND ie.weight = p_in_weight
      AND oe.weight = p_out_weight
      AND w.created_at > now() - interval '1 minute'
  ) THEN
    RAISE EXCEPTION 'Duplicate weighment';
  END IF;

  v_open_entry_id := open_manual_entry(p_factory_id, p_vehicle_number);
  IF v_open_entry_id IS NOT NULL AND v_open_entry_id IS DISTINCT FROM p_kept_open_entry_id THEN
    RETURN jsonb_build_object('open_entry_id', v_open_entry_id);
  END IF;

  INSERT INTO public.manual_entries (center_id, creator_id, vehicle_number, weight, images)
  VALUES (p_in_center_id, p_creator_id, p_vehicle_number, p_in_weight, p_in_images)
  RETURNING id INTO v_in_entry_id;

  INSERT INTO public.manual_entries (center_id, creator_id, vehicle_number, weight, images)
  VALUES (p_out_center_id, p_creator_id, p_vehicle_number, p_out_weight, p_out_images)
  RETURNING id INTO v_out_entry_id;

  INSERT INTO public.manual_weighments (in_entry_id, out_entry_id, idempotency_key)
  VALUES (v_in_entry_id, v_out_entry_id, p_idempotency_key)
  RETURNING id INTO v_weighment_id;

  RETURN jsonb_build_object(
    'weighment_id', v_weighment_id,
    'in_entry_id', v_in_entry_id,
    'out_entry_id', v_out_entry_id,
    'created', true
  );
END;
$$;

-- Record one manual reading. Pairs it as an out entry (creating the manual weighment) when the
-- plate's latest non-void manual entry in the factory is unlinked and within the factory's pairing
-- wait, otherwise records an in entry.
-- A repeat with the same idempotency key (the form sent again) returns the entry already saved,
-- however late it comes. Without a key, a repeat of the same reading (center, creator, plate and
-- weight) is rejected within a minute.
CREATE OR REPLACE FUNCTION create_manual_entry(
  p_factory_id int,
  p_creator_id int,
  p_center_id int,
  p_vehicle_number text,
  p_weight numeric,
  p_images text[],
  p_idempotency_key uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_open_entry_id int;
  v_entry_id int;
  v_weighment_id int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.centers c WHERE c.id = p_center_id AND c.factory_id = p_factory_id
  ) THEN
    RAISE EXCEPTION 'Center not found';
  END IF;

  -- Serialize pairing per (factory_id, vehicle_number) across concurrent transactions
  PERFORM lock_plates('manual', p_factory_id, ARRAY[p_vehicle_number]);

  SELECT
    e.id,
    e.type,
    w.id AS weighment_id,
    (e.factory_id, e.creator_id, e.center_id, e.vehicle_number, e.weight)
      = (p_factory_id, p_creator_id, p_center_id, p_vehicle_number, p_weight) AS is_repeat
  INTO v_existing
  FROM public.manual_entries e
  LEFT JOIN public.manual_weighments w ON w.in_entry_id = e.id OR w.out_entry_id = e.id
  WHERE e.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF NOT v_existing.is_repeat THEN
      RAISE EXCEPTION 'Idempotency key conflict' USING DETAIL = v_existing.id;
    END IF;
    RETURN jsonb_build_object(
      'entry_id', v_existing.id,
      'type', v_existing.type,
      'weighment_id', v_existing.weighment_id,
      'created', false
    );
  END IF;

  -- The same reading sent again (a double submit, or a retry after a lost response) would pair
  -- with its own copy, and equal weights void both entries. One that staff
  -- voided doesn't count: it can be entered again at once. Only those have a void in
  -- manual_changes, so a pair voided for its equal weights still counts.
  IF EXISTS (
    SELECT 1
    FROM public.manual_entries e
    WHERE e.center_id = p_center_id
      AND e.creator_id = p_creator_id
      AND e.vehicle_number = p_vehicle_number
      AND e.weight = p_weight
      AND e.created_at > now() - interval '1 minute'
      AND NOT EXISTS (
        SELECT 1
        FROM public.manual_changes l
        WHERE l.entry_id = e.id AND l.action = 'void'::change_action
      )
  ) THEN
    RAISE EXCEPTION 'Duplicate entry';
  END IF;

  v_open_entry_id := open_manual_entry(p_factory_id, p_vehicle_number);

  INSERT INTO public.manual_entries (center_id, creator_id, vehicle_number, weight, images, type, idempotency_key)
  VALUES (
    p_center_id,
    p_creator_id,
    p_vehicle_number,
    p_weight,
    p_images,
    CASE WHEN v_open_entry_id IS NOT NULL THEN 'out'::entry_type ELSE 'in'::entry_type END,
    p_idempotency_key
  )
  RETURNING id INTO v_entry_id;

  IF v_open_entry_id IS NOT NULL THEN
    -- trg_manual_weighments_auto_populate computes gross/tare/type and syncs entry types
    INSERT INTO public.manual_weighments (in_entry_id, out_entry_id)
    VALUES (v_open_entry_id, v_entry_id)
    RETURNING id INTO v_weighment_id;
  END IF;

  RETURN jsonb_build_object(
    'entry_id', v_entry_id,
    'type', (SELECT e.type FROM public.manual_entries e WHERE e.id = v_entry_id),
    'weighment_id', v_weighment_id,
    'created', true
  );
END;
$$;

-- Compute dashboard entry counts, weighment counts and net weight (kg) for a factory and time
-- range in one query. Void entries and weighments are left out of every figure. An automatic
-- weighment counts at the time of its out reading, not when it was paired: a plate correction or a
-- late upload can pair readings days after they were taken. A manual one is paired as it is entered.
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
    )
  )
  FROM (
    SELECT
      COUNT(*) FILTER (WHERE e.type = 'in'::entry_type) AS in_entries,
      COUNT(*) FILTER (WHERE e.type = 'out'::entry_type) AS out_entries
    FROM public.automatic_entries e
    WHERE e.factory_id = p_factory_id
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
    JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
    WHERE oe.factory_id = p_factory_id
      AND oe.created_at >= p_from
      AND oe.created_at <= p_to
      AND w.type IN ('inbound'::weighment_type, 'outbound'::weighment_type)
  ) aw,
  (
    SELECT
      COUNT(*) FILTER (WHERE e.type = 'in'::entry_type) AS in_entries,
      COUNT(*) FILTER (WHERE e.type = 'out'::entry_type) AS out_entries
    FROM public.manual_entries e
    WHERE e.factory_id = p_factory_id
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
    WHERE w.factory_id = p_factory_id
      AND w.created_at >= p_from
      AND w.created_at <= p_to
      AND w.type IN ('inbound'::weighment_type, 'outbound'::weighment_type)
  ) mw;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_stats(int, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(int, timestamptz, timestamptz) TO service_role;

REVOKE ALL ON FUNCTION public.reset_table_sequence(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_table_sequence(text) TO service_role;

REVOKE ALL ON FUNCTION public.reset_all_sequences() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_all_sequences() TO service_role;

REVOKE ALL ON FUNCTION public.uuidv7_timestamp(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uuidv7_timestamp(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.set_created_at_from_uuidv7() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_set_entry_factory() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_set_change_factory() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_set_timestamp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_invalidate_sessions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_weighments_auto_populate() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_manual_entry(int, int, int, text, numeric, text[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manual_entry(int, int, int, text, numeric, text[], uuid) TO service_role;

REVOKE ALL ON FUNCTION public.create_automatic_entry(int, text, numeric, text[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_automatic_entry(int, text, numeric, text[], uuid) TO service_role;
REVOKE ALL ON FUNCTION public.automatic_entry_replay(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.automatic_entry_replay(uuid, int) TO service_role;

REVOKE ALL ON FUNCTION public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[], uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[], uuid, int) TO service_role;

REVOKE ALL ON FUNCTION public.lock_plates(text, int, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_plates(text, int, text[]) TO service_role;

REVOKE ALL ON FUNCTION public.pairing_wait(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pairing_wait(int) TO service_role;

REVOKE ALL ON FUNCTION public.open_manual_entry(int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_manual_entry(int, text) TO service_role;

REVOKE ALL ON FUNCTION public.split_automatic_weighments(int[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_automatic_weighments(int[]) TO service_role;

REVOKE ALL ON FUNCTION public.repair_automatic_pairs(int, text, timestamptz, int, int[], int[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.repair_automatic_pairs(int, text, timestamptz, int, int[], int[]) TO service_role;

REVOKE ALL ON FUNCTION public.log_automatic_splits(int[], int[], text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_automatic_splits(int[], int[], text, int) TO service_role;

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

REVOKE ALL ON FUNCTION public.create_factory(text, text, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_factory(text, text, text, text, text, jsonb, text) TO service_role;

REVOKE ALL ON FUNCTION public.demote_factory_admin(int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.demote_factory_admin(int, int) TO service_role;

REVOKE ALL ON FUNCTION public.delete_expired_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_expired_sessions() TO service_role;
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

-- The project's default privileges may leave service_role out, and then every query the server
-- makes is refused with 42501. ALL TABLES includes the views. Inserts need USAGE on the
-- sequences, and the setval in reset_table_sequence needs UPDATE.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Objects created later (by SQL run as postgres) get no grants for anon or authenticated.
-- Postgres still lets PUBLIC execute every new function, and a per-schema default can't remove
-- that, so each function must REVOKE from PUBLIC itself, as 07_functions.sql does.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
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
