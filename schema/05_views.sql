-- ----------------------------------------------------------------------------
-- 5. Views
-- ----------------------------------------------------------------------------

-- in_weight and out_weight are each entry's own reading. gross and tare say which is heavier
-- but not which came first once a weighment is void. They are the last columns so that
-- CREATE OR REPLACE VIEW can add them in place.
-- The manual view's in_entry_updated_at and out_entry_updated_at were added later, so they come
-- after the weights.

-- Security invoker view joining paired automatic weighments with in/out entries & centers.
-- A split weighment's vehicle_number is the plate it had when it was split (the old plate of the
-- plate correction that split it), not its entries' current plates.
CREATE OR REPLACE VIEW automatic_weighments_view WITH (security_invoker = true) AS
SELECT
  w.id,
  ic.factory_id,
  w.in_entry_id,
  w.out_entry_id,
  CASE
    WHEN w.type = 'split'::weighment_type THEN (
      SELECT l.old_vehicle_number
      FROM public.automatic_changes l
      WHERE l.weighment_id = w.id
        AND l.action = 'plate_correction'::change_action
        AND l.new_weighment_id IS DISTINCT FROM w.id
      ORDER BY l.id DESC
      LIMIT 1
    )
    ELSE ie.vehicle_number
  END AS vehicle_number,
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
        'new_weighment_id', l.new_weighment_id,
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
    FROM public.automatic_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.weighment_id = w.id
       OR l.new_weighment_id = w.id
       -- A change made while the entry was unpaired belongs to the weighment the entry was in
       -- next: the first later row on the entry that names a weighment says which (weighment_id
       -- if it was in one then, else the one the change paired it into), and with no such row it
       -- is the weighment the entry is in now. Row ids order changes on one entry by the plate
       -- lock they are written under; created_at is the transaction start and doesn't.
       OR (l.entry_id IN (w.in_entry_id, w.out_entry_id)
           AND l.weighment_id IS NULL
           AND l.new_weighment_id IS NULL
           AND COALESCE(
             (
               SELECT COALESCE(s.weighment_id, s.new_weighment_id)
               FROM public.automatic_changes s
               WHERE s.entry_id = l.entry_id
                 AND s.id > l.id
                 AND COALESCE(s.weighment_id, s.new_weighment_id) IS NOT NULL
               ORDER BY s.id
               LIMIT 1
             ),
             CASE WHEN w.type <> 'split'::weighment_type THEN w.id END
           ) = w.id)
  ), '[]'::jsonb) AS changes,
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
        'new_weighment_id', l.new_weighment_id,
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
    FROM public.manual_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.weighment_id = w.id
       OR l.new_weighment_id = w.id
       -- A change made while the entry was unpaired belongs to the weighment the entry was in
       -- next: the first later row on the entry that names a weighment says which (weighment_id
       -- if it was in one then, else the one the change paired it into), and with no such row it
       -- is the weighment the entry is in now. Row ids order changes on one entry by the plate
       -- lock they are written under; created_at is the transaction start and doesn't.
       OR (l.entry_id IN (w.in_entry_id, w.out_entry_id)
           AND l.weighment_id IS NULL
           AND l.new_weighment_id IS NULL
           AND COALESCE(
             (
               SELECT COALESCE(s.weighment_id, s.new_weighment_id)
               FROM public.manual_changes s
               WHERE s.entry_id = l.entry_id
                 AND s.id > l.id
                 AND COALESCE(s.weighment_id, s.new_weighment_id) IS NOT NULL
               ORDER BY s.id
               LIMIT 1
             ),
             CASE WHEN w.type <> 'split'::weighment_type THEN w.id END
           ) = w.id)
  ), '[]'::jsonb) AS changes,
  w.created_at,
  w.updated_at,
  ie.weight AS in_weight,
  oe.weight AS out_weight,
  ie.updated_at AS in_entry_updated_at,
  oe.updated_at AS out_entry_updated_at
FROM public.manual_weighments w
JOIN public.manual_entries ie ON ie.id = w.in_entry_id
JOIN public.centers ic ON ic.id = ie.center_id
JOIN public.users iu ON iu.id = ie.creator_id
JOIN public.manual_entries oe ON oe.id = w.out_entry_id
JOIN public.centers oc ON oc.id = oe.center_id
JOIN public.users ou ON ou.id = oe.creator_id;

-- Entry views: an entry is either the in entry (wi) or the out entry (wo) of its weighment, and
-- lo/li are the partner entry in each case. Every LEFT JOIN is a plain equality on a unique key,
-- so the planner drops the ones a query doesn't read (notably the row count behind each page).
-- changes is the record's own history, newest first, so the tables know which rows have one
-- without a second request. A weighment's history is every change whose weighment_id or
-- new_weighment_id is the weighment (so a split weighment keeps the correction that split it, and
-- a weighment formed by a re-match shows the correction that formed it), plus the changes made to
-- its entries before they were paired (rows with neither id, up to the weighment's creation).
-- The automatic view joins on active_in_entry_id / active_out_entry_id, which are NULL on a split
-- weighment, so an entry still has one row, for the weighment it is in now, and the joins stay
-- on unique keys. Manual weighments are never split, so the manual view joins the entry ids.
-- weighment is the entry's full weighment row (as its weighments view returns it), so the tables
-- can show the weighment without a second request. It is the last column so that
-- CREATE OR REPLACE VIEW can add it in place, and the weighment views come first because the
-- entry views read them.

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
        'new_weighment_id', l.new_weighment_id,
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
    FROM public.automatic_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id = e.id
  ), '[]'::jsonb) AS changes,
  e.created_at,
  e.updated_at,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = COALESCE(wi.id, wo.id)
  ) AS weighment
FROM public.automatic_entries e
JOIN public.centers c ON c.id = e.center_id
LEFT JOIN public.automatic_weighments wi ON wi.active_in_entry_id = e.id
LEFT JOIN public.automatic_weighments wo ON wo.active_out_entry_id = e.id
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
        'new_weighment_id', l.new_weighment_id,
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
    FROM public.manual_changes l
    JOIN public.users lu ON lu.id = l.actor_id
    WHERE l.entry_id = e.id
  ), '[]'::jsonb) AS changes,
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

-- Changes views: entry is the changed entry's full row (as its entries view returns it), which
-- embeds the entry's current weighment. weighment and new_weighment are the full weighments view
-- rows of the weighment the entry was in before the change and the one it is in after (NULL when
-- there is none), so the Changes page can open either without a second request. New columns go
-- last so that CREATE OR REPLACE VIEW can add them in place, and the entry and weighment views
-- come first because the changes views read them.

-- Security invoker view exposing automatic changes with center and actor details
CREATE OR REPLACE VIEW automatic_changes_view WITH (security_invoker = true) AS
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
  (
    SELECT to_jsonb(ev)
    FROM public.automatic_entries_view ev
    WHERE ev.id = l.entry_id
  ) AS entry,
  l.new_weighment_id,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = l.weighment_id
  ) AS weighment,
  (
    SELECT to_jsonb(wv)
    FROM public.automatic_weighments_view wv
    WHERE wv.id = l.new_weighment_id
  ) AS new_weighment
FROM public.automatic_changes l
JOIN public.automatic_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

-- Security invoker view exposing manual changes with center and actor details
CREATE OR REPLACE VIEW manual_changes_view WITH (security_invoker = true) AS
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
  (
    SELECT to_jsonb(ev)
    FROM public.manual_entries_view ev
    WHERE ev.id = l.entry_id
  ) AS entry,
  l.new_weighment_id,
  (
    SELECT to_jsonb(wv)
    FROM public.manual_weighments_view wv
    WHERE wv.id = l.weighment_id
  ) AS weighment,
  (
    SELECT to_jsonb(wv)
    FROM public.manual_weighments_view wv
    WHERE wv.id = l.new_weighment_id
  ) AS new_weighment
FROM public.manual_changes l
JOIN public.manual_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

-- Users with is_linked: true when another record references the user through an ON DELETE
-- RESTRICT key (a manual entry they created, a change they made, or a support request), so
-- the account can't be deleted. The users table reads this so it can explain that up front
-- instead of sending a delete the database refuses.
CREATE OR REPLACE VIEW users_view WITH (security_invoker = true) AS
SELECT
  u.id,
  u.factory_id,
  u.username,
  u.name,
  u.role,
  u.created_at,
  u.updated_at,
  (
    EXISTS (SELECT 1 FROM public.manual_entries e WHERE e.creator_id = u.id)
    OR EXISTS (SELECT 1 FROM public.automatic_changes l WHERE l.actor_id = u.id)
    OR EXISTS (SELECT 1 FROM public.manual_changes l WHERE l.actor_id = u.id)
    OR EXISTS (SELECT 1 FROM public.support_requests s WHERE s.created_by = u.id)
  ) AS is_linked
FROM public.users u;
