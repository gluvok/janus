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

    -- Nearest earlier entry, else nearest later one (two probes let Postgres scan the plate/id index).
    v_candidate_id := COALESCE(
      (
        SELECT e.id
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
        LIMIT 1
      ),
      (
        SELECT e.id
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
        LIMIT 1
      )
    );

    IF v_candidate_id IS NOT NULL THEN
      -- trg_automatic_weighments_auto_populate computes gross/tare/type and syncs entry types
      -- The earlier reading is the in entry. created_at is when it was taken, which for a scale
      -- that was offline is not the order the readings arrived in.
      INSERT INTO public.automatic_weighments (in_entry_id, out_entry_id)
      SELECT p.ids[1], p.ids[2]
      FROM (
        SELECT array_agg(e.id ORDER BY e.created_at, e.id) AS ids
        FROM public.automatic_entries e
        WHERE e.id IN (v_id, v_candidate_id)
      ) p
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
  -- The longest a scale is expected to stay offline
  c_max_offline CONSTANT interval := interval '30 days';
  v_vehicle_number text := COALESCE(p_vehicle_number, 'NO_PLATE_DETECTED');
  v_created_at timestamptz := uuidv7_timestamp(p_idempotency_key);
  v_replay jsonb;
  v_factory_id int;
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

  -- Unread plates are never paired with each other.
  IF v_vehicle_number <> 'NO_PLATE_DETECTED' THEN
    SELECT e.id
    INTO v_candidate_id
    FROM public.automatic_entries e
    JOIN public.centers c ON c.id = e.center_id
    WHERE c.factory_id = v_factory_id
      AND e.vehicle_number = v_vehicle_number
      AND e.type <> 'void'::entry_type
    ORDER BY e.id DESC
    LIMIT 1;
  END IF;

  v_is_out := v_candidate_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.automatic_weighments w
    WHERE (w.active_in_entry_id = v_candidate_id OR w.active_out_entry_id = v_candidate_id)
  );

  -- The key's time is the scale's own clock. A wrong clock would put the reading on the wrong side
  -- of its pair and flip the weighment's direction, so a time it can't have is replaced by the
  -- time the reading arrived. A clock that is slow by less than c_max_offline goes unnoticed: its
  -- readings look like those of a scale that was offline.
  IF v_created_at > now() OR v_created_at < now() - c_max_offline THEN
    v_created_at := now();
  END IF;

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
-- Rejects a repeat of the same weighment (creator, plate, centers and weights) within a minute.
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

  -- Serialize per (factory_id, vehicle_number), so a repeat sees the weighment it repeats
  PERFORM lock_plates('manual', p_factory_id, ARRAY[p_vehicle_number]);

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
  PERFORM lock_plates('manual', p_factory_id, ARRAY[p_vehicle_number]);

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
      AND w.type IN ('inbound'::weighment_type, 'outbound'::weighment_type)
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
REVOKE ALL ON FUNCTION public.trigger_set_timestamp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_invalidate_sessions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trigger_weighments_auto_populate() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_manual_entry(int, int, int, text, numeric, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manual_entry(int, int, int, text, numeric, text[]) TO service_role;

REVOKE ALL ON FUNCTION public.create_automatic_entry(int, text, numeric, text[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_automatic_entry(int, text, numeric, text[], uuid) TO service_role;
REVOKE ALL ON FUNCTION public.automatic_entry_replay(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.automatic_entry_replay(uuid, int) TO service_role;

REVOKE ALL ON FUNCTION public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manual_weighment(int, int, text, int, int, numeric, numeric, text[], text[]) TO service_role;

REVOKE ALL ON FUNCTION public.lock_plates(text, int, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_plates(text, int, text[]) TO service_role;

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

REVOKE ALL ON FUNCTION public.delete_expired_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_expired_sessions() TO service_role;
