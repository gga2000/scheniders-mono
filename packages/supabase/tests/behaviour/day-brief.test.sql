-- The day brief: what counts as night, yesterday, sales and waiting work, who
-- may read it, and that a card seen on one device is seen on all of them.
BEGIN;

DO $test$
DECLARE
    shop   constant uuid := '00000000-0000-0000-0000-0000000000a1';
    other  constant uuid := '00000000-0000-0000-0000-0000000000a2';
    ali    constant uuid := '00000000-0000-0000-0000-0000000000b1';
    noor   constant uuid := '00000000-0000-0000-0000-0000000000b2';
    -- 8:30 in Baghdad on 24 December.
    at_830 constant timestamptz := '2026-12-24 08:30+03';
    j jsonb;
    refused boolean;
BEGIN
    INSERT INTO auth.users VALUES (ali), (noor);
    INSERT INTO public.tenants VALUES (shop, '2026-12-01 10:00+03'), (other, '2026-12-24 00:10+03');
    INSERT INTO public.test_members VALUES (shop, ali, true), (shop, noor, false);

    -- A shop with nothing still answers with zeros, never nulls.
    j := public.day_brief_facts(other, at_830);
    IF j->'night' <> '[0,0,0,0,0,0,0,0,0]'::jsonb OR (j->>'waiting')::int <> 0 OR (j#>>'{yesterday,sales}')::numeric <> 0 THEN RAISE EXCEPTION 'empty shop wrong: %', j; END IF;
    IF NOT (j->>'first_day')::boolean THEN RAISE EXCEPTION 'a shop opened today is on its first day'; END IF;

    INSERT INTO public.orders (tenant_id, created_at) VALUES
        (shop, '2026-12-24 00:00+03'), (shop, '2026-12-24 02:59+03'), (shop, '2026-12-24 02:10+03'),
        (shop, '2026-12-23 23:59+03'), (shop, '2026-12-23 00:00+03'),
        (shop, '2026-12-22 23:59+03'),   -- two days ago
        (shop, '2026-12-24 08:45+03'),   -- not made yet at 8:30
        (other, '2026-12-24 02:00+03');  -- another shop's
    -- None of these is an order a customer made.
    INSERT INTO public.orders (tenant_id, created_at, status, is_return, is_test, guide_practice, take_kind, deleted_at, is_archived) VALUES
        (shop, '2026-12-24 03:00+03', 'cancelled', true, false, false, null, null, false),
        (shop, '2026-12-24 03:00+03', 'cancelled', false, true, false, null, null, false),
        (shop, '2026-12-24 03:00+03', 'cancelled', false, false, true, null, null, false),
        (shop, '2026-12-24 03:00+03', 'cancelled', false, false, false, 'staff', null, false),
        (shop, '2026-12-24 03:00+03', 'new', false, false, false, null, now(), false),
        (shop, '2026-12-24 03:00+03', 'new', false, false, false, null, null, true),
        (shop, '2026-12-24 03:00+03', 'pending_checkout', false, false, false, null, null, false);

    j := public.day_brief_facts(shop, at_830);
    IF j->>'day' <> '2026-12-24' OR (j->>'hour')::int <> 8 OR (j->>'first_day')::boolean THEN RAISE EXCEPTION 'clock wrong: %', j; END IF;
    IF j->'night' <> '[1,0,2,0,0,0,0,0,0]'::jsonb THEN RAISE EXCEPTION 'night wrong: %', j->'night'; END IF;
    IF jsonb_array_length(j#>'{yesterday,hours}') <> 24 OR (j#>>'{yesterday,hours,0}')::int <> 1 OR (j#>>'{yesterday,hours,23}')::int <> 1
        OR (SELECT sum(v::int) FROM jsonb_array_elements_text(j#>'{yesterday,hours}') v) <> 2 THEN RAISE EXCEPTION 'yesterday wrong: %', j->'yesterday'; END IF;

    -- Hours still to come are not drawn, and an order at 9 is not of the night.
    IF jsonb_array_length(public.day_brief_facts(shop, '2026-12-24 05:20+03')->'night') <> 6 THEN RAISE EXCEPTION 'future hours counted'; END IF;
    INSERT INTO public.orders (tenant_id, created_at, status) VALUES (shop, '2026-12-24 09:00+03', 'cancelled');
    IF public.day_brief_facts(shop, '2026-12-24 14:00+03')->'night' <> '[1,0,2,0,0,0,0,0,1]'::jsonb THEN RAISE EXCEPTION 'nine o''clock is not night'; END IF;

    -- Sales: on the day it arrived, whenever it was ordered; never a return.
    DELETE FROM public.orders;
    INSERT INTO public.orders (tenant_id, created_at, status, price, delivered_at, completed_at, is_return) VALUES
        (shop, '2026-12-10 12:00+03', 'delivered', 25000, '2026-12-23 11:00+03', null, false),
        (shop, '2026-12-10 12:00+03', 'completed', 30000, null, '2026-12-23 23:59+03', false),
        (shop, '2026-12-10 12:00+03', 'completed', 90000, '2026-12-22 12:00+03', '2026-12-23 12:00+03', false),
        (shop, '2026-12-10 12:00+03', 'delivered', 70000, '2026-12-24 00:00+03', null, false),
        (shop, '2026-12-10 12:00+03', 'rejected', 50000, '2026-12-23 12:00+03', null, false),
        (shop, '2026-12-10 12:00+03', 'completed', 20000, '2026-12-23 12:00+03', null, true);
    j := public.day_brief_facts(shop, at_830);
    IF (j#>>'{yesterday,delivered}')::int <> 2 OR (j#>>'{yesterday,sales}')::numeric <> 55000 THEN RAISE EXCEPTION 'sales wrong: %', j->'yesterday'; END IF;

    -- Waiting work, as each page lists it.
    DELETE FROM public.orders;
    INSERT INTO public.orders (id, tenant_id, created_at, status, is_return) VALUES
        ('00000000-0000-0000-0000-0000000000c1', shop, '2026-12-01 12:00+03', 'new', false),
        ('00000000-0000-0000-0000-0000000000c2', shop, '2026-12-01 12:00+03', 'confirmed', false),
        ('00000000-0000-0000-0000-0000000000c3', shop, '2026-12-01 12:00+03', 'return_pending', true),
        ('00000000-0000-0000-0000-0000000000c4', shop, '2026-12-01 12:00+03', 'return_pending', false),
        ('00000000-0000-0000-0000-0000000000c5', shop, '2026-12-01 12:00+03', 'in_transit', false),
        ('00000000-0000-0000-0000-0000000000c6', shop, '2026-12-01 12:00+03', 'in_transit', false),
        ('00000000-0000-0000-0000-0000000000c7', shop, '2026-12-01 12:00+03', 'returned', false),
        ('00000000-0000-0000-0000-0000000000c8', shop, '2026-12-01 12:00+03', 'in_transit', false);
    INSERT INTO public.prime_shipments (order_id, tenant_id, step_code, shipment_status, resent_at, status_changed_at) VALUES
        ('00000000-0000-0000-0000-0000000000c5', shop, 'RTN_WITH_PICKUPAGENT', 'FAILED_DELIVER_RETURNED_TO_SENDER', null, '2026-12-20'),
        ('00000000-0000-0000-0000-0000000000c6', shop, 'RTN_WITH_PICKUPAGENT', 'FAILED_DELIVER_RETURNED_TO_SENDER', '2026-12-21', '2026-12-20'),
        ('00000000-0000-0000-0000-0000000000c7', shop, 'RTN_WITH_PICKUPAGENT', 'FAILED_DELIVER_RETURNED_TO_SENDER', null, '2026-12-20'),
        ('00000000-0000-0000-0000-0000000000c8', shop, 'RTN_INSTORE', 'FAILED_DELIVER_RETURNED_TO_SENDER', null, '2026-12-20');
    j := public.day_brief_facts(shop, at_830);
    IF (j->>'waiting')::int <> 1 OR (j->>'to_pack')::int <> 2 OR (j->>'returns_ready')::int <> 1 THEN RAISE EXCEPTION 'waiting work wrong: %', j; END IF;

    -- Sales only for whoever may see money; a stranger gets nothing.
    PERFORM set_config('test.uid', ali::text, true);
    IF public.get_day_brief(shop)#>'{yesterday,sales}' = 'null'::jsonb THEN RAISE EXCEPTION 'the owner lost the sales'; END IF;
    PERFORM set_config('test.uid', noor::text, true);
    IF public.get_day_brief(shop)#>'{yesterday,sales}' <> 'null'::jsonb THEN RAISE EXCEPTION 'sales shown without the right'; END IF;
    refused := false;
    BEGIN PERFORM public.get_day_brief(other); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'a stranger read a shop'; END IF;
    refused := false;
    BEGIN PERFORM public.mark_day_brief_seen(other); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'a stranger marked a shop'; END IF;

    -- Seen is this person's own, for today only.
    PERFORM public.mark_day_brief_seen(shop);
    PERFORM public.mark_day_brief_seen(shop);
    IF NOT (public.get_day_brief(shop)->>'seen')::boolean THEN RAISE EXCEPTION 'seen not kept'; END IF;
    PERFORM set_config('test.uid', ali::text, true);
    IF (public.get_day_brief(shop)->>'seen')::boolean THEN RAISE EXCEPTION 'one person closed it for another'; END IF;
    UPDATE public.day_brief_seen SET day = day - 1;
    PERFORM set_config('test.uid', noor::text, true);
    IF (public.get_day_brief(shop)->>'seen')::boolean THEN RAISE EXCEPTION 'yesterday''s card hid today''s'; END IF;
    PERFORM public.mark_day_brief_seen(shop);
    IF NOT (public.get_day_brief(shop)->>'seen')::boolean THEN RAISE EXCEPTION 'a new day was not written'; END IF;
END;
$test$;

-- A member reads their own row and writes none.
SET LOCAL ROLE authenticated;
DO $rls$
BEGIN
    PERFORM set_config('test.uid', '00000000-0000-0000-0000-0000000000b1', true);
    IF (SELECT count(*) FROM public.day_brief_seen) <> 0 THEN RAISE EXCEPTION 'a member read another person''s row'; END IF;
    PERFORM set_config('test.uid', '00000000-0000-0000-0000-0000000000b2', true);
    IF (SELECT count(*) FROM public.day_brief_seen) <> 1 THEN RAISE EXCEPTION 'a member cannot read their own row'; END IF;
END;
$rls$;
RESET ROLE;

-- The server reads a shop's facts itself (a phone alert); the member's two
-- functions still ask who the person is, even from the server.
SET LOCAL ROLE service_role;
DO $server$
DECLARE
    shop constant uuid := '00000000-0000-0000-0000-0000000000a1';
    refused boolean := false;
BEGIN
    IF (public.day_brief_facts(shop, '2026-12-24 08:30+03')->>'to_pack')::int <> 2 THEN RAISE EXCEPTION 'the server cannot read the facts'; END IF;
    PERFORM set_config('test.uid', '', true);
    BEGIN PERFORM public.get_day_brief(shop); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'a brief without a person'; END IF;
    refused := false;
    BEGIN PERFORM public.mark_day_brief_seen(shop); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'seen without a person'; END IF;
    PERFORM set_config('test.uid', '00000000-0000-0000-0000-0000000000b2', true);
    PERFORM public.mark_day_brief_seen(shop);
    IF NOT (public.get_day_brief(shop)->>'seen')::boolean THEN RAISE EXCEPTION 'seen not kept'; END IF;
END;
$server$;
RESET ROLE;

DO $grants$
BEGIN
    IF has_table_privilege('authenticated', 'public.day_brief_seen', 'INSERT, UPDATE, DELETE') THEN RAISE EXCEPTION 'a member may write the seen table'; END IF;
    IF has_function_privilege('authenticated', 'public.day_brief_facts(uuid,timestamptz)', 'EXECUTE') THEN RAISE EXCEPTION 'a member may read any shop''s facts'; END IF;
    IF has_function_privilege('anon', 'public.get_day_brief(uuid)', 'EXECUTE') OR has_function_privilege('anon', 'public.mark_day_brief_seen(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'open to anon'; END IF;
END;
$grants$;

ROLLBACK;
