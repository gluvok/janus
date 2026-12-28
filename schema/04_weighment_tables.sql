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
CREATE INDEX idx_automatic_entries_center_created ON automatic_entries (center_id, created_at DESC NULLS LAST, id DESC NULLS LAST) INCLUDE (type);
CREATE INDEX idx_automatic_entries_vehicle_latest ON automatic_entries (vehicle_number, id DESC);
CREATE INDEX idx_automatic_entries_created_at ON automatic_entries (created_at DESC NULLS LAST, id DESC NULLS LAST);
CREATE INDEX idx_automatic_entries_vehicle_trgm ON automatic_entries USING gin (vehicle_number gin_trgm_ops);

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
CREATE INDEX idx_manual_entries_center_created ON manual_entries (center_id, created_at DESC NULLS LAST, id DESC NULLS LAST) INCLUDE (type);
CREATE INDEX idx_manual_entries_creator_id ON manual_entries (creator_id);
CREATE INDEX idx_manual_entries_vehicle_latest ON manual_entries (vehicle_number, id DESC);
CREATE INDEX idx_manual_entries_created_at ON manual_entries (created_at DESC NULLS LAST, id DESC NULLS LAST);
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
CREATE INDEX idx_automatic_weighments_created_at ON automatic_weighments (created_at DESC NULLS LAST, id DESC NULLS LAST) INCLUDE (type, net, in_entry_id);
CREATE INDEX idx_automatic_weighments_gross ON automatic_weighments (gross);
CREATE INDEX idx_automatic_weighments_tare  ON automatic_weighments (tare);
CREATE INDEX idx_automatic_weighments_net   ON automatic_weighments (net);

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
CREATE INDEX idx_manual_weighments_created_at ON manual_weighments (created_at DESC NULLS LAST, id DESC NULLS LAST) INCLUDE (type, net, in_entry_id);
CREATE INDEX idx_manual_weighments_gross ON manual_weighments (gross);
CREATE INDEX idx_manual_weighments_tare  ON manual_weighments (tare);
CREATE INDEX idx_manual_weighments_net   ON manual_weighments (net);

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
CREATE INDEX idx_automatic_changes_entry_id_id ON automatic_changes (entry_id, id);
CREATE INDEX idx_automatic_changes_unpaired ON automatic_changes (entry_id, id)
  WHERE weighment_id IS NULL AND new_weighment_id IS NULL;
CREATE INDEX idx_automatic_changes_weighment_id ON automatic_changes (weighment_id)
  WHERE weighment_id IS NOT NULL;
CREATE INDEX idx_automatic_changes_split_plate ON automatic_changes (weighment_id, id DESC)
  WHERE weighment_id IS NOT NULL AND action = 'plate_correction';
CREATE INDEX idx_automatic_changes_new_weighment_id ON automatic_changes (new_weighment_id)
  WHERE new_weighment_id IS NOT NULL;
CREATE INDEX idx_automatic_changes_actor_id ON automatic_changes (actor_id);
CREATE INDEX idx_automatic_changes_created_at ON automatic_changes (created_at DESC NULLS LAST, id DESC NULLS LAST);
CREATE INDEX idx_automatic_changes_search_trgm ON automatic_changes
  USING gin (old_vehicle_number gin_trgm_ops, new_vehicle_number gin_trgm_ops, reason gin_trgm_ops);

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
CREATE INDEX idx_manual_changes_created_at ON manual_changes (created_at DESC NULLS LAST, id DESC NULLS LAST);
CREATE INDEX idx_manual_changes_search_trgm ON manual_changes
  USING gin (old_vehicle_number gin_trgm_ops, new_vehicle_number gin_trgm_ops, reason gin_trgm_ops);
