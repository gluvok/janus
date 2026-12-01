-- Adds the weighment column (the entry's full weighment row) to the two entry views, for a
-- database that already holds data. The column is last, so CREATE OR REPLACE VIEW adds it in
-- place: nothing is dropped and no data changes.
-- Run it in the Supabase SQL editor before the app deploy that reads the new column.
-- The view definitions below are a copy of schema/05_views.sql.

BEGIN;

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

COMMIT;
