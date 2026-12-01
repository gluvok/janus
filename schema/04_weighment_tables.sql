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
  CONSTRAINT uq_automatic_weighments_in_entry UNIQUE (in_entry_id),
  CONSTRAINT uq_automatic_weighments_out_entry UNIQUE (out_entry_id),
  CONSTRAINT chk_automatic_weighments_distinct_entries CHECK (out_entry_id <> in_entry_id),
  CONSTRAINT chk_automatic_weighments_gross_tare CHECK (gross >= tare)
);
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
  CONSTRAINT chk_manual_weighments_gross_tare CHECK (gross >= tare)
);
CREATE INDEX idx_manual_weighments_created_at ON manual_weighments (created_at DESC);
CREATE INDEX idx_manual_weighments_gross ON manual_weighments (gross);
CREATE INDEX idx_manual_weighments_tare  ON manual_weighments (tare);
CREATE INDEX idx_manual_weighments_net   ON manual_weighments (net);
CREATE INDEX idx_manual_weighments_type  ON manual_weighments (type);

-- Automatic changelogs: one row per entry affected by a void or plate correction.
-- weighment_id has no foreign key because re-matching deletes and recreates weighments.
CREATE TABLE automatic_changelogs (
  id SERIAL PRIMARY KEY,
  entry_id INT NOT NULL REFERENCES automatic_entries(id) ON DELETE RESTRICT,
  weighment_id INT,
  action changelog_action NOT NULL,
  entry_type entry_type NOT NULL,
  old_vehicle_number TEXT,
  new_vehicle_number TEXT,
  reason TEXT NOT NULL,
  actor_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_automatic_changelogs_reason CHECK (length(trim(reason)) BETWEEN 5 AND 500),
  CONSTRAINT chk_automatic_changelogs_plates CHECK (
    (action = 'plate_correction') = (old_vehicle_number IS NOT NULL AND new_vehicle_number IS NOT NULL)
    AND (old_vehicle_number IS NULL) = (new_vehicle_number IS NULL)
  )
);
CREATE INDEX idx_automatic_changelogs_entry_id ON automatic_changelogs (entry_id);
CREATE INDEX idx_automatic_changelogs_actor_id ON automatic_changelogs (actor_id);
CREATE INDEX idx_automatic_changelogs_created_at ON automatic_changelogs (created_at DESC);

-- Manual changelogs: one row per entry affected by a void or plate correction.
-- weighment_id has no foreign key because re-matching deletes and recreates weighments.
CREATE TABLE manual_changelogs (
  id SERIAL PRIMARY KEY,
  entry_id INT NOT NULL REFERENCES manual_entries(id) ON DELETE RESTRICT,
  weighment_id INT,
  action changelog_action NOT NULL,
  entry_type entry_type NOT NULL,
  old_vehicle_number TEXT,
  new_vehicle_number TEXT,
  reason TEXT NOT NULL,
  actor_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_manual_changelogs_reason CHECK (length(trim(reason)) BETWEEN 5 AND 500),
  CONSTRAINT chk_manual_changelogs_plates CHECK (
    (action = 'plate_correction') = (old_vehicle_number IS NOT NULL AND new_vehicle_number IS NOT NULL)
    AND (old_vehicle_number IS NULL) = (new_vehicle_number IS NULL)
  )
);
CREATE INDEX idx_manual_changelogs_entry_id ON manual_changelogs (entry_id);
CREATE INDEX idx_manual_changelogs_actor_id ON manual_changelogs (actor_id);
CREATE INDEX idx_manual_changelogs_created_at ON manual_changelogs (created_at DESC);
