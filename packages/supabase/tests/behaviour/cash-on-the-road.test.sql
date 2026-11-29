-- Behaviour test for the money on the road (audit E-01, E-10), run against the
-- newest definitions in packages/supabase/migrations (see run.sh). Every check
-- raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   both pages count the same parcels on the road: get_cash_on_the_road (read
--   by Advanced Finances and by Finances' strip) and finance_summary_core's
--   road agree on every parcel, its count and its stuck count;
--   left off the road: a parcel Prime delivered (any of its three delivered
--   states) or is bringing back, a parcel a confirmed courier payment of the
--   shop already paid, a «confirmed» order that never shipped, a return, a
--   test order, stock taken in person, a trashed order, another shop's order;
--   kept on the road: a cancelled Prime shipment, a Prime parcel still out, a
--   parcel named only in a payment file not confirmed yet or in another shop's file;
--   what Prime holds on parcels it delivered is answered beside the road, by
--   finance_summary_core's prime_held rule;
--   a prepaid parcel is on the road at 0 IQD: nothing is left to collect (E-10),
--   which is the one place the amount differs from finance_summary_core's;
--   a parcel is aged from its last real move into in_transit (an edit row is
--   not one), else from updated_at; 15 days or more is stuck;
--   only a member of the shop who is its admin or may see its finances reads
--   it, never while the bill is unpaid, and the row function behind it is
--   closed to every app role.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- The SQLSTATE a statement raises, or NULL.
CREATE FUNCTION pg_temp.state(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END $$;
-- Finances' road: finance_summary_core's cash block, period aside (the road is "now").
CREATE FUNCTION pg_temp.core_cash(p_tenant uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.finance_summary_core(p_tenant, current_date - 30, current_date) -> 'cash';
$$;
-- The one rule, read the way the pages read it.
CREATE FUNCTION pg_temp.road(p_tenant uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.get_cash_on_the_road(p_tenant);
$$;
CREATE FUNCTION pg_temp.as_member(p_member text, p_admin text, p_viewer text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.member_of', coalesce(p_member, ''), false),
         set_config('test.admin_of', coalesce(p_admin, ''), false),
         set_config('test.finance_viewer_of', coalesce(p_viewer, ''), false);
$$;

-- A: the shop under test. B: another shop. L: a shop whose bill is unpaid.
\set A '''30000000-0000-4000-8000-00000000000a'''
\set B '''30000000-0000-4000-8000-00000000000b'''
\set L '''30000000-0000-4000-8000-00000000000c'''

INSERT INTO public.orders (id, tenant_id, order_id, status, price, payment_status, is_return, is_test, take_kind, deleted_at, created_at, updated_at) VALUES
  -- On the road.
  ('a0000000-0000-4000-8000-000000000001', :A, 'A-fresh',     'in_transit', 40000, 'cod',     false, false, null, null, now() - interval '30 days', now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000002', :A, 'A-edited',    'in_transit', 40000, 'cod',     false, false, null, null, now() - interval '30 days', now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000003', :A, 'A-nohistory', 'in_transit', 40000, 'pending', false, false, null, null, now() - interval '30 days', now() - interval '16 days'),
  ('a0000000-0000-4000-8000-000000000004', :A, 'A-primecancelled', 'in_transit', 10000, 'cod', false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000005', :A, 'A-primeout',  'in_transit', 20000, 'cod',     false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000006', :A, 'A-filepending', 'in_transit', 15000, 'cod',   false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000007', :A, 'A-prepaid',   'in_transit', 60000, 'prepaid', false, false, null, null, now() - interval '30 days', now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000008', :A, 'A-otherfile', 'in_transit', 12000, 'cod',     false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  -- Off the road.
  ('a0000000-0000-4000-8000-000000000011', :A, 'A-primedelivered', 'in_transit', 50000, 'cod', false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000012', :A, 'A-primepart', 'in_transit', 45000, 'cod',     false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000013', :A, 'A-primeprice', 'in_transit', 41000, 'cod',    false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000014', :A, 'A-primereturning', 'in_transit', 30000, 'cod', false, false, null, null, now() - interval '30 days', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000015', :A, 'A-courierpaid', 'in_transit', 35000, 'cod',   false, false, null, null, now() - interval '30 days', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000016', :A, 'A-confirmed1', 'confirmed', 25000, 'cod',     false, false, null, null, now() - interval '100 days', now() - interval '100 days'),
  ('a0000000-0000-4000-8000-000000000017', :A, 'A-confirmed2', 'confirmed', 25000, 'cod',     false, false, null, null, now() - interval '100 days', now() - interval '100 days'),
  ('a0000000-0000-4000-8000-000000000018', :A, 'A-return',    'in_transit', -44750, 'cod',    true,  false, null, null, now() - interval '30 days', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000019', :A, 'A-test',      'in_transit', 9000, 'cod',      false, true,  null, null, now() - interval '30 days', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-00000000001a', :A, 'A-take',      'in_transit', 9000, 'cod',      false, false, 'stock', null, now() - interval '30 days', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-00000000001b', :A, 'A-trashed',   'in_transit', 9000, 'cod',      false, false, null, now(), now() - interval '30 days', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-00000000001c', :A, 'A-delivered', 'delivered', 70000, 'cod',      false, false, null, null, now() - interval '30 days', now() - interval '2 days'),
  -- B's parcel, and L's.
  ('b0000000-0000-4000-8000-000000000001', :B, 'B-out',       'in_transit', 99000, 'cod',     false, false, null, null, now() - interval '5 days', now() - interval '2 days'),
  ('c0000000-0000-4000-8000-000000000001', :L, 'L-out',       'in_transit', 5000, 'cod',      false, false, null, null, now() - interval '5 days', now() - interval '2 days');

INSERT INTO public.order_status_history (order_id, tenant_id, from_status, to_status, changed_at) VALUES
  ('a0000000-0000-4000-8000-000000000001', :A, 'confirmed', 'in_transit', now() - interval '2 days'),
  -- Shipped 20 days ago; edited yesterday (an audit row from = to is not a move).
  ('a0000000-0000-4000-8000-000000000002', :A, 'confirmed', 'in_transit', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000002', :A, 'in_transit', 'in_transit', now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000007', :A, 'confirmed', 'in_transit', now() - interval '18 days'),
  ('a0000000-0000-4000-8000-000000000014', :A, 'confirmed', 'in_transit', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000015', :A, 'confirmed', 'in_transit', now() - interval '20 days');

INSERT INTO public.prime_shipments (order_id, tenant_id, shipment_status, shipment_charge, receipt_amount_iqd, cancelled_at, status_changed_at) VALUES
  ('a0000000-0000-4000-8000-000000000004', :A, 'DELIVERED', 5000, 10000, now() - interval '3 days', now() - interval '3 days'),
  ('a0000000-0000-4000-8000-000000000005', :A, 'IN_TRANSIT', 5000, null, null, now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000011', :A, 'DELIVERED', 5000, 50000, null, now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000012', :A, 'PART_DELIVERED', 5000, 30000, null, now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000013', :A, 'DELIVERED_CHANGE_PRICE', 5000, 38000, null, now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000014', :A, 'FAILED_DELIVER_RETURNED_TO_SENDER', 5000, null, null, now() - interval '4 days');

-- Delivered by Prime and already paid out: no longer held by Prime.
INSERT INTO public.prime_shipments (order_id, tenant_id, shipment_status, shipment_charge, receipt_amount_iqd, payment_id, cancelled_at, status_changed_at) VALUES
  ('a0000000-0000-4000-8000-00000000001c', :A, 'DELIVERED', 5000, 70000, 7, null, now() - interval '2 days');

INSERT INTO public.delivery_imports (id, tenant_id, status, payment_date) VALUES
  ('d0000000-0000-4000-8000-000000000001', :A, 'confirmed', now() - interval '1 day'),
  ('d0000000-0000-4000-8000-000000000002', :A, 'pending', now() - interval '1 day'),
  -- Another shop's confirmed file that names A's parcel: it never pays A.
  ('d0000000-0000-4000-8000-000000000003', :B, 'confirmed', now() - interval '1 day');
INSERT INTO public.delivery_import_items (import_id, order_id, pdf_amount, pdf_net_amount, pdf_delivery_fee) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000015', 35000, 30000, 5000),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000006', 15000, 10000, 5000),
  ('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000008', 12000, 7000, 5000);

SELECT pg_temp.as_member(:A, :A, null);

-- 1. The parcels on the road, and what each counts.
CREATE TEMP TABLE road_a AS
  SELECT (p ->> 'id')::uuid AS id, (p ->> 'amount')::numeric AS amount, (p ->> 'since')::timestamptz AS since
  FROM jsonb_array_elements(pg_temp.road(:A) -> 'parcels') p;
SELECT pg_temp.check(
  (SELECT array_agg(o.order_id ORDER BY o.order_id) FROM road_a r JOIN public.orders o ON o.id = r.id)
    = ARRAY['A-edited', 'A-filepending', 'A-fresh', 'A-nohistory', 'A-otherfile', 'A-prepaid', 'A-primecancelled', 'A-primeout'],
  'the road holds exactly the parcels still out for delivery');
SELECT pg_temp.check(
  (SELECT amount FROM road_a WHERE id = 'a0000000-0000-4000-8000-000000000007') = 0,
  'a prepaid parcel is on the road with nothing left to collect');
SELECT pg_temp.check(
  (SELECT amount FROM road_a WHERE id = 'a0000000-0000-4000-8000-000000000001') = 40000,
  'a cash parcel counts at its price');
SELECT pg_temp.check(
  (pg_temp.road(:A) -> 'in_transit') = jsonb_build_object('count', 8, 'amount', 40000 * 3 + 10000 + 20000 + 15000 + 12000),
  'the road adds up: 8 parcels, 177,000 IQD (the prepaid one at 0)');

-- 2. Aged from the last real move into in_transit, else updated_at; 15 days is stuck.
SELECT pg_temp.check(
  (SELECT abs(extract(epoch FROM (since - (now() - interval '20 days')))) < 1 FROM road_a WHERE id = 'a0000000-0000-4000-8000-000000000002'),
  'an edit after shipping does not reset the parcel''s age');
SELECT pg_temp.check(
  (SELECT abs(extract(epoch FROM (since - (now() - interval '16 days')))) < 1 FROM road_a WHERE id = 'a0000000-0000-4000-8000-000000000003'),
  'with no history a parcel is aged from updated_at');
SELECT pg_temp.check(
  (pg_temp.road(:A) -> 'stuck') = jsonb_build_object('count', 3, 'amount', 80000),
  'three parcels are out 15 days or more; the prepaid one adds no money at risk');

-- 3. Both pages agree: the same parcels as finance_summary_core's road, the same
--    count, the same stuck count, and the same money but for prepaid parcels.
SELECT pg_temp.check(
  (pg_temp.core_cash(:A) -> 'in_transit' ->> 'count')::int = (pg_temp.road(:A) -> 'in_transit' ->> 'count')::int,
  'Finances and Advanced Finances count the same parcels on the road');
SELECT pg_temp.check(
  (pg_temp.core_cash(:A) -> 'stuck' ->> 'count')::int = (pg_temp.road(:A) -> 'stuck' ->> 'count')::int,
  'Finances and Advanced Finances count the same stuck parcels');
SELECT pg_temp.check(
  (pg_temp.core_cash(:A) -> 'in_transit' ->> 'amount')::numeric
    = (pg_temp.road(:A) -> 'in_transit' ->> 'amount')::numeric + 60000,
  'the road money differs from finance_summary_core''s only by the prepaid parcel''s price');
SELECT pg_temp.check(
  (pg_temp.core_cash(:A) -> 'stuck' ->> 'amount')::numeric
    = (pg_temp.road(:A) -> 'stuck' ->> 'amount')::numeric + 60000,
  'the stuck money differs only by the prepaid parcel''s price');
-- With no prepaid parcel the two are equal to the dinar.
UPDATE public.orders SET payment_status = 'cod' WHERE id = 'a0000000-0000-4000-8000-000000000007';
SELECT pg_temp.check(
  (pg_temp.core_cash(:A) -> 'in_transit') = (pg_temp.road(:A) -> 'in_transit')
    AND (pg_temp.core_cash(:A) -> 'stuck') = (pg_temp.road(:A) -> 'stuck'),
  'without prepaid parcels both pages show the same money on the road and stuck');
UPDATE public.orders SET payment_status = 'paid' WHERE id = 'a0000000-0000-4000-8000-000000000007';
SELECT pg_temp.check(
  (pg_temp.road(:A) -> 'in_transit' ->> 'amount')::numeric = 177000,
  'payment_status paid is prepaid too, as lib/order-money isPrepaid reads it');
-- Finances names the parcel Prime is bringing back apart; it is never on the road.
SELECT pg_temp.check(
  (pg_temp.core_cash(:A) -> 'returning' ->> 'count')::int = 1
    AND NOT EXISTS (SELECT 1 FROM road_a WHERE id = 'a0000000-0000-4000-8000-000000000014'),
  'a parcel Prime is bringing back is returning, not cash on the road');

-- The parcels Prime delivered are off the road but not lost: the road answers
-- what Prime holds for them, by finance_summary_core's own prime_held rule.
SELECT pg_temp.check(
  (pg_temp.road(:A) -> 'prime_held') = jsonb_build_object('parcels', 3, 'collected', 50000 + 30000 + 38000, 'fee', 15000),
  'Prime holds what it collected on its three delivered parcels; a cancelled or paid-out shipment is not held');
SELECT pg_temp.check(
  (pg_temp.road(:A) -> 'prime_held') = (pg_temp.core_cash(:A) -> 'prime_held'),
  'Advanced Finances and Finances read the same money held by Prime');

-- 4. Each shop reads only its own road.
SELECT pg_temp.as_member(:B, :B, null);
SELECT pg_temp.check(
  (pg_temp.road(:B) -> 'in_transit') = jsonb_build_object('count', 1, 'amount', 99000),
  'another shop sees only its own parcel');
SELECT pg_temp.check(
  (pg_temp.road(:B) -> 'prime_held') = jsonb_build_object('parcels', 0, 'collected', 0, 'fee', 0),
  'and none of another shop''s Prime money');

-- 5. Who may read it.
SELECT pg_temp.as_member(:A, null, :A);
SELECT pg_temp.check(
  (pg_temp.road(:A) -> 'in_transit' ->> 'count')::int = 8,
  'a member who may see the finances reads the road');
SELECT pg_temp.as_member(:A, null, null);
SELECT pg_temp.check(
  pg_temp.state($q$SELECT public.get_cash_on_the_road('30000000-0000-4000-8000-00000000000a')$q$) = '42501',
  'a member without the finances permission is refused');
SELECT pg_temp.as_member(:B, :A, :A);
SELECT pg_temp.check(
  pg_temp.state($q$SELECT public.get_cash_on_the_road('30000000-0000-4000-8000-00000000000a')$q$) = '42501',
  'someone who is not a member of the shop is refused');
SELECT pg_temp.as_member(:A, :A, null);
SELECT pg_temp.check(
  pg_temp.state($q$SELECT public.get_cash_on_the_road(NULL)$q$) = '22023',
  'no shop, no answer');
SELECT set_config('test.locked', :L, false);
SELECT pg_temp.as_member(:L, :L, null);
SELECT pg_temp.check(
  pg_temp.state($q$SELECT public.get_cash_on_the_road('30000000-0000-4000-8000-00000000000c')$q$) = 'PT402',
  'a shop whose bill is unpaid cannot read its finances');
SELECT set_config('test.locked', '', false);
SELECT pg_temp.check(
  (pg_temp.road(:L) -> 'in_transit' ->> 'count')::int = 1,
  'once paid, the shop reads its road again');

-- 6. Grants.
SELECT pg_temp.check(has_function_privilege('authenticated', 'public.get_cash_on_the_road(uuid)', 'EXECUTE'), 'a signed-in member may call the gate');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.get_cash_on_the_road(uuid)', 'EXECUTE'), 'a signed-out caller may not');
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.cash_on_the_road_core(uuid)', 'EXECUTE'), 'the row function, which checks nobody, is closed to members');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.cash_on_the_road_core(uuid)', 'EXECUTE'), 'and to signed-out callers');
SELECT pg_temp.check(
  (SELECT prosecdef FROM pg_proc WHERE oid = 'public.get_cash_on_the_road(uuid)'::regprocedure)
    AND NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.cash_on_the_road_core(uuid)'::regprocedure),
  'the gate runs as its owner; the row function does not');
SET ROLE authenticated;
SELECT pg_temp.check(
  pg_temp.state($q$SELECT * FROM public.cash_on_the_road_core('30000000-0000-4000-8000-00000000000a')$q$) = '42501',
  'a member calling the row function directly is refused');
SELECT pg_temp.as_member(:A, :A, null);
SELECT pg_temp.check(
  (public.get_cash_on_the_road('30000000-0000-4000-8000-00000000000a') -> 'in_transit' ->> 'count')::int = 8,
  'a member reads the road through the gate');
RESET ROLE;
