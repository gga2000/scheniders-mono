-- Behaviour test for the small per-row rules (24 Dec 2026).
--
-- Rules under test:
--   - which orders Fermi may charge for, and which count toward a trial;
--   - both fold into the query, so counting a store's orders is not a function
--     call per order;
--   - cancel reasons: a member reads only their shops', an admin of the shop
--     adds, edits and removes them, nobody else does.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

INSERT INTO public.orders (label, status, is_test, guide_practice, take_kind, till_session_id, deleted_at) VALUES
  ('confirmed',  'confirmed',        false, false, NULL,   NULL, NULL),
  ('no flags',   'delivered',        NULL,  NULL,  NULL,   NULL, NULL),
  ('courier',    'in_transit',       false, false, NULL,   NULL, NULL),
  ('done',       'completed',        false, false, NULL,   NULL, NULL),
  ('returning',  'return_pending',   false, false, NULL,   NULL, NULL),
  ('refunded',   'refund_delivered', false, false, NULL,   NULL, NULL),
  ('new',        'new',              false, false, NULL,   NULL, NULL),
  ('cancelled',  'cancelled',        false, false, NULL,   NULL, NULL),
  ('checkout',   'pending_checkout', false, false, NULL,   NULL, NULL),
  ('test',       'delivered',        true,  false, NULL,   NULL, NULL),
  ('practice',   'delivered',        false, true,  NULL,   NULL, NULL),
  ('staff take', 'delivered',        false, false, 'gift', NULL, NULL),
  ('till',       'delivered',        false, false, NULL,   gen_random_uuid(), NULL),
  ('deleted',    'delivered',        false, false, NULL,   NULL, now());

GRANT EXECUTE ON FUNCTION public.order_is_billable(public.orders), public.order_counts_for_trial(public.orders) TO service_role;
CREATE TEMP TABLE answers (label text, billable boolean, trial boolean);
CREATE TEMP TABLE plan_lines (line text);
GRANT ALL ON answers, plan_lines TO service_role;
BEGIN;
SET LOCAL ROLE service_role;
INSERT INTO answers SELECT o.label, public.order_is_billable(o), public.order_counts_for_trial(o) FROM public.orders o;
DO $$
DECLARE _l text;
BEGIN
  FOR _l IN EXPLAIN (VERBOSE) SELECT count(*) FROM public.orders o WHERE public.order_counts_for_trial(o) LOOP
    INSERT INTO plan_lines VALUES (_l);
  END LOOP;
END $$;
COMMIT;

SELECT pg_temp.check((SELECT array_agg(label ORDER BY label) FROM answers WHERE NOT billable)
                     = ARRAY['checkout', 'practice', 'staff take', 'test', 'till'], 'which orders are free');
SELECT pg_temp.check((SELECT array_agg(label ORDER BY label) FROM answers WHERE trial)
                     = ARRAY['confirmed', 'courier', 'done', 'no flags', 'refunded', 'returning'], 'which orders a trial counts');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM answers WHERE billable IS NULL OR trial IS NULL), 'always a yes or a no');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM plan_lines) AND NOT EXISTS (SELECT 1 FROM plan_lines WHERE line ~ 'order_(is_billable|counts_for_trial)'),
  'the rules fold into the query');

-- Cancel reasons. Shop A: Ali (admin), Noor (staff). Shop B: Omar (admin).
INSERT INTO public.test_members VALUES
  ('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 'employee'),
  ('a1000000-0000-4000-8000-000000000003', 'bb000000-0000-4000-8000-00000000000b', 'admin');
INSERT INTO public.order_reasons (tenant_id, label_ar) VALUES
  ('aa000000-0000-4000-8000-00000000000a', 'a1'), ('bb000000-0000-4000-8000-00000000000b', 'b1');

-- What one person sees, and how many rows each of their writes on both shops touches.
CREATE FUNCTION pg_temp.try_as(p_uid uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _seen text; _added integer := 0; _edited integer; _removed integer; _t uuid;
BEGIN
  PERFORM set_config('test.uid', coalesce(p_uid::text, ''), true);
  SET LOCAL ROLE authenticated;
  SELECT string_agg(label_ar, ',' ORDER BY label_ar) INTO _seen FROM public.order_reasons;
  FOREACH _t IN ARRAY ARRAY['aa000000-0000-4000-8000-00000000000a', 'bb000000-0000-4000-8000-00000000000b']::uuid[] LOOP
    BEGIN
      INSERT INTO public.order_reasons (tenant_id, label_ar) VALUES (_t, 'z');
      _added := _added + 1;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
  UPDATE public.order_reasons SET label_ar = label_ar WHERE label_ar IN ('a1', 'b1');
  GET DIAGNOSTICS _edited = ROW_COUNT;
  DELETE FROM public.order_reasons WHERE label_ar = 'z';
  GET DIAGNOSTICS _removed = ROW_COUNT;
  RESET ROLE;
  RETURN format('sees %s, adds %s, edits %s, removes %s', coalesce(_seen, 'none'), _added, _edited, _removed);
END $$;
SELECT pg_temp.check(pg_temp.try_as('a1000000-0000-4000-8000-000000000001') = 'sees a1, adds 1, edits 1, removes 1', 'an admin runs their own shop''s reasons');
SELECT pg_temp.check(pg_temp.try_as('a1000000-0000-4000-8000-000000000002') = 'sees a1, adds 0, edits 0, removes 0', 'staff only read them');
SELECT pg_temp.check(pg_temp.try_as('a1000000-0000-4000-8000-000000000003') = 'sees b1, adds 1, edits 1, removes 1', 'another shop''s admin stays in their shop');
SELECT pg_temp.check(pg_temp.try_as(NULL) = 'sees none, adds 0, edits 0, removes 0', 'nobody signed in, nothing');
DO $$
BEGIN
  PERFORM set_config('test.uid', 'a1000000-0000-4000-8000-000000000001', true);
  SET LOCAL ROLE authenticated;
  UPDATE public.order_reasons SET tenant_id = 'bb000000-0000-4000-8000-00000000000b' WHERE label_ar = 'a1';
  RAISE EXCEPTION 'FAIL an admin moved a reason to another shop';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.order_reasons'::regclass AND polcmd = '*'),
  'no rule covers reads and writes together');
