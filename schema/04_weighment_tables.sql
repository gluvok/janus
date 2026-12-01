-- ----------------------------------------------------------------------------
-- 4. Weighment Tables: Automatic & Manual Entries, Weighments
-- ----------------------------------------------------------------------------

-- Automatic Entries table (raw automated scale readings at centers)
CREATE TABLE automatic_entries (
  id SERIAL PRIMARY KEY,
  center_id INT NOT NULL REFERENCES centers(id) ON DELETE RESTRICT,
  vehicle_number TEXT NOT NULL,
  weight DECIMAL(10, 2) NOT NULL CHECK (weight > 0),
  type entry_type NOT NULL DEFAULT 'in',
  images TEXT[] NOT NULL DEFAULT '{}',
  idempotency_key UUID UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_automatic_entries_vehicle CHECK (length(trim(vehicle_number)) BETWEEN 8 AND 11)
);
CREATE INDEX idx_automatic_entries_center_id ON automatic_entries (center_id);
CREATE INDEX idx_automatic_entries_vehicle_number ON automatic_entries (vehicle_number);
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
CREATE INDEX idx_manual_entries_center_id ON manual_entries (center_id);
CREATE INDEX idx_manual_entries_creator_id ON manual_entries (creator_id);
CREATE INDEX idx_manual_entries_vehicle_number ON manual_entries (vehicle_number);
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
CREATE INDEX idx_automatic_weighments_in_entry ON automatic_weighments (in_entry_id);
CREATE INDEX idx_automatic_weighments_out_entry ON automatic_weighments (out_entry_id);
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
CREATE INDEX idx_manual_weighments_in_entry ON manual_weighments (in_entry_id);
CREATE INDEX idx_manual_weighments_out_entry ON manual_weighments (out_entry_id);
CREATE INDEX idx_manual_weighments_gross ON manual_weighments (gross);
CREATE INDEX idx_manual_weighments_tare  ON manual_weighments (tare);
CREATE INDEX idx_manual_weighments_net   ON manual_weighments (net);
CREATE INDEX idx_manual_weighments_type  ON manual_weighments (type);

