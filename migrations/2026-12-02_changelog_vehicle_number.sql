-- Adds vehicle_number (the entry's plate) to the two changelog views, for a database that
-- already holds data. The column is last, so CREATE OR REPLACE VIEW adds it in place: nothing is
-- dropped and no data changes. The Changelog table shows it on void rows, which store no plate.
-- Run it in the Supabase SQL editor before the app deploy that reads the new column.
-- The view definitions below are a copy of schema/05_views.sql.

BEGIN;

-- Security invoker view exposing automatic changelogs with center and actor details
CREATE OR REPLACE VIEW automatic_changelogs_view WITH (security_invoker = true) AS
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
  e.vehicle_number
FROM public.automatic_changelogs l
JOIN public.automatic_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

-- Security invoker view exposing manual changelogs with center and actor details
CREATE OR REPLACE VIEW manual_changelogs_view WITH (security_invoker = true) AS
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
  e.vehicle_number
FROM public.manual_changelogs l
JOIN public.manual_entries e ON e.id = l.entry_id
JOIN public.centers c ON c.id = e.center_id
JOIN public.users u ON u.id = l.actor_id;

COMMIT;
