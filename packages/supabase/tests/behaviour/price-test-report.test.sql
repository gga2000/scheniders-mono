-- Behaviour test for the price test report's fee (money audit round 1, PG-18).
-- The rule under test: a delivered test order's profit takes off the fee the
-- shop's own plan charges, not 55 IQD for every shop.

\set ON_ERROR_STOP 1

INSERT INTO public.plan_limits VALUES ('starter', 75), ('growth', 40), ('enterprise', NULL);
INSERT INTO public.tenants
SELECT ('00000000-0000-4000-8000-00000000000' || n)::uuid, p::public.plan_tier
  FROM (VALUES (1, 'starter'), (2, 'growth'), (3, 'enterprise')) v(n, p);
INSERT INTO public.products SELECT id, id, 10000 FROM public.tenants;
INSERT INTO public.price_tests (id, tenant_id, product_id, name, arms, courier_fee_iqd)
SELECT id, id, id, 'test', '[{"id":"a","price":30000},{"id":"b","price":35000}]', 5000 FROM public.tenants;
INSERT INTO public.orders (id, tenant_id, status, source, items, delivery_fee)
SELECT id, id, 'delivered', 'storefront', jsonb_build_array(jsonb_build_object('product_id', id, 'quantity', 1, 'price', 30000)), 5000 FROM public.tenants;
INSERT INTO public.price_test_orders (test_id, tenant_id, order_id, visitor_key, arm_id)
SELECT id, id, id, 'v', 'a' FROM public.tenants;

DO $$
DECLARE
    r record;
    v_got integer;
BEGIN
    -- 30,000 + 5,000 delivery - 10,000 cost - 5,000 courier - the plan's fee.
    FOR r IN SELECT * FROM (VALUES (1, 19925), (2, 19960), (3, 20000)) v(n, want) LOOP
        v_got := (public.price_test_report(('00000000-0000-4000-8000-00000000000' || r.n)::uuid) #>> '{orders,0,profit_if_delivered}')::integer;
        IF v_got IS DISTINCT FROM r.want THEN
            RAISE EXCEPTION 'FAIL shop %: profit %, want %', r.n, v_got, r.want;
        END IF;
    END LOOP;
    -- A 6,000 code on the order: the customer paid 24,000 for the product.
    UPDATE public.orders SET price = 24000 WHERE id = '00000000-0000-4000-8000-000000000003';
    v_got := (public.price_test_report('00000000-0000-4000-8000-000000000003') #>> '{orders,0,profit_if_delivered}')::integer;
    IF v_got IS DISTINCT FROM 14000 THEN RAISE EXCEPTION 'FAIL discounted order: profit %, want 14000', v_got; END IF;
    -- Shared with another product by value: 45,000 paid for lines of 60,000.
    UPDATE public.orders SET price = 45000, items = items || '[{"quantity": 1, "price": 30000}]' WHERE id = '00000000-0000-4000-8000-000000000003';
    v_got := (public.price_test_report('00000000-0000-4000-8000-000000000003') #>> '{orders,0,profit_if_delivered}')::integer;
    IF v_got IS DISTINCT FROM 12500 THEN RAISE EXCEPTION 'FAIL shared discount: profit %, want 12500', v_got; END IF;
    -- Refused at the door: a courier's fee is the shop's cost, Prime's is the customer's.
    v_got := (public.price_test_report('00000000-0000-4000-8000-000000000003') #>> '{orders,0,loss_if_refused}')::integer;
    IF v_got IS DISTINCT FROM 5000 THEN RAISE EXCEPTION 'FAIL refused, other courier: loss %, want 5000', v_got; END IF;
    INSERT INTO public.prime_shipments (order_id, tenant_id, shipment_charge)
    SELECT o.id, o.tenant_id, 5000 FROM public.orders o WHERE o.id = '00000000-0000-4000-8000-000000000003';
    v_got := (public.price_test_report('00000000-0000-4000-8000-000000000003') #>> '{orders,0,loss_if_refused}')::integer;
    IF v_got IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'FAIL refused with Prime: loss %, want 0', v_got; END IF;
    IF has_function_privilege('anon', 'public.price_test_report(uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'FAIL anon may run the report';
    END IF;
END $$;
