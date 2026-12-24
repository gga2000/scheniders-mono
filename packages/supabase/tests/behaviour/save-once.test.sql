DO $$
DECLARE
    a constant uuid := 'a0000000-0000-4000-8000-000000000001';
    b constant uuid := 'a0000000-0000-4000-8000-000000000002';
    k constant uuid := 'b0000000-0000-4000-8000-000000000001';
    first_po record; again record; other record;
    r1 jsonb; r2 jsonb;
    refused boolean := false;
BEGIN
    -- The same request twice: one run, the same answer.
    SELECT * INTO first_po FROM public.create_purchase_order_once(k, a, 'x', '[]');
    SELECT * INTO again FROM public.create_purchase_order_once(k, a, 'x', '[]');
    ASSERT first_po IS NOT DISTINCT FROM again, 'a repeat must return the first purchase order';
    ASSERT first_po.total_cost = 100.5, 'the total must survive the stored copy';
    ASSERT (SELECT count(*) FROM public.runs WHERE kind = 'po') = 1, 'a repeat must not add quantities again';

    -- A new request, or the same id in another shop, is a new save.
    SELECT * INTO other FROM public.create_purchase_order_once(gen_random_uuid(), a, 'x', '[]');
    ASSERT other.id <> first_po.id, 'a new request makes a new save';
    SELECT * INTO other FROM public.create_purchase_order_once(k, b, 'x', '[]');
    ASSERT other.id <> first_po.id, 'a request id never reaches another shop''s result';

    -- A refused save stores nothing, so it can be corrected and sent again.
    BEGIN
        PERFORM public.create_purchase_order_once('b0000000-0000-4000-8000-000000000009', a, 'refused', '[]');
    EXCEPTION WHEN invalid_parameter_value THEN refused := true;
    END;
    ASSERT refused, 'the refusal must reach the caller';
    PERFORM public.create_purchase_order_once('b0000000-0000-4000-8000-000000000009', a, 'fixed', '[]');

    -- Someone who lost the right cannot read the stored result back.
    DELETE FROM public.allowed WHERE tenant_id = a AND permission = 'cost';
    refused := false;
    BEGIN
        PERFORM public.create_purchase_order_once(k, a, 'x', '[]');
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    ASSERT refused, 'a repeat still needs the permission';

    -- Refunds and replacements: one order per request, no customer details stored.
    r1 := public.create_after_sale_order_once(k, b, gen_random_uuid(), 'refund', '[]', _set_amount => 5000);
    ASSERT r1->>'order_id' LIKE 'RTN-%', 'returns the order';
    r1 := public.create_after_sale_order_once('b0000000-0000-4000-8000-000000000002', b, gen_random_uuid(), 'refund', '[]');
    r2 := public.create_after_sale_order_once('b0000000-0000-4000-8000-000000000002', b, gen_random_uuid(), 'refund', '[]');
    ASSERT r1 = r2, 'a repeat must return the first refund';
    ASSERT NOT EXISTS (SELECT 1 FROM public.write_requests WHERE result ? 'phone'), 'no customer details are stored';

    -- Old rows of the shop go with its next save.
    UPDATE public.write_requests SET created_at = now() - interval '31 days' WHERE tenant_id = a;
    INSERT INTO public.allowed VALUES ('cost', a);
    PERFORM public.create_purchase_order_once(gen_random_uuid(), a, 'x', '[]');
    ASSERT (SELECT count(*) FROM public.write_requests WHERE tenant_id = a) = 1, 'old rows are cleared';

    -- Rights.
    ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.write_requests'::regclass), 'RLS is on';
    ASSERT NOT has_table_privilege('authenticated', 'public.write_requests', 'SELECT'), 'the browser cannot read it';
    ASSERT NOT has_table_privilege('anon', 'public.write_requests', 'SELECT'), 'nor a visitor';
    ASSERT has_function_privilege('authenticated', 'public.create_purchase_order_once(uuid,uuid,text,jsonb,date,text,text,text)', 'EXECUTE'), 'staff may call the purchase form';
    ASSERT NOT has_function_privilege('anon', 'public.create_purchase_order_once(uuid,uuid,text,jsonb,date,text,text,text)', 'EXECUTE'), 'visitors may not';
    ASSERT NOT has_function_privilege('authenticated', 'public.create_after_sale_order_once(uuid,uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid,integer)', 'EXECUTE'), 'refunds only through the server';
END $$;

-- The same calls with the server's own rights (the app calls the refund form this way).
BEGIN;
GRANT USAGE ON SCHEMA public TO service_role;
SET LOCAL ROLE service_role;
DO $$
DECLARE
    a constant uuid := 'a0000000-0000-4000-8000-000000000001';
    k constant uuid := 'b0000000-0000-4000-8000-00000000000a';
    made jsonb;
BEGIN
    made := public.create_after_sale_order_once(k, a, gen_random_uuid(), 'refund', '[]');
    ASSERT made = (SELECT result FROM public.write_requests WHERE tenant_id = a AND request_id = k AND kind = 'after_sale_order'),
        'the server reads the first answer back';
    ASSERT (SELECT po_number FROM public.create_purchase_order_once(k, a, 'x', '[]')) LIKE 'PO-%', 'the purchase form runs too';
END $$;
COMMIT;
