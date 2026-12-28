-- Migration: Safe high-impact query performance improvements (2026-12-28)
-- Run in the Supabase SQL Editor. Idempotent; creates new indexes before dropping replaced ones.
-- For minimal locking on large production tables, you may run each CREATE/DROP INDEX statement
-- individually with CONCURRENTLY outside a transaction block.

-- 1. Missing trigram index on centers.name (used by relation-search & /api/centers search)
CREATE INDEX IF NOT EXISTS idx_centers_name_trgm ON public.centers USING gin (name gin_trgm_ops);

-- 2. Replace DESC (NULLS FIRST) indexes with DESC NULLS LAST, id DESC NULLS LAST to match PostgREST
--    sorting, and add INCLUDE columns for get_dashboard_stats covering scans.
DROP INDEX IF EXISTS public.idx_automatic_entries_center_created;
CREATE INDEX IF NOT EXISTS idx_automatic_entries_center_created
  ON public.automatic_entries (center_id, created_at DESC NULLS LAST, id DESC NULLS LAST)
  INCLUDE (type);

DROP INDEX IF EXISTS public.idx_automatic_entries_created_at;
CREATE INDEX IF NOT EXISTS idx_automatic_entries_created_at
  ON public.automatic_entries (created_at DESC NULLS LAST, id DESC NULLS LAST);

DROP INDEX IF EXISTS public.idx_manual_entries_center_created;
CREATE INDEX IF NOT EXISTS idx_manual_entries_center_created
  ON public.manual_entries (center_id, created_at DESC NULLS LAST, id DESC NULLS LAST)
  INCLUDE (type);

DROP INDEX IF EXISTS public.idx_manual_entries_created_at;
CREATE INDEX IF NOT EXISTS idx_manual_entries_created_at
  ON public.manual_entries (created_at DESC NULLS LAST, id DESC NULLS LAST);

DROP INDEX IF EXISTS public.idx_automatic_weighments_created_at;
CREATE INDEX IF NOT EXISTS idx_automatic_weighments_created_at
  ON public.automatic_weighments (created_at DESC NULLS LAST, id DESC NULLS LAST)
  INCLUDE (type, net, in_entry_id);

DROP INDEX IF EXISTS public.idx_manual_weighments_created_at;
CREATE INDEX IF NOT EXISTS idx_manual_weighments_created_at
  ON public.manual_weighments (created_at DESC NULLS LAST, id DESC NULLS LAST)
  INCLUDE (type, net, in_entry_id);

DROP INDEX IF EXISTS public.idx_automatic_changes_created_at;
CREATE INDEX IF NOT EXISTS idx_automatic_changes_created_at
  ON public.automatic_changes (created_at DESC NULLS LAST, id DESC NULLS LAST);

DROP INDEX IF EXISTS public.idx_manual_changes_created_at;
CREATE INDEX IF NOT EXISTS idx_manual_changes_created_at
  ON public.manual_changes (created_at DESC NULLS LAST, id DESC NULLS LAST);

-- 3. Drop low-cardinality single-column enum indexes that add write overhead
DROP INDEX IF EXISTS public.idx_automatic_entries_type;
DROP INDEX IF EXISTS public.idx_manual_entries_type;
DROP INDEX IF EXISTS public.idx_automatic_weighments_type;
DROP INDEX IF EXISTS public.idx_manual_weighments_type;

-- 4. Supporting indexes for automatic_changes / manual_changes searches and view subqueries
DROP INDEX IF EXISTS public.idx_automatic_changes_entry_id;
CREATE INDEX IF NOT EXISTS idx_automatic_changes_entry_id_id
  ON public.automatic_changes (entry_id, id);

CREATE INDEX IF NOT EXISTS idx_automatic_changes_unpaired
  ON public.automatic_changes (entry_id, id)
  WHERE weighment_id IS NULL AND new_weighment_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_automatic_changes_split_plate
  ON public.automatic_changes (weighment_id, id DESC)
  WHERE weighment_id IS NOT NULL AND action = 'plate_correction';

CREATE INDEX IF NOT EXISTS idx_automatic_changes_search_trgm
  ON public.automatic_changes
  USING gin (old_vehicle_number gin_trgm_ops, new_vehicle_number gin_trgm_ops, reason gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_manual_changes_search_trgm
  ON public.manual_changes
  USING gin (old_vehicle_number gin_trgm_ops, new_vehicle_number gin_trgm_ops, reason gin_trgm_ops);

-- 5. Deduplicate weighment view evaluation in *_changes_view (preserves exact JSON shape)
CREATE OR REPLACE VIEW public.automatic_changes_view WITH (security_invoker = true) AS
SELECT
  l.id,
  c.factory_id,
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
  ev.j AS entry,
  l.new_weighment_id,
  wv.j AS weighment,
  CASE WHEN l.new_weighment_id = l.weighment_id THEN wv.j ELSE nwv.j END AS new_weighment
FROM public.automatic_changes l
JOIN public.automatic_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id
LEFT JOIN LATERAL (
  SELECT to_jsonb(ev) AS j
  FROM public.automatic_entries_view ev
  WHERE ev.id = l.entry_id
) ev ON true
LEFT JOIN LATERAL (
  SELECT to_jsonb(wv) AS j
  FROM public.automatic_weighments_view wv
  WHERE wv.id = l.weighment_id
) wv ON true
LEFT JOIN LATERAL (
  SELECT to_jsonb(nwv) AS j
  FROM public.automatic_weighments_view nwv
  WHERE nwv.id = l.new_weighment_id
    AND l.new_weighment_id IS DISTINCT FROM l.weighment_id
) nwv ON true;

CREATE OR REPLACE VIEW public.manual_changes_view WITH (security_invoker = true) AS
SELECT
  l.id,
  c.factory_id,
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
  ev.j AS entry,
  l.new_weighment_id,
  wv.j AS weighment,
  CASE WHEN l.new_weighment_id = l.weighment_id THEN wv.j ELSE nwv.j END AS new_weighment
FROM public.manual_changes l
JOIN public.manual_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id
LEFT JOIN LATERAL (
  SELECT to_jsonb(ev) AS j
  FROM public.manual_entries_view ev
  WHERE ev.id = l.entry_id
) ev ON true
LEFT JOIN LATERAL (
  SELECT to_jsonb(wv) AS j
  FROM public.manual_weighments_view wv
  WHERE wv.id = l.weighment_id
) wv ON true
LEFT JOIN LATERAL (
  SELECT to_jsonb(nwv) AS j
  FROM public.manual_weighments_view nwv
  WHERE nwv.id = l.new_weighment_id
    AND l.new_weighment_id IS DISTINCT FROM l.weighment_id
) nwv ON true;

-- 6. Update get_dashboard_stats to filter w.type explicitly for covering index alignment
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(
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

-- 7. Update correct_automatic_entry_plate re-match to probe vehicle/id index in both directions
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
  IF p_role NOT IN ('admin'::role_enum, 'manager'::role_enum, 'operator'::role_enum) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_vehicle_number IS NULL OR p_vehicle_number = 'NO_PLATE_DETECTED' THEN
    RAISE EXCEPTION 'Vehicle number cannot be NO_PLATE_DETECTED';
  END IF;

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

  IF v_entry.vehicle_number = p_vehicle_number THEN
    RAISE EXCEPTION 'Plate is unchanged';
  END IF;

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
