-- Behaviour test for fermi_caught, what Fermi did by itself for the shop on
-- Home, run against its newest definition (run.sh).
--
-- Rules under test:
--   three kinds, from the shop's own orders made since the given time: a
--   repeat the checkout stopped, a customer Shield flagged, an order the
--   customer confirmed with the WhatsApp button;
--   one line an order in each kind, newest first, eight at most, and the full
--   count beside them;
--   nothing from a test, binned or older order, from a flag Shield did not
--   raise, or from a confirm a person did;
--   a member reads their own shop only, whatever shop they name; a signed-out
--   visitor cannot call it;
--   an order's history keeps every kind it had: the newest list of kinds
--   still takes what the shopper does on their own order page.

BEGIN;

INSERT INTO public.test_members (user_id, tenant_id) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a'),
  ('a1000000-0000-4000-8000-000000000002', 'bb000000-0000-4000-8000-00000000000b');

INSERT INTO public.orders (id, tenant_id, order_id, customer_name, is_test, shield_snapshot, created_at, deleted_at) VALUES
  -- Shop A, this week.
  ('0a000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', '1', 'sent twice', false, NULL, now() - interval '3 days', NULL),
  ('0a000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', '2', 'flagged',    false, jsonb_build_object('flagged', true,  'at', now() - interval '2 days'), now() - interval '2 days', NULL),
  ('0a000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a', '3', 'fine',       false, jsonb_build_object('flagged', false, 'at', now() - interval '2 days'), now() - interval '2 days', NULL),
  ('0a000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a', '4', 'confirmed',  false, NULL, now() - interval '1 day', NULL),
  -- Shop A, but not counted.
  ('0a000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-00000000000a', '5', 'a test',     true,  jsonb_build_object('flagged', true, 'at', now()), now(), NULL),
  ('0a000000-0000-4000-8000-000000000006', 'aa000000-0000-4000-8000-00000000000a', '6', 'binned',     false, jsonb_build_object('flagged', true, 'at', now()), now(), now()),
  ('0a000000-0000-4000-8000-000000000007', 'aa000000-0000-4000-8000-00000000000a', '7', 'last month', false, jsonb_build_object('flagged', true, 'at', now()), now() - interval '30 days', NULL),
  -- Shop B.
  ('0b000000-0000-4000-8000-000000000001', 'bb000000-0000-4000-8000-00000000000b', '1', 'theirs',     false, jsonb_build_object('flagged', true, 'at', now()), now(), NULL);

INSERT INTO public.order_events (tenant_id, order_id, kind, actor_name, created_at) VALUES
  -- The same order sent three times: two stopped, one line.
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', 'repeat_stopped', 'Fermi', now() - interval '3 days'),
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', 'repeat_stopped', 'Fermi', now() - interval '2 days'),
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000004', 'label_printed',  'Ali',   now()),
  -- What the shopper does on their own order page is still a kind.
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000004', 'self_confirmed', 'Customer', now()),
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000004', 'shopper_request', 'Customer', now()),
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000004', 'shopper_request_answered', 'Ali', now());

INSERT INTO public.order_status_history (tenant_id, order_id, from_status, to_status, changed_by, changed_at) VALUES
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000004', 'new', 'confirmed', 'whatsapp_bot', now() - interval '20 hours'),
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000003', 'new', 'confirmed', 'Ali',          now()),
  ('aa000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000002', 'new', 'cancelled', 'whatsapp_bot', now());

CREATE FUNCTION pg_temp.said(p_tenant uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(kind || ' ' || total || ' #' || order_id || ' ' || customer_name, ', ' ORDER BY kind, at DESC), '')
    FROM public.fermi_caught(p_tenant, now() - interval '7 days')
$$;
GRANT EXECUTE ON FUNCTION pg_temp.said(uuid) TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('test.uid', 'a1000000-0000-4000-8000-000000000001', true);
DO $member$
BEGIN
    IF pg_temp.said('aa000000-0000-4000-8000-00000000000a') <> 'confirmed 1 #4 confirmed, refuser 1 #2 flagged, repeat 1 #1 sent twice' THEN
        RAISE EXCEPTION 'own shop: %', pg_temp.said('aa000000-0000-4000-8000-00000000000a');
    END IF;
    -- Naming another shop reads nothing.
    IF pg_temp.said('bb000000-0000-4000-8000-00000000000b') <> '' THEN
        RAISE EXCEPTION 'another shop: %', pg_temp.said('bb000000-0000-4000-8000-00000000000b');
    END IF;
END;
$member$;
RESET ROLE;

-- Ten more flagged customers: eight lines, newest first, and the count says eleven.
INSERT INTO public.orders (tenant_id, order_id, customer_name, shield_snapshot, created_at)
SELECT 'aa000000-0000-4000-8000-00000000000a', 'F' || n, 'many',
       jsonb_build_object('flagged', true, 'at', now() - make_interval(mins => n)), now() - make_interval(mins => n)
  FROM generate_series(1, 10) n;

-- The server's own reads run as the service role.
SET LOCAL ROLE service_role;
DO $many$
DECLARE
    lines text[];
    totals integer[];
BEGIN
    SELECT array_agg(c.order_id ORDER BY c.at DESC), array_agg(DISTINCT c.total) INTO lines, totals
      FROM public.fermi_caught('aa000000-0000-4000-8000-00000000000a', now() - interval '7 days') c
     WHERE c.kind = 'refuser';
    IF lines <> ARRAY['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'] OR totals <> ARRAY[11] THEN
        RAISE EXCEPTION 'many: % of %', lines, totals;
    END IF;
END;
$many$;
RESET ROLE;

DO $grants$
BEGIN
    IF has_function_privilege('anon', 'public.fermi_caught(uuid, timestamptz)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.fermi_caught(uuid, timestamptz)', 'EXECUTE')
       OR (SELECT prosecdef FROM pg_proc WHERE oid = 'public.fermi_caught(uuid, timestamptz)'::regprocedure) THEN
        RAISE EXCEPTION 'fermi_caught grants';
    END IF;
END;
$grants$;

COMMIT;
