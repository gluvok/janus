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
