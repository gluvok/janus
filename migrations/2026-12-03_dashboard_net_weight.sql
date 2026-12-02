-- Adds net weight to get_dashboard_stats for a database that already holds data: inboundNet and
-- outboundNet (kg, summed from the stored net column) for automatic and manual weighments, and a
-- totals object (entries, weighments, net) so the dashboard no longer adds the figures up itself.
-- The arguments and the jsonb return type are unchanged, so CREATE OR REPLACE FUNCTION swaps the
-- body in place: nothing is dropped and no data changes. The new keys are additive.
-- Run it in the Supabase SQL editor before the app deploy that reads the new keys.
-- The definition below is a copy of schema/07_functions.sql.

BEGIN;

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
    ),
    'totals', jsonb_build_object(
      'entries', ae.in_entries + ae.out_entries + me.in_entries + me.out_entries,
      'weighments', aw.inbound + aw.outbound + mw.inbound + mw.outbound,
      'net', aw.inbound_net + aw.outbound_net + mw.inbound_net + mw.outbound_net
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
  ) mw;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_stats(int, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(int, timestamptz, timestamptz) TO service_role;

COMMIT;
