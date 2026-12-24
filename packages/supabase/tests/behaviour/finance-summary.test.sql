-- Behaviour test for the Finances sum (money audit, 24 Dec 2026).
--
-- Rules under test:
--   the delivery a customer paid comes off the courier's charge, only on orders
--   whose charge is known (a Prime parcel or a confirmed payment file);
--   an order paid to the shop ('paid' at the till, 'prepaid' by transfer) is
--   never money waiting with the courier;
--   a statement that collected price + delivery is not a price difference;
--   only refund rows are refunds; a refund's trip costs what the courier charged
--   beyond the fee kept from the refund;
--   an advance is cash out on its Baghdad day, a carried shortfall is not;
--   the days add up to the period, and reached + fee + unpaid is always sales;
--   another shop's rows are never read.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.eq(p_got anyelement, p_want anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;

\set S '''50000000-0000-4000-8000-00000000000a'''
\set T '''50000000-0000-4000-8000-00000000000b'''

INSERT INTO public.orders (id, tenant_id, order_id, status, price, delivery_fee, payment_status, is_return, delivered_at, refund_paid_at) VALUES
  -- Prime charged 5,000, the customer paid 5,000 delivery on top of 40,000.
  ('e0000000-0000-4000-8000-000000000001', :S, 'S-prime', 'delivered', 40000, 5000, 'cod', false, '2026-12-05 12:00+03', null),
  -- Prime charged 5,000, free delivery.
  ('e0000000-0000-4000-8000-000000000002', :S, 'S-free', 'delivered', 30000, 0, 'cod', false, '2026-12-05 12:00+03', null),
  -- In a payment file: collected 23,000 (20,000 + 3,000), the courier kept 4,000.
  ('e0000000-0000-4000-8000-000000000003', :S, 'S-file', 'completed', 20000, 3000, 'cod', false, '2026-12-06 12:00+03', null),
  -- No charge known yet: the 5,000 may be the courier's.
  ('e0000000-0000-4000-8000-000000000004', :S, 'S-nocharge', 'delivered', 10000, 5000, 'cod', false, '2026-12-06 12:00+03', null),
  -- Till sale, paid at the counter.
  ('e0000000-0000-4000-8000-000000000005', :S, 'S-till', 'completed', 15000, 0, 'paid', false, '2026-12-07 12:00+03', null),
  -- Refund rows: the customer got 7,000 (12,000 less 5,000 kept); Prime charged 6,000.
  ('e0000000-0000-4000-8000-000000000006', :S, 'S-refund', 'refund_delivered', -12000, 5000, 'cod', true, null, '2026-12-08 12:00+03'),
  -- An original moved by hand to refund_delivered was never in sales.
  ('e0000000-0000-4000-8000-000000000007', :S, 'S-byhand', 'refund_delivered', 22000, 0, 'cod', false, null, '2026-12-08 12:00+03'),
  ('f0000000-0000-4000-8000-000000000001', :T, 'T-other', 'delivered', 99000, 9000, 'cod', false, '2026-12-05 12:00+03', null);

INSERT INTO public.prime_shipments (order_id, tenant_id, shipment_status, shipment_charge, payment_id, status_changed_at) VALUES
  ('e0000000-0000-4000-8000-000000000001', :S, 'DELIVERED', 5000, 1, '2026-12-05 12:00+03'),
  ('e0000000-0000-4000-8000-000000000002', :S, 'DELIVERED', 5000, null, '2026-12-05 12:00+03'),
  ('e0000000-0000-4000-8000-000000000006', :S, 'PART_DELIVERED', 6000, null, '2026-12-08 12:00+03'),
  -- Came back: the customer pays this fee, not the shop.
  ('e0000000-0000-4000-8000-000000000009', :S, 'FAILED_DELIVER_RETURNED_TO_SENDER', 5000, null, '2026-12-07 12:00+03'),
  ('f0000000-0000-4000-8000-000000000001', :T, 'DELIVERED', 7000, null, '2026-12-05 12:00+03');

INSERT INTO public.delivery_imports (id, tenant_id, status, actual_amount_received, payment_date) VALUES
  ('d5000000-0000-4000-8000-000000000001', :S, 'confirmed', 19000, '2026-12-09 12:00+03');
INSERT INTO public.delivery_import_items (import_id, order_id, pdf_amount, pdf_net_amount, pdf_delivery_fee) VALUES
  ('d5000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 23000, 19000, 4000);

INSERT INTO public.payroll_records (id, tenant_id, status, paid_at, amount_paid, net_salary) VALUES
  ('a5000000-0000-4000-8000-000000000001', :S, 'paid', '2026-12-10 12:00+03', 1000, 1000);
INSERT INTO public.salary_advances (tenant_id, amount, carried_from_payroll_id, created_at) VALUES
  -- 1 Dec 00:30 in Baghdad is still November in UTC.
  (:S, 2000, null, '2026-11-30 21:30+00'),
  (:S, 700, 'a5000000-0000-4000-8000-000000000001', '2026-12-10 12:00+03'),
  (:S, 4000, null, '2026-11-30 20:30+00'),
  (:T, 8000, null, '2026-12-05 12:00+03');

CREATE TEMP TABLE f AS SELECT public.finance_summary_core(:S, '2026-12-01', '2026-12-31') AS s;

SELECT pg_temp.eq((s->'sales'->>'revenue')::numeric, 115000::numeric, 'sales') FROM f;
SELECT pg_temp.eq((s->'courier'->>'prime_fee')::numeric, 10000::numeric, 'Prime fee') FROM f;
SELECT pg_temp.eq((s->'courier'->>'file_fee')::numeric, 4000::numeric, 'payment file fee') FROM f;
SELECT pg_temp.eq((s->'courier'->>'customer_fee')::numeric, 8000::numeric, 'delivery the customers paid, where the charge is known') FROM f;
SELECT pg_temp.eq((s->'courier'->>'customer_orders')::int, 2, 'orders whose customer paid delivery') FROM f;
SELECT pg_temp.eq((s->'refunds'->>'amount')::numeric, 12000::numeric, 'only the refund row is a refund') FROM f;
SELECT pg_temp.eq((s->'courier'->>'refund_trip_fee')::numeric, 1000::numeric, 'the refund trip beyond the fee kept') FROM f;
SELECT pg_temp.eq((s->'courier'->>'refund_trips')::int, 1, 'one refund trip') FROM f;
SELECT pg_temp.eq((s->>'salaries_paid')::numeric, 3000::numeric, 'payroll plus the advance given in the period') FROM f;

-- The money split: every sale is reached, kept by the courier or still unpaid.
SELECT pg_temp.eq((s->'cash'->'split'->>'reached')::numeric + (s->'cash'->'split'->>'fee')::numeric + (s->'cash'->'split'->>'unpaid')::numeric,
                  115000::numeric, 'reached + fee + unpaid = sales') FROM f;
SELECT pg_temp.eq((s->'cash'->'split'->>'unpaid_orders')::int, 2, 'the till sale is not waiting with the courier') FROM f;
SELECT pg_temp.eq((s->'cash'->'split'->>'reached')::numeric, 74000::numeric, 'reached: 40,000 + 19,000 + 15,000') FROM f;
SELECT pg_temp.eq((s->'cash'->'statement'->>'price_gap')::numeric, 0::numeric, 'price + delivery collected is no difference') FROM f;

-- The days add up to the period.
SELECT pg_temp.eq((SELECT sum((d->>'courier')::numeric + (d->>'courier_file')::numeric) FROM jsonb_array_elements(s->'daily') d), 7000::numeric,
                  'daily delivery = 10,000 + 4,000 - 8,000 + 1,000, without the returned parcel''s fee') FROM f;
SELECT pg_temp.eq((s->'failed'->>'prime_returned_fee')::numeric, 5000::numeric, 'the returned parcel''s fee is still reported') FROM f;
SELECT pg_temp.eq(has_function_privilege('authenticated', 'public.finance_summary_core(uuid,date,date)', 'EXECUTE'), false, 'closed to members');
