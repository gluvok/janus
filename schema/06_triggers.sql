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
