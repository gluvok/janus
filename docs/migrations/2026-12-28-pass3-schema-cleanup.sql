-- ----------------------------------------------------------------------------
-- Migration: Pass 3 schema cleanup (2026-12-28)
-- Apply in Supabase SQL Editor. Idempotent and transactional.
--
-- Notes:
-- - schema/05_views.sql only had a comment update, so no view DDL is needed.
-- - Function signatures and return types are unchanged.
-- - chk_factories_email already enforces email = lower(btrim(email)).
-- ----------------------------------------------------------------------------

BEGIN;

-- 1. Rebuild idx_factories_email_unique without the redundant lower(email) expression.
DROP INDEX IF EXISTS public.idx_factories_email_unique;
CREATE UNIQUE INDEX idx_factories_email_unique
  ON public.factories (email)
  WHERE email IS NOT NULL;

-- 2. Early-return when sequence does not exist.
CREATE OR REPLACE FUNCTION public.reset_table_sequence(p_table text)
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

-- 3. Remove unreachable p_role NOT IN (...) branch and collapse nested IF.
CREATE OR REPLACE FUNCTION public.correct_automatic_weighment_plate(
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

-- 4. Remove unreachable p_role NOT IN (...) branch.
CREATE OR REPLACE FUNCTION public.correct_automatic_entry_plate(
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

-- 5. Explicit privileges matching schema/07_functions.sql.
REVOKE ALL ON FUNCTION public.reset_table_sequence(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_table_sequence(text) TO service_role;

REVOKE ALL ON FUNCTION public.correct_automatic_weighment_plate(int, int, text, role_enum, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_automatic_weighment_plate(int, int, text, role_enum, int, text) TO service_role;

REVOKE ALL ON FUNCTION public.correct_automatic_entry_plate(int, int, text, role_enum, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_automatic_entry_plate(int, int, text, role_enum, int, text) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
