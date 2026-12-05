-- Serializes automatic plate corrections with new readings for the same plate. Both correction
-- functions read rows without locks, so a reading that arrived mid-correction could pair against
-- a plate being changed, and two corrections of one record could interleave. They now take the
-- per-plate advisory locks create_automatic_entry takes (old, partner and new plates, sorted),
-- then lock the rows FOR UPDATE and re-check them. No data changes.
-- Run it in the Supabase SQL editor after 2026-12-06_02_default_privileges.sql, before the app
-- deploy that maps the new "Record was changed by another request" error to a 409.
-- The function definitions below are a copy of schema/07_functions.sql.

BEGIN;

INSERT INTO public.schema_migrations (name) VALUES ('2026-12-06_03_plate_correction_locks');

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

  INSERT INTO public.automatic_changelogs
    (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
  SELECT e.id, p_weighment_id, 'plate_correction', e.type, e.vehicle_number, p_vehicle_number, p_reason, p_actor_id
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

-- Correct the plate on a single automatic entry. If it was linked, its weighment is
-- deleted and both entries are re-matched by plate (backward first, then forward) among
-- unlinked, non-void entries in the same factory. Returns the weighments created.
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
       WHERE w.in_entry_id = p_entry_id OR w.out_entry_id = p_entry_id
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

  SELECT w.id, w.in_entry_id, w.out_entry_id, pe.vehicle_number AS partner_vehicle_number
  INTO v_weighment
  FROM public.automatic_weighments w
  JOIN public.automatic_entries pe
    ON pe.id = CASE WHEN w.in_entry_id = p_entry_id THEN w.out_entry_id ELSE w.in_entry_id END
  WHERE w.in_entry_id = p_entry_id OR w.out_entry_id = p_entry_id
  FOR UPDATE OF w, pe;

  IF v_weighment.id IS NOT NULL
     AND NOT (v_weighment.partner_vehicle_number = ANY (v_locked_plates)) THEN
    RAISE EXCEPTION 'Record was changed by another request; retry';
  END IF;

  -- v_weighment.id stays NULL when the entry is unlinked
  INSERT INTO public.automatic_changelogs
    (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
  VALUES
    (p_entry_id, v_weighment.id, 'plate_correction', v_entry.type, v_entry.vehicle_number, p_vehicle_number, p_reason, p_actor_id);

  IF v_weighment.id IS NOT NULL THEN
    DELETE FROM public.automatic_weighments WHERE id = v_weighment.id;

    UPDATE public.automatic_entries
    SET type = 'in'::entry_type
    WHERE id IN (v_weighment.in_entry_id, v_weighment.out_entry_id);

    v_rematch_ids := v_rematch_ids || CASE
      WHEN v_weighment.in_entry_id = p_entry_id THEN v_weighment.out_entry_id
      ELSE v_weighment.in_entry_id
    END;
  END IF;

  UPDATE public.automatic_entries
  SET vehicle_number = p_vehicle_number
  WHERE id = p_entry_id;

  FOREACH v_id IN ARRAY v_rematch_ids LOOP
    -- Already re-paired (the edited entry matched its former partner)
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.automatic_weighments w
      WHERE w.in_entry_id = v_id OR w.out_entry_id = v_id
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
        WHERE w.in_entry_id = e.id OR w.out_entry_id = e.id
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
          WHERE w.in_entry_id = e.id OR w.out_entry_id = e.id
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

  RETURN jsonb_build_object('weighment_ids', to_jsonb(v_created_ids));
END;
$$;

REVOKE ALL ON FUNCTION public.lock_automatic_plates(int, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_automatic_plates(int, text[]) TO service_role;

COMMIT;
