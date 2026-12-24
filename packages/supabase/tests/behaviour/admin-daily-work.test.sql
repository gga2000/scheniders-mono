-- Behaviour test for admin app round 1 (24 Dec 2026), run as the service role.
--
-- Rules under test:
--   a merchant's message rings the shop's support person alone; after 2
--   minutes of support hours everyone else, once per wait; after that new
--   messages ring all; with nobody to name, all at once; night waits for 9 AM;
--   a promised call rings its person 10 minutes before, once, again when moved;
--   the 9 AM list goes to people with something waiting, with their own counts,
--   free receipts dealt out in turn;
--   a repeating task lands once on its day, not on top of an unfinished one;
--   the set-up call: one open call, finishing ticks the welcome call, delivery
--   prices only when the shop has none, in the live store and the draft;
--   the browser roles can touch none of it.

BEGIN;

INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email, created_at) VALUES
    ('a0000000-0000-4000-8000-000000000001', 'super_admin', true, 'Ali', 'ali@example.test', '2026-01-01'),
    ('a0000000-0000-4000-8000-000000000002', 'support_staff', true, 'Noor', 'noor@example.test', '2026-01-02'),
    ('a0000000-0000-4000-8000-000000000003', 'support_staff', true, 'Karrar', 'karrar@example.test', '2026-01-03'),
    ('a0000000-0000-4000-8000-000000000004', 'support_staff', true, 'Mohammed', 'mo@example.test', '2026-01-04');
-- Mohammed has no phone.
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES
    ('a0000000-0000-4000-8000-000000000001', 'https://p.test/ali'),
    ('a0000000-0000-4000-8000-000000000002', 'https://p.test/noor'),
    ('a0000000-0000-4000-8000-000000000003', 'https://p.test/karrar');
INSERT INTO public.tenants (id, business_name, display_id, contact_phone, store_config_v2, store_config_v2_draft) VALUES
    ('b0000000-0000-4000-8000-000000000001', 'Noor shop', 1, '07701234567', '{"schema_version":2,"commerce":{"whatsapp_number":"1"}}', '{"schema_version":2,"pages":{"x":1}}'),
    ('b0000000-0000-4000-8000-000000000002', 'Mohammed shop', 2, NULL, '{"commerce":{"shipping":{"default_rate":{"fee_iqd":3000}}}}', NULL);
INSERT INTO public.support_shop_owners (tenant_id, admin_id) VALUES
    ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002'),
    ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004');

SET LOCAL ROLE service_role;

DO $test$
DECLARE
    ali constant uuid := 'a0000000-0000-4000-8000-000000000001';
    noor constant uuid := 'a0000000-0000-4000-8000-000000000002';
    karrar constant uuid := 'a0000000-0000-4000-8000-000000000003';
    mohammed constant uuid := 'a0000000-0000-4000-8000-000000000004';
    shop constant uuid := 'b0000000-0000-4000-8000-000000000001';
    shop2 constant uuid := 'b0000000-0000-4000-8000-000000000002';
    c1 constant uuid := 'c0000000-0000-4000-8000-000000000001';
    c2 constant uuid := 'c0000000-0000-4000-8000-000000000002';
    noon timestamptz := '2026-12-24 12:00+03';
    j jsonb;
    n integer;
    rid uuid;
    refused boolean;
BEGIN
    -- ── A message rings the shop's person alone ──
    INSERT INTO public.support_cases (id, tenant_id, status, waiting_since) VALUES (c1, shop, 'waiting_us', noon);
    IF public.support_ring_first(c1) <> noor THEN RAISE EXCEPTION 'the shop''s person should be first'; END IF;
    INSERT INTO public.support_messages (case_id, tenant_id, sender_kind, sender_name, body) VALUES (c1, shop, 'merchant', 'Sara', 'help');
    IF (SELECT body->'recipients' FROM public.test_pushes ORDER BY public.test_pushes.n DESC LIMIT 1) <> jsonb_build_array(noor) THEN RAISE EXCEPTION 'message rang more than Noor'; END IF;
    UPDATE public.support_cases SET rang_one_at = noon WHERE id = c1;
    IF public.support_ring_team(noon + interval '1 minute') <> 0 THEN RAISE EXCEPTION 'team rung too early'; END IF;
    IF public.support_ring_team(noon + interval '2 minutes') <> 1 THEN RAISE EXCEPTION 'team not rung at 2 minutes'; END IF;
    SELECT body->'recipients' INTO j FROM public.test_pushes ORDER BY public.test_pushes.n DESC LIMIT 1;
    IF jsonb_array_length(j) <> 2 OR j ? noor::text THEN RAISE EXCEPTION 'the rest should be Ali and Karrar: %', j; END IF;
    IF public.support_ring_team(noon + interval '3 minutes') <> 0 THEN RAISE EXCEPTION 'team rung twice for one wait'; END IF;
    -- The team was rung: the next message rings everyone.
    INSERT INTO public.support_messages (case_id, tenant_id, sender_kind, body) VALUES (c1, shop, 'merchant', 'hello?');
    SELECT body->'recipients' INTO j FROM public.test_pushes ORDER BY public.test_pushes.n DESC LIMIT 1;
    IF jsonb_array_length(j) <> 3 THEN RAISE EXCEPTION 'after the team rang, all are rung: %', j; END IF;
    -- A new wait starts over; Karrar took the chat, so Karrar is first.
    UPDATE public.support_cases SET waiting_since = noon + interval '1 hour', owner_admin_id = karrar WHERE id = c1;
    INSERT INTO public.support_messages (case_id, tenant_id, sender_kind, body) VALUES (c1, shop, 'merchant', 'again');
    IF (SELECT body->'recipients' FROM public.test_pushes ORDER BY public.test_pushes.n DESC LIMIT 1) <> jsonb_build_array(karrar) THEN RAISE EXCEPTION 'who took the chat is first'; END IF;
    -- Answered: nobody else is rung.
    UPDATE public.support_cases SET status = 'waiting_merchant', waiting_since = NULL WHERE id = c1;
    IF public.support_ring_team(noon + interval '2 hours') <> 0 THEN RAISE EXCEPTION 'an answered chat rang'; END IF;
    -- Mohammed has no phone: everyone at once.
    INSERT INTO public.support_cases (id, tenant_id, status, waiting_since) VALUES (c2, shop2, 'waiting_us', '2026-12-24 02:00+03');
    INSERT INTO public.support_messages (case_id, tenant_id, sender_kind, body) VALUES (c2, shop2, 'merchant', 'night');
    SELECT body->'recipients' INTO j FROM public.test_pushes ORDER BY public.test_pushes.n DESC LIMIT 1;
    IF jsonb_array_length(j) <> 3 THEN RAISE EXCEPTION 'nobody to name: all are rung: %', j; END IF;
    -- Night: the team waits for 9:02.
    UPDATE public.support_cases SET rang_one_at = '2026-12-24 02:00+03', rang_one_admin = noor WHERE id = c2;
    IF public.support_ring_team('2026-12-24 08:59+03') <> 0 OR public.support_ring_team('2026-12-24 09:01+03') <> 0 THEN RAISE EXCEPTION 'team rung before 9:02'; END IF;
    IF public.support_ring_team('2026-12-24 09:02+03') <> 1 THEN RAISE EXCEPTION 'team not rung at 9:02'; END IF;

    -- ── Calls due ──
    DELETE FROM public.test_pushes;
    INSERT INTO public.support_tasks (tenant_id, kind, due_at, topic) VALUES
        (shop, 'call_back', noon + interval '10 minutes', 'Prime'),
        (shop, 'store_check', noon, NULL),
        (shop2, 'welcome_call', noon - interval '5 minutes', NULL),
        (shop2, 'staff_call_back', noon - interval '3 hours', NULL);
    IF public.staff_calls_ring('2026-12-24 08:00+03') <> 0 THEN RAISE EXCEPTION 'a call rang at night'; END IF;
    IF public.staff_calls_ring(noon) <> 2 THEN RAISE EXCEPTION 'expected the promised call and the welcome call'; END IF;
    SELECT body INTO j FROM public.test_pushes WHERE body->>'call_kind' = 'call_back';
    IF j->'recipients' <> jsonb_build_array(noor) OR j->>'due_time' <> '12:10' OR j->>'kind' <> 'call' THEN RAISE EXCEPTION 'call push wrong: %', j; END IF;
    IF (SELECT jsonb_array_length(body->'recipients') FROM public.test_pushes WHERE body->>'call_kind' = 'welcome_call') <> 3 THEN RAISE EXCEPTION 'no phone: all are rung'; END IF;
    IF public.staff_calls_ring(noon + interval '1 minute') <> 0 THEN RAISE EXCEPTION 'a call rang twice'; END IF;
    UPDATE public.support_tasks SET due_at = noon + interval '1 hour' WHERE kind = 'call_back';
    IF public.staff_calls_ring(noon + interval '50 minutes') <> 1 THEN RAISE EXCEPTION 'a moved call should ring again'; END IF;

    -- ── The 9 AM list ──
    DELETE FROM public.test_pushes;
    DELETE FROM public.support_cases;
    DELETE FROM public.support_tasks WHERE kind <> 'call_back';
    INSERT INTO public.wallet_topup_requests (tenant_id, amount_iqd) VALUES (shop, 9000), (shop2, 25000), (shop2, 9000);
    n := public.staff_day_list('2026-12-24 09:00+03');
    IF n <> 2 THEN RAISE EXCEPTION 'expected Noor and Karrar, got %: %', n, (SELECT jsonb_agg(body) FROM public.test_pushes); END IF;
    IF (SELECT sum((body->>'receipts')::integer) FROM public.test_pushes) <> 3 THEN RAISE EXCEPTION 'every free receipt goes to one person'; END IF;
    IF (SELECT min((body->>'receipts')::integer) FROM public.test_pushes) <> 1 THEN RAISE EXCEPTION 'receipts not dealt in turn'; END IF;
    IF (SELECT (body->>'calls')::integer FROM public.test_pushes WHERE body->>'name' = 'Noor') <> 1 THEN RAISE EXCEPTION 'Noor has one call'; END IF;
    IF (SELECT count(*) FROM public.wallet_topup_checks) <> 0 THEN RAISE EXCEPTION 'a turn must not take the receipt'; END IF;
    DELETE FROM public.wallet_topup_requests;
    DELETE FROM public.support_tasks;
    IF public.staff_day_list('2026-12-24 09:00+03') <> 0 THEN RAISE EXCEPTION 'an empty day rang'; END IF;

    -- ── Repeating tasks ──
    IF NOT public.staff_task_repeat_day('month', NULL, 31, '2027-02-28') OR public.staff_task_repeat_day('month', NULL, 31, '2027-02-27') THEN RAISE EXCEPTION 'the 31st in February'; END IF;
    -- 27 Dec 2026 is a Sunday.
    IF NOT public.staff_task_repeat_day('week', 0, NULL, '2026-12-27') OR public.staff_task_repeat_day('week', 0, NULL, '2026-12-28') THEN RAISE EXCEPTION 'weekday wrong'; END IF;
    j := public.admin_staff_repeat_add(ali, noor, ' Check the new stores ', NULL, 'week', 0, NULL, '10:00');
    rid := (j->>'id')::uuid;
    UPDATE public.staff_task_repeats SET created_at = '2026-12-20 00:00+03' WHERE id = rid;
    DELETE FROM public.staff_tasks;
    IF public.staff_task_repeats_land('2026-12-26 00:05+03') <> 0 THEN RAISE EXCEPTION 'landed on a Saturday'; END IF;
    IF public.staff_task_repeats_land('2026-12-27 00:05+03') <> 1 THEN RAISE EXCEPTION 'did not land on its Sunday'; END IF;
    IF public.staff_task_repeats_land('2026-12-27 00:06+03') <> 0 THEN RAISE EXCEPTION 'landed twice'; END IF;
    IF (SELECT due_at FROM public.staff_tasks WHERE repeat_id = rid) <> '2026-12-27 10:00+03'::timestamptz THEN RAISE EXCEPTION 'time wrong'; END IF;
    IF public.staff_task_repeats_land('2027-01-03 00:05+03') <> 0 THEN RAISE EXCEPTION 'landed on top of an unfinished one'; END IF;
    UPDATE public.staff_tasks SET done_at = '2026-12-27 11:00+03' WHERE repeat_id = rid;
    IF public.staff_task_repeats_land('2026-12-27 12:00+03') <> 0 THEN RAISE EXCEPTION 'ticked off, then landed again the same day'; END IF;
    IF public.staff_task_repeats_land('2027-01-03 00:05+03') <> 1 THEN RAISE EXCEPTION 'did not land the week after'; END IF;
    IF jsonb_array_length(public.admin_staff_repeats()) <> 1 OR public.admin_staff_repeats()->0->>'at' <> '10:00' THEN RAISE EXCEPTION 'list wrong: %', public.admin_staff_repeats(); END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_repeat_add(noor, karrar, 'x', NULL, 'day', NULL, NULL, '10:00'); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'support staff added a repeating task'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_repeat_add(ali, karrar, 'x', NULL, 'week', NULL, NULL, '10:00'); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'repeat_day_missing'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a week with no day was taken'; END IF;
    PERFORM public.admin_staff_repeat_end(ali, rid);
    IF jsonb_array_length(public.admin_staff_repeats()) <> 0 THEN RAISE EXCEPTION 'a stopped job still shows'; END IF;

    -- ── Set-up call ──
    INSERT INTO public.support_tasks (tenant_id, kind, due_at) VALUES (shop, 'welcome_call', noon);
    INSERT INTO public.products (tenant_id, is_archived) VALUES (shop, false), (shop, true);
    j := public.admin_setup_facts(shop);
    IF (j->>'products')::integer <> 1 OR (j->>'delivery_prices')::boolean OR (j->>'logo')::boolean OR j->>'store_order_at' IS NOT NULL OR j->>'call' IS NOT NULL THEN
        RAISE EXCEPTION 'fresh shop facts wrong: %', j;
    END IF;
    -- A logo set in the store editor counts: the store shows that one.
    UPDATE public.tenants SET store_config_v2 = store_config_v2 || '{"brand_kit":{"identity":{"logo_url":"https://x/logo.png"}}}' WHERE id = shop;
    IF NOT (public.admin_setup_facts(shop)->>'logo')::boolean THEN RAISE EXCEPTION 'the store editor''s logo is not seen'; END IF;
    UPDATE public.tenants SET store_config_v2 = store_config_v2 - 'brand_kit' WHERE id = shop;
    refused := false;
    BEGIN PERFORM public.admin_setup_call_step(noor, shop, 'finish'); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'setup_call_not_open'; END;
    IF NOT refused THEN RAISE EXCEPTION 'finished a call that never started'; END IF;
    PERFORM public.admin_setup_call_step(noor, shop, 'start');
    PERFORM public.admin_setup_call_step(karrar, shop, 'start');
    IF (SELECT count(*) FROM public.shop_setup_calls) <> 1 THEN RAISE EXCEPTION 'two open calls on one shop'; END IF;
    PERFORM public.admin_setup_call_step(noor, shop, 'link_sent');

    PERFORM public.admin_setup_delivery_prices(noor, shop, 4000, 6000);
    IF (SELECT store_config_v2 FROM public.tenants WHERE id = shop) <>
       '{"schema_version":2,"commerce":{"whatsapp_number":"1","shipping":{"default_rate":{"fee_iqd":6000},"rates":{"BG":{"fee_iqd":4000}}}}}'::jsonb THEN
        RAISE EXCEPTION 'live store wrong: %', (SELECT store_config_v2 FROM public.tenants WHERE id = shop);
    END IF;
    IF (SELECT store_config_v2_draft #> '{commerce,shipping,default_rate,fee_iqd}' FROM public.tenants WHERE id = shop) <> '6000'
       OR (SELECT store_config_v2_draft -> 'pages' FROM public.tenants WHERE id = shop) IS NULL THEN RAISE EXCEPTION 'draft wrong'; END IF;
    IF (SELECT store_config_rev FROM public.tenants WHERE id = shop) <> 0 THEN RAISE EXCEPTION 'prices are not a publish'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_setup_delivery_prices(noor, shop2, 5000, 5000); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'setup_prices_already_set'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a shop''s own prices were changed'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_setup_delivery_prices(noor, shop, -1, 5000); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'setup_price_out_of_range'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a negative price was taken'; END IF;

    INSERT INTO public.orders (tenant_id, order_id, source, guide_practice) VALUES (shop, 'P1', 'storefront', true);
    IF public.admin_setup_facts(shop)->>'store_order_at' IS NOT NULL THEN RAISE EXCEPTION 'a practice order ticked the step'; END IF;
    INSERT INTO public.orders (tenant_id, order_id, source, is_test) VALUES (shop, 'T1', 'storefront', true);
    j := public.admin_setup_facts(shop);
    IF j->>'store_order_at' IS NULL OR NOT (j->>'delivery_prices')::boolean OR j->'call'->>'link_sent_at' IS NULL THEN RAISE EXCEPTION 'facts after the steps wrong: %', j; END IF;

    PERFORM public.admin_setup_call_step(noor, shop, 'finish');
    IF (SELECT done_by FROM public.support_tasks WHERE tenant_id = shop AND kind = 'welcome_call') IS DISTINCT FROM noor THEN RAISE EXCEPTION 'the welcome call was not ticked off'; END IF;
    IF public.admin_setup_facts(shop)->>'last_finished_at' IS NULL THEN RAISE EXCEPTION 'finished call not kept'; END IF;

    -- Service role only.
    PERFORM set_config('test.role', 'authenticated', true);
    refused := false;
    BEGIN PERFORM public.admin_setup_delivery_prices(noor, shop, 1, 1); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'a non-service caller set prices'; END IF;
    PERFORM set_config('test.role', '', true);
END;
$test$;

RESET ROLE;

DO $grants$
DECLARE f text;
BEGIN
    FOREACH f IN ARRAY ARRAY['support_ring_first(uuid)', 'support_ring_team(timestamptz)', 'staff_calls_ring(timestamptz)', 'staff_day_list(timestamptz)',
        'staff_task_repeats_land(timestamptz)', 'admin_staff_repeat_add(uuid,uuid,text,text,text,integer,integer,time)', 'admin_staff_repeat_end(uuid,uuid)',
        'admin_staff_repeats()', 'admin_setup_facts(uuid)', 'admin_setup_call_step(uuid,uuid,text)', 'admin_setup_delivery_prices(uuid,uuid,integer,integer)'] LOOP
        IF has_function_privilege('anon', ('public.' || f)::regprocedure, 'EXECUTE') OR has_function_privilege('authenticated', ('public.' || f)::regprocedure, 'EXECUTE') THEN
            RAISE EXCEPTION 'a browser role may call %', f;
        END IF;
    END LOOP;
    IF has_table_privilege('authenticated', 'public.staff_task_repeats', 'SELECT') OR has_table_privilege('authenticated', 'public.shop_setup_calls', 'SELECT') THEN
        RAISE EXCEPTION 'a browser role may read a new table';
    END IF;
    IF (SELECT count(*) FROM cron.job WHERE jobname IN ('support-ring-team', 'staff-calls-ring', 'staff-day-list', 'staff-task-repeats')) <> 4 THEN
        RAISE EXCEPTION 'a job is not scheduled';
    END IF;
END;
$grants$;

ROLLBACK;
