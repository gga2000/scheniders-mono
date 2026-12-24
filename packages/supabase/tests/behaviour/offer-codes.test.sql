-- Behaviour test for offer codes, partners' commission and offer limits, run
-- against the newest definitions in packages/supabase/migrations (see run.sh).
--
-- Rules under test: a partner earns a fixed amount or a percent of the goods
-- after every discount and without delivery, only on delivered orders; the
-- rate is the one of the day the order was placed; returned, cancelled and
-- own-phone orders earn nothing; a merged order counts once; owed = earned -
-- paid, and a payment is one expense; a code's and an offer's limits hold
-- under the order lock and a cancelled order gives its place back; a visitor
-- cannot read a key offer; one shop cannot touch another's rows.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.eq(p_got anyelement, p_want anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;

CREATE FUNCTION pg_temp.refused(p_sql text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN insufficient_privilege THEN RETURN;
  END;
  RAISE EXCEPTION 'FAIL not refused: %', p_sql;
END $$;

\set A '00000000-0000-4000-8000-0000000000a1'
\set B '00000000-0000-4000-8000-0000000000b2'
\set P '10000000-0000-4000-8000-000000000001'
\set KEY10 '30000000-0000-4000-8000-000000000001'
\set LIM2 '30000000-0000-4000-8000-000000000002'
\set ONCE '30000000-0000-4000-8000-000000000003'
\set SARA '60000000-0000-4000-8000-000000000001'
\set OMAR '60000000-0000-4000-8000-000000000002'
\set CSARA '70000000-0000-4000-8000-000000000001'
\set COMAR '70000000-0000-4000-8000-000000000002'
\set CTWO '70000000-0000-4000-8000-000000000003'
\set CDEAD '70000000-0000-4000-8000-000000000004'

INSERT INTO public.tenants (id, name) VALUES (:'A', 'A'), (:'B', 'B');
INSERT INTO public.products (id, tenant_id, slug, price, cost) VALUES (:'P', :'A', 'envoy', 30000, 10000);
INSERT INTO public.offers (id, tenant_id, scope_kind, reward_kind, reward_value, is_active, access, max_orders, once_per_phone, show_left) VALUES
  (:'KEY10', :'A', 'store', 'percent', 10, true, 'key', NULL, false, false),
  (:'LIM2',  :'A', 'store', 'free_delivery', NULL, true, 'auto', 2, false, true),
  (:'ONCE',  :'A', 'store', 'free_delivery', NULL, true, 'auto', NULL, true, false);
INSERT INTO public.offer_partners (id, tenant_id, name, phone, commission_kind, commission_value) VALUES
  (:'SARA', :'A', 'Sara', '07709999999', 'fixed', 2000), (:'OMAR', :'A', 'Omar', NULL, 'percent', 10);
INSERT INTO public.offer_codes (id, tenant_id, code, offer_id, partner_id, once_per_phone, max_uses, ends_at) VALUES
  (:'CSARA', :'A', 'SARA', :'KEY10', :'SARA', true, NULL, NULL),
  (:'COMAR', :'A', 'omar-1', NULL, :'OMAR', false, NULL, NULL),
  (:'CTWO',  :'A', 'TWO', :'KEY10', NULL, false, 2, NULL),
  (:'CDEAD', :'A', 'DEAD', :'KEY10', NULL, true, NULL, now() - interval '1 day');

CREATE FUNCTION public.t_order(p_phone text, p_price int, p_key jsonb, p_offers jsonb DEFAULT NULL, p_idem text DEFAULT NULL) RETURNS uuid
LANGUAGE sql AS $$
  SELECT (public.create_storefront_order(
    jsonb_build_object('order_id', 'T' || floor(random() * 1e9), 'phone', p_phone, 'price', p_price, 'delivery_fee', 5000,
                       'items', '[]'::jsonb, 'idempotency_key', p_idem, 'offer_key', p_key, 'offer_rows', p_offers),
    '00000000-0000-4000-8000-0000000000a1', '{}'::uuid[], 10)->>'id')::uuid
$$;
CREATE FUNCTION public.t_try(p_phone text, p_key jsonb, p_offers jsonb DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
DECLARE h text; d text;
BEGIN
  PERFORM public.t_order(p_phone, 27000, p_key, p_offers);
  RETURN 'placed';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS h = PG_EXCEPTION_HINT, d = PG_EXCEPTION_DETAIL;
  RETURN coalesce(nullif(h, ''), SQLSTATE || ' ' || SQLERRM) || CASE WHEN d <> '' THEN ' ' || right(d, 1) ELSE '' END;
END $$;
CREATE FUNCTION public.t_key(p_code uuid, p_saved int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('code_id', p_code, 'saved_iqd', p_saved)
$$;
CREATE FUNCTION public.t_off(p_offer uuid, p_kind text, p_saved int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_array(jsonb_build_object('offer_id', p_offer, 'kind', p_kind, 'saved_iqd', p_saved))
$$;
CREATE TEMP TABLE placed (name text PRIMARY KEY, id uuid);

SELECT pg_temp.eq(public.partner_commission('percent', 10, 26999), 2700::numeric, 'percent is rounded to a whole dinar');
SELECT pg_temp.eq(public.partner_commission('fixed', 2000, 1500), 1500::numeric, 'a fixed commission never passes the sale');
SELECT pg_temp.eq(public.partner_commission('fixed', 2000, 0), 0::numeric, 'nothing sold, nothing earned');

-- Sara: 2,000 per order. ------------------------------------------------------
INSERT INTO placed VALUES ('s1', public.t_order('07701111111', 27000, public.t_key(:'CSARA', 3000), public.t_off(:'KEY10', 'basket', 3000)));
SELECT pg_temp.eq((SELECT ROW(code_lower, partner_id, commission_kind, commission_value, own_order, saved_iqd)::text FROM public.coupon_redemptions
                    WHERE order_id = (SELECT id FROM placed WHERE name = 's1')),
                  ROW('sara', :'SARA'::uuid, 'fixed', 2000, false, 3000)::text, 'the order carries the code and the partner''s terms');
SELECT pg_temp.eq((SELECT phone_normalized FROM public.order_offers WHERE order_id = (SELECT id FROM placed WHERE name = 's1')), '07701111111', 'the offer row is written with the order');
SELECT pg_temp.eq(NOT ((SELECT received FROM public.orders WHERE id = (SELECT id FROM placed WHERE name = 's1')) ?| ARRAY['offer_key', 'offer_rows']), true, 'the order row never sees them');
SELECT pg_temp.eq(public.t_try('+964 770 111 1111', public.t_key(:'CSARA', 3000)), 'COUPON_USED_BY_PHONE', 'once per phone, however it is written');
SELECT pg_temp.eq(public.t_try('07701111111', public.t_key(:'CSARA', 0)), 'placed', 'a code that took nothing off never refuses');
UPDATE public.orders SET status = 'cancelled' WHERE id IN (SELECT r.order_id FROM public.coupon_redemptions r WHERE r.saved_iqd = 0);
INSERT INTO placed VALUES ('s2', public.t_order('07702222222', 27000, public.t_key(:'CSARA', 3000)));
INSERT INTO placed VALUES ('s3', public.t_order('07703333333', 27000, public.t_key(:'CSARA', 3000)));
INSERT INTO placed VALUES ('s4', public.t_order('07709999999', 27000, public.t_key(:'CSARA', 3000)));

-- Omar: 10% of the goods, after the discount, without delivery. ----------------
INSERT INTO placed VALUES ('o1', public.t_order('07704444444', 40000, public.t_key(:'COMAR', 0)));
INSERT INTO placed VALUES ('o2', public.t_order('07704444444', 20000, public.t_key(:'COMAR', 0)));

SELECT set_config('test.member_of', :'A', false), set_config('test.can', 'system.financials.view,system.financials.edit,products.edit', false);
CREATE FUNCTION public.t_bal(p uuid) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws('|', delivered, open, returned, cancelled, sales, earned, waiting, paid, owed)
    FROM public.partner_balances('00000000-0000-4000-8000-0000000000a1') WHERE partner_id = p
$$;
SELECT pg_temp.eq(public.t_bal(:'SARA'), '0|4|0|1|0|0|6000|0|0', 'on the way: waiting, nothing owed; her own order waits for nothing');
UPDATE public.orders SET status = 'delivered' WHERE id IN (SELECT id FROM placed);
SELECT pg_temp.eq(public.t_bal(:'SARA'), '4|0|0|1|108000|6000|0|0|6000', 'delivered: earned and owed, except her own order');
SELECT pg_temp.eq(public.t_bal(:'OMAR'), '2|0|0|0|60000|6000|0|0|6000', 'percent of the goods');

-- A new rate does not touch orders already placed.
UPDATE public.offer_partners SET commission_value = 5000 WHERE id = :'SARA';
SELECT pg_temp.eq(public.t_bal(:'SARA'), '4|0|0|1|108000|6000|0|0|6000', 'a new rate is for new orders');

-- Money back on part of an order lowers the base; a return takes it all away.
UPDATE public.orders SET refunded_amount = 10000 WHERE id = (SELECT id FROM placed WHERE name = 'o1');
SELECT pg_temp.eq(public.t_bal(:'OMAR'), '2|0|0|0|50000|5000|0|0|5000', 'a partial refund lowers the commission');
UPDATE public.orders SET refund_status = 'refunded' WHERE id = (SELECT id FROM placed WHERE name = 'o1');
SELECT pg_temp.eq(public.t_bal(:'OMAR'), '1|0|1|0|20000|2000|0|0|2000', 'a returned order earns nothing');
UPDATE public.orders SET status = 'rejected' WHERE id = (SELECT id FROM placed WHERE name = 's3');
SELECT pg_temp.eq(public.t_bal(:'SARA'), '3|0|1|1|81000|4000|0|0|4000', 'a refused order earns nothing');

-- Paying. ----------------------------------------------------------------------
SELECT public.record_partner_payment(:'A', '80000000-0000-4000-8000-000000000001', :'SARA', 3000, '2026-12-20', ' cash ');
SELECT public.record_partner_payment(:'A', '80000000-0000-4000-8000-000000000001', :'SARA', 3000, '2026-12-20', 'cash');
SELECT pg_temp.eq(public.t_bal(:'SARA'), '3|0|1|1|81000|4000|0|3000|1000', 'paid once however often the button is pressed');
SELECT pg_temp.eq((SELECT string_agg(concat_ws('|', category, amount, description, notes, source, expense_date), ';') FROM public.expenses),
                  'marketing|3000|Sara|cash|offer_partner|2026-12-20', 'one payment is one expense');
UPDATE public.orders SET refund_status = 'refunded' WHERE id IN (SELECT id FROM placed WHERE name IN ('s1', 's2'));
SELECT pg_temp.eq(public.t_bal(:'SARA'), '1|0|3|1|27000|0|0|3000|-3000', 'returned after payment: the shop is ahead by it');
SELECT public.void_partner_payment(:'A', '80000000-0000-4000-8000-000000000001');
SELECT public.void_partner_payment(:'A', '80000000-0000-4000-8000-000000000001');
SELECT pg_temp.eq(public.t_bal(:'SARA'), '1|0|3|1|27000|0|0|0|0', 'a voided payment stops counting');
SELECT pg_temp.eq((SELECT count(*) FROM public.expenses), 0::bigint, 'and leaves the expenses');
DO $$ BEGIN
  PERFORM public.record_partner_payment('00000000-0000-4000-8000-0000000000a1', gen_random_uuid(), '60000000-0000-4000-8000-000000000001', 1000, current_date + 5);
  RAISE EXCEPTION 'FAIL a payment in the future was taken';
EXCEPTION WHEN invalid_parameter_value THEN NULL; END $$;

-- Merged orders count once, on the kept one. ---------------------------------------
INSERT INTO placed VALUES ('m1', public.t_order('07705555555', 10000, public.t_key(:'COMAR', 0)));
INSERT INTO placed VALUES ('m2', public.t_order('07705555555', 10000, public.t_key(:'COMAR', 0)));
INSERT INTO placed VALUES ('plain', public.t_order('07706666666', 5000, NULL));
INSERT INTO placed VALUES ('m3', public.t_order('07706666666', 10000, public.t_key(:'COMAR', 0)));
SELECT public.merge_orders_atomic((SELECT id FROM placed WHERE name = 'm1'), (SELECT id FROM placed WHERE name = 'm2'), :'A');
SELECT public.merge_orders_atomic((SELECT id FROM placed WHERE name = 'plain'), (SELECT id FROM placed WHERE name = 'm3'), :'A');
UPDATE public.orders SET status = 'delivered' WHERE id IN (SELECT id FROM placed WHERE name IN ('m1', 'plain'));
SELECT pg_temp.eq(public.t_bal(:'OMAR'), '3|0|1|0|55000|5500|0|0|5500', 'a merged order counts once, with the sum it became');
SELECT pg_temp.eq((SELECT count(*) FROM public.partner_statement_orders(:'A', :'OMAR')), 4::bigint, 'the statement lists the same orders');

-- Kept after the commission. ---------------------------------------------------------
SELECT pg_temp.eq((SELECT kept FROM public.offer_result_money(:'A', '-infinity', 'infinity', ARRAY[(SELECT id FROM placed WHERE name = 'o2')])),
                  (20000 - 2000)::numeric, 'kept = goods + delivery - courier - commission');

-- Limits. -----------------------------------------------------------------------------
SELECT pg_temp.eq(public.t_try('07710000001', public.t_key(:'CTWO', 3000)), 'placed', 'first of two');
SELECT pg_temp.eq(public.t_try('07710000002', public.t_key(:'CTWO', 3000)), 'placed', 'second of two');
SELECT pg_temp.eq(public.store_offer_key(:'A', ' two ')->>'state', 'used_up', 'the store is told it is used up');
SELECT pg_temp.eq(public.t_try('07710000003', public.t_key(:'CTWO', 3000)), 'COUPON_USED_UP', 'the third is refused');
UPDATE public.orders SET status = 'cancelled' WHERE phone = '07710000002';
SELECT pg_temp.eq(public.t_try('07710000003', public.t_key(:'CTWO', 3000)), 'placed', 'a cancelled order gives its place back');
SELECT pg_temp.eq(public.t_try('07710000004', public.t_key(:'CDEAD', 3000)), 'OFFER_KEY_ENDED', 'an ended code cannot lower a price');
SELECT pg_temp.eq(public.t_try('07710000004', public.t_key(:'CDEAD', 0)), 'placed', 'an ended code that took nothing off is ignored');
SELECT pg_temp.eq((SELECT count(*) FROM public.coupon_redemptions WHERE code_id = :'CDEAD'), 0::bigint, 'and not recorded');

SELECT pg_temp.eq(public.t_try('07711000001', NULL, public.t_off(:'LIM2', 'delivery', 5000)), 'placed', 'offer: first of two');
SELECT pg_temp.eq((SELECT orders_left FROM public.offers_left(:'A')), 1, 'offer: one left');
SELECT pg_temp.eq(public.t_try('07711000002', NULL, public.t_off(:'LIM2', 'delivery', 5000)), 'placed', 'offer: second of two');
SELECT pg_temp.eq(public.t_try('07711000003', NULL, public.t_off(:'LIM2', 'delivery', 5000)), 'OFFER_USED_UP 2', 'offer: full');
UPDATE public.orders SET status = 'rejected' WHERE phone = '07711000001';
SELECT pg_temp.eq(public.t_try('07711000003', NULL, public.t_off(:'LIM2', 'delivery', 5000)), 'placed', 'offer: a refused order gives its place back');
SELECT pg_temp.eq(public.t_try('07711000009', NULL, public.t_off(:'ONCE', 'delivery', 5000)), 'placed', 'offer once: first time');
SELECT pg_temp.eq(public.t_try('07711000009', NULL, public.t_off(:'ONCE', 'delivery', 5000)), 'OFFER_USED_BY_PHONE 3', 'offer once: second time');

-- The store's answer. ---------------------------------------------------------------------
SELECT pg_temp.eq(public.store_offer_key(:'A', 'nope'), NULL::jsonb, 'an unknown code is nothing');
SELECT pg_temp.eq(public.store_offer_key(:'B', 'SARA'), NULL::jsonb, 'another shop''s code is nothing');
SELECT pg_temp.eq((SELECT concat_ws('|', k->>'state', k->>'partner_name', k->'offer'->>'reward_kind') FROM public.store_offer_key(:'A', 'sArA') k), 'live|Sara|percent', 'a live code brings its offer');
SELECT pg_temp.eq(public.store_offer_key(:'A', 'sara')->'offer' ? 'loss_confirmed_at', false, 'never the loss mark');
SELECT pg_temp.eq(public.store_offer_key(:'A', 'dead')->>'state', 'ended', 'an old code has ended');
UPDATE public.offer_partners SET is_active = false WHERE id = :'SARA';
SELECT pg_temp.eq(public.store_offer_key(:'A', 'sara')->>'state', 'off', 'a paused partner pauses the code');
UPDATE public.offer_partners SET is_active = true WHERE id = :'SARA';

-- Code numbers and the watch. -------------------------------------------------------------------
INSERT INTO public.offer_code_visits (code_id, visitor, tenant_id) SELECT :'CTWO', gen_random_uuid(), :'A' FROM generate_series(1, 7);
SELECT pg_temp.eq((SELECT concat_ws('|', visits, used, orders, delivered, open, cancelled) FROM public.offer_code_stats(:'A') WHERE code_id = :'CTWO'), '7|2|3|0|2|1', 'a code''s own numbers');
SELECT public.t_order('0771200000' || g, 9000, public.t_key(:'COMAR', 0)) FROM generate_series(1, 9) g;
UPDATE public.orders SET status = CASE WHEN phone < '07712000005' THEN 'rejected' ELSE 'delivered' END WHERE phone LIKE '07712%';
-- The rest of the shop does well, so Omar's refused orders stand out.
INSERT INTO public.orders (tenant_id, status, phone) SELECT :'A', 'delivered', '07713000000' FROM generate_series(1, 60);
SELECT public.t_order('07714000000', 9000, public.t_key(:'COMAR', 0)) FROM generate_series(1, 3);
SELECT pg_temp.eq((SELECT string_agg(concat_ws('|', flag, n, of_total, phone), ';' ORDER BY flag) FROM public.offer_code_flags(:'A') WHERE code_id = :'COMAR'),
                  'phone|3|07714000000;refused|5|13', 'refused orders and a repeated phone');
SELECT pg_temp.eq((SELECT string_agg(flag, ';') FROM public.offer_code_flags(:'A') WHERE code_id = :'CSARA'), 'own', 'her own order');

-- The mark on the order card says what the creators page says. ------------------------------------
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_array_elements(public.order_code_marks(:'A'))),
                  (SELECT count(*) FROM public.offer_code_orders(:'A')), 'one mark per order with a code');
SELECT pg_temp.eq((SELECT coalesce(sum((m->>'commission')::numeric), 0) FROM jsonb_array_elements(public.order_code_marks(:'A')) m WHERE m->>'partner_id' = :'OMAR' AND m->>'outcome' = 'delivered'),
                  (SELECT earned FROM public.partner_balances(:'A') WHERE partner_id = :'OMAR'), 'the marks add up to what he earned');
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_array_elements(public.order_code_marks(:'A')) m WHERE m->>'code' IS NULL), 0::bigint, 'every mark names its code');
-- The store's server is the service role: it reads the codes and places the
-- order, and it is no member, so the merchant's pages refuse it. ------------------------
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.eq((SELECT public.create_storefront_order(
    jsonb_build_object('order_id', 'T-SERVER', 'phone', '07715000000', 'price', 9000, 'delivery_fee', 5000, 'items', '[]'::jsonb,
                       'offer_key', public.t_key(:'COMAR', 0)), :'A', '{}'::uuid[], 10)->>'id') IS NOT NULL, true, 'the server places an order with a code');
SELECT pg_temp.eq(public.store_offer_key(:'A', 'two') IS NOT NULL, true, 'the server reads a code');
SELECT pg_temp.eq((SELECT count(*) FROM public.offers_left(:'A')) > 0, true, 'and what is left');
SELECT pg_temp.eq(public.offer_used(:'A', :'LIM2', NULL, 2) <= 2, true, 'and an offer''s orders, up to its limit');
SELECT pg_temp.eq(public.offer_code_used(:'A', :'COMAR', '07714000000', NULL) >= 0, true, 'and a code''s');
SELECT pg_temp.eq(public.partner_commission('percent', 10, 9000), 900::numeric, 'the money rule, as the service role');
SELECT pg_temp.eq((SELECT commission FROM public.offer_code_orders(:'A') WHERE phone = '07715000000'), 900::numeric, 'the order''s commission, as the service role');
SET LOCAL test.member_of = '';
SET LOCAL test.can = '';
SELECT pg_temp.refused($$SELECT public.offer_code_stats('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.refused($$SELECT public.order_code_marks('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.refused($$SELECT public.offer_limit_counts('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.refused($$SELECT public.offer_code_flags('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.refused($$SELECT public.partner_balances('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.refused($$SELECT public.partner_statement_orders('00000000-0000-4000-8000-0000000000a1', '60000000-0000-4000-8000-000000000001')$$);
SELECT pg_temp.refused($$SELECT public.record_partner_payment('00000000-0000-4000-8000-0000000000a1', gen_random_uuid(), '60000000-0000-4000-8000-000000000001', 1, current_date)$$);
SELECT pg_temp.refused($$SELECT public.void_partner_payment('00000000-0000-4000-8000-0000000000a1', '80000000-0000-4000-8000-000000000001')$$);
ROLLBACK;

-- A plan without the offers tool: nothing new and no reports, while what the
-- shop owes stays readable and a saved code can still be switched off. ----------------
CREATE FUNCTION pg_temp.locked(p_sql text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'plan_locked_offers' THEN RETURN; END IF;
    RAISE;
  END;
  RAISE EXCEPTION 'FAIL not locked: %', p_sql;
END $$;
BEGIN;
SET LOCAL test.plan_closed = 'on';
SELECT pg_temp.locked($$SELECT public.offer_code_stats('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.locked($$SELECT public.offer_code_flags('00000000-0000-4000-8000-0000000000a1')$$);
SELECT pg_temp.locked($$INSERT INTO public.offer_codes (tenant_id, code, offer_id) VALUES ('00000000-0000-4000-8000-0000000000a1', 'late', '30000000-0000-4000-8000-000000000001')$$);
SELECT pg_temp.locked($$INSERT INTO public.offer_partners (tenant_id, name, commission_kind, commission_value) VALUES ('00000000-0000-4000-8000-0000000000a1', 'Late', 'fixed', 1)$$);
SELECT pg_temp.eq((SELECT count(*) FROM public.partner_balances(:'A')) > 0, true, 'what is owed stays readable');
UPDATE public.offer_codes SET is_active = false WHERE id = :'CSARA';
ROLLBACK;

-- Who may do what. ----------------------------------------------------------------------------------
SELECT set_config('test.can', 'products.edit', false);
SET ROLE authenticated;
SELECT pg_temp.eq((SELECT count(*) FROM public.offer_partners), 0::bigint, 'partners are money: hidden without the permission');
DO $$ BEGIN PERFORM * FROM public.partner_balances('00000000-0000-4000-8000-0000000000a1'); RAISE EXCEPTION 'FAIL balances leaked';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN PERFORM public.record_partner_payment('00000000-0000-4000-8000-0000000000a1', gen_random_uuid(), '60000000-0000-4000-8000-000000000001', 1, current_date); RAISE EXCEPTION 'FAIL payment taken';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN INSERT INTO public.offer_codes (tenant_id, code, partner_id) VALUES ('00000000-0000-4000-8000-0000000000a1', 'mine', '60000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'FAIL paid code made';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
INSERT INTO public.offer_codes (tenant_id, code, offer_id) VALUES (:'A', 'staff1', :'KEY10');
DO $$ BEGIN UPDATE public.offer_codes SET code = 'other'; RAISE EXCEPTION 'FAIL code renamed';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN INSERT INTO public.offer_codes (tenant_id, code) VALUES ('00000000-0000-4000-8000-0000000000a1', 'Sara'); RAISE EXCEPTION 'FAIL same code twice';
EXCEPTION WHEN unique_violation THEN NULL; END $$;
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_array_elements(public.order_code_marks(:'A')) m WHERE m->>'code' IS NOT NULL) > 0, true, 'staff see the code');
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_array_elements(public.order_code_marks(:'A')) m
                    WHERE coalesce(m->>'partner_id', m->>'partner_name', m->>'commission') IS NOT NULL OR (m->>'own_order')::boolean), 0::bigint, 'and no creator or commission');
SELECT set_config('test.member_of', :'B', false);
SELECT pg_temp.eq(public.order_code_marks(:'B'), '[]'::jsonb, 'a shop with no codes has no marks');
DO $$ BEGIN PERFORM public.order_code_marks('00000000-0000-4000-8000-0000000000a1'); RAISE EXCEPTION 'FAIL marks leaked';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
SELECT pg_temp.eq((SELECT count(*) FROM public.offer_codes), 0::bigint, 'another shop sees no codes');
DO $$ BEGIN INSERT INTO public.offer_codes (tenant_id, code, offer_id) VALUES ('00000000-0000-4000-8000-0000000000b2', 'steal', '30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'FAIL linked to another shop';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN PERFORM * FROM public.offer_code_stats('00000000-0000-4000-8000-0000000000a1'); RAISE EXCEPTION 'FAIL stats leaked';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.eq((SELECT count(*) FROM public.offers WHERE id = :'KEY10'), 0::bigint, 'a visitor cannot read a key offer');
SELECT pg_temp.eq((SELECT count(id) FROM public.offers), 2::bigint, 'and still reads the open ones');
DO $$ BEGIN PERFORM * FROM public.offer_codes; RAISE EXCEPTION 'FAIL codes readable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN PERFORM public.store_offer_key('00000000-0000-4000-8000-0000000000a1', 'sara'); RAISE EXCEPTION 'FAIL key askable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;

-- A key offer someone is using can be deleted; its codes stay as marks only.
DELETE FROM public.offers WHERE id = :'KEY10';
SELECT pg_temp.eq(public.store_offer_key(:'A', 'two')->>'state', 'off', 'a code with no offer and no partner is off');
