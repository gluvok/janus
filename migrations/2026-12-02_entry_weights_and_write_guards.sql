-- Three changes for a database that already holds data. No table or row changes.
-- Run it in the Supabase SQL editor before the app deploy that reads in_weight and out_weight.
--
-- 1. The two weighment views gain in_weight and out_weight (each entry's own reading), so a
--    void weighment still shows which reading was which. The columns are last, so
--    CREATE OR REPLACE VIEW adds them in place. The two entry views are replaced unchanged so
--    that their embedded weighment row picks the new columns up.
-- 2. Both plate correction functions reject a plate the record already has ('Plate is
--    unchanged'), which used to use up the single edit without changing anything.
-- 3. create_manual_entry rejects the same reading sent again within a minute ('Duplicate
--    entry'), which used to pair the entry with its own copy and void both.
--
-- The definitions below are a copy of schema/05_views.sql and schema/07_functions.sql.

BEGIN;

-- Security invoker view joining paired automatic weighments with in/out entries & centers
CREATE OR REPLACE VIEW automatic_weighments_view WITH (security_invoker = true) AS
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
    FROM public.automatic_changelogs l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id IN (w.in_entry_id, w.out_entry_id)
  ), '[]'::jsonb) AS changelogs,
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
    FROM public.manual_changelogs l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id IN (w.in_entry_id, w.out_entry_id)
  ), '[]'::jsonb) AS changelogs,
  w.created_at,
  w.updated_at,
  ie.weight AS in_weight,
  oe.weight AS out_weight
FROM public.manual_weighments w
JOIN public.manual_entries ie ON ie.id = w.in_entry_id
JOIN public.centers ic ON ic.id = ie.center_id
JOIN public.users iu ON iu.id = ie.creator_id
JOIN public.manual_entries oe ON oe.id = w.out_entry_id
JOIN public.centers oc ON oc.id = oe.center_id
JOIN public.users ou ON ou.id = oe.creator_id;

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
    FROM public.automatic_changelogs l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id = e.id
  ), '[]'::jsonb) AS changelogs,
  e.created_at,
  e.updated_at,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = COALESCE(wi.id, wo.id)
  ) AS weighment
FROM public.automatic_entries e
JOIN public.centers c ON c.id = e.center_id
LEFT JOIN public.automatic_weighments wi ON wi.in_entry_id = e.id
LEFT JOIN public.automatic_weighments wo ON wo.out_entry_id = e.id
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
    FROM public.manual_changelogs l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id = e.id
  ), '[]'::jsonb) AS changelogs,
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
BEGIN
  IF p_role NOT IN ('admin'::role_enum, 'manager'::role_enum, 'operator'::role_enum) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_vehicle_number IS NULL OR p_vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Vehicle number cannot be NO_PLATE_DETECTED';
  END IF;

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
    oe.type AS out_type,
    oe.created_at AS out_created_at,
    oe.updated_at AS out_updated_at
  INTO v_weighment
  FROM public.automatic_weighments w
  JOIN public.automatic_entries ie ON ie.id = w.in_entry_id
  JOIN public.centers ic ON ic.id = ie.center_id
  JOIN public.automatic_entries oe ON oe.id = w.out_entry_id
  WHERE w.id = p_weighment_id
    AND ic.factory_id = p_factory_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Weighment not found';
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
BEGIN
  IF p_role NOT IN ('admin'::role_enum, 'manager'::role_enum, 'operator'::role_enum) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_vehicle_number IS NULL OR p_vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Vehicle number cannot be NO_PLATE_DETECTED';
  END IF;

  SELECT e.id, e.type, e.vehicle_number, e.created_at, e.updated_at
  INTO v_entry
  FROM public.automatic_entries e
  JOIN public.centers c ON c.id = e.center_id
  WHERE e.id = p_entry_id
    AND c.factory_id = p_factory_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found';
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

  SELECT w.id, w.in_entry_id, w.out_entry_id
  INTO v_weighment
  FROM public.automatic_weighments w
  WHERE w.in_entry_id = p_entry_id OR w.out_entry_id = p_entry_id;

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
  PERFORM pg_advisory_xact_lock(p_factory_id, hashtext('manual:' || p_vehicle_number));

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

NOTIFY pgrst, 'reload schema';

COMMIT;
