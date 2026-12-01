-- ----------------------------------------------------------------------------
-- 5. Views
-- ----------------------------------------------------------------------------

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
  w.id AS weighment_id,
  w.type AS weighment_type,
  CASE
    WHEN w.in_entry_id = e.id THEN w.out_entry_id
    WHEN w.out_entry_id = e.id THEN w.in_entry_id
    ELSE NULL
  END AS linked_entry_id,
  w.created_at AS weighment_created_at,
  w.updated_at AS weighment_updated_at,
  le.created_at AS linked_entry_created_at,
  le.updated_at AS linked_entry_updated_at,
  le.vehicle_number AS linked_entry_vehicle_number,
  le.weight AS linked_entry_weight,
  lc.id AS linked_entry_center_id,
  lc.name AS linked_entry_center_name,
  e.images,
  e.created_at,
  e.updated_at
FROM public.automatic_entries e
JOIN public.centers c ON c.id = e.center_id
LEFT JOIN public.automatic_weighments w
  ON w.in_entry_id = e.id OR w.out_entry_id = e.id
LEFT JOIN public.automatic_entries le
  ON le.id = CASE
    WHEN w.in_entry_id = e.id THEN w.out_entry_id
    WHEN w.out_entry_id = e.id THEN w.in_entry_id
    ELSE NULL
  END
LEFT JOIN public.centers lc ON lc.id = le.center_id;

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
  w.id AS weighment_id,
  w.type AS weighment_type,
  CASE
    WHEN w.in_entry_id = e.id THEN w.out_entry_id
    WHEN w.out_entry_id = e.id THEN w.in_entry_id
    ELSE NULL
  END AS linked_entry_id,
  w.created_at AS weighment_created_at,
  w.updated_at AS weighment_updated_at,
  le.created_at AS linked_entry_created_at,
  le.updated_at AS linked_entry_updated_at,
  le.vehicle_number AS linked_entry_vehicle_number,
  le.weight AS linked_entry_weight,
  lc.id AS linked_entry_center_id,
  lc.name AS linked_entry_center_name,
  e.images,
  e.created_at,
  e.updated_at
FROM public.manual_entries e
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = e.creator_id
LEFT JOIN public.manual_weighments w
  ON w.in_entry_id = e.id OR w.out_entry_id = e.id
LEFT JOIN public.manual_entries le
  ON le.id = CASE
    WHEN w.in_entry_id = e.id THEN w.out_entry_id
    WHEN w.out_entry_id = e.id THEN w.in_entry_id
    ELSE NULL
  END
LEFT JOIN public.centers lc ON lc.id = le.center_id;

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
  w.created_at,
  w.updated_at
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
  w.created_at,
  w.updated_at
FROM public.manual_weighments w
JOIN public.manual_entries ie ON ie.id = w.in_entry_id
JOIN public.centers ic ON ic.id = ie.center_id
JOIN public.users iu ON iu.id = ie.creator_id
JOIN public.manual_entries oe ON oe.id = w.out_entry_id
JOIN public.centers oc ON oc.id = oe.center_id
JOIN public.users ou ON ou.id = oe.creator_id;

