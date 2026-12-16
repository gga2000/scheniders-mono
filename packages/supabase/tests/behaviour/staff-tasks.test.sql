-- Behaviour test for tasks Ali gives staff on My work (round 2):
-- admin_staff_task_add, admin_staff_task_done, admin_staff_task_cancel and
-- admin_staff_tasks, run against the newest definitions (run.sh) and called
-- as the service role. Every check raises on a wrong result.
--
-- Rules under test:
--   only an active super admin gives a task, to an active staff member;
--   empty words, a missing shop, a time out of range are refused;
--   the person gets a phone alert only when they have a device, never for
--   a task Ali gives himself;
--   the person or the giver ticks it off; anyone else is refused; ticking
--   twice logs once; it can be ticked back on;
--   only the giver takes it back, and it leaves the list;
--   the list: open tasks late first, ticked-off ones today only, the team's
--   open counts for active people only;
--   every function is service role only; the table is closed to the browser.

BEGIN;

SET LOCAL ROLE service_role;

DO $test$
DECLARE
    ali constant uuid := 'a0000000-0000-4000-8000-000000000001';
    noor constant uuid := 'a0000000-0000-4000-8000-000000000002';
    karrar constant uuid := 'a0000000-0000-4000-8000-000000000003';
    old constant uuid := 'a0000000-0000-4000-8000-000000000004';
    shop constant uuid := 'b0000000-0000-4000-8000-000000000001';
    t1 jsonb; t2 jsonb; t3 jsonb; t4 jsonb;
    list jsonb;
    refused boolean;
BEGIN
    -- Ali gives Noor a task on a shop, due an hour ago (late), and one with no time.
    t1 := public.admin_staff_task_add(ali, noor, '  Call Rose perfumes about renewal  ', 'they asked twice', shop, now() - interval '1 hour');
    IF t1->>'title' <> 'Call Rose perfumes about renewal' THEN RAISE EXCEPTION 'words not trimmed: %', t1; END IF;
    t2 := public.admin_staff_task_add(ali, noor, 'Check the new products', NULL, NULL, NULL);
    t3 := public.admin_staff_task_add(ali, karrar, 'Answer the old chats', '', NULL, now() + interval '2 hours');
    IF t3->>'note' IS NOT NULL THEN RAISE EXCEPTION 'an empty note should be null'; END IF;
    t4 := public.admin_staff_task_add(ali, ali, 'My own task', NULL, NULL, NULL);

    -- Alerts: Noor twice (she has a phone), Karrar none (no phone), Ali none (himself).
    IF (SELECT count(*) FROM public.test_alerts) <> 2 THEN
        RAISE EXCEPTION 'expected 2 alerts, got %', (SELECT count(*) FROM public.test_alerts);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.test_alerts a WHERE a.body->>'kind' = 'task' AND a.body->>'from' = 'Ali'
                    AND a.body->>'task_id' = t1->>'id' AND a.body->'recipients' = jsonb_build_array(noor)) THEN
        RAISE EXCEPTION 'alert body wrong: %', (SELECT jsonb_agg(body) FROM public.test_alerts);
    END IF;
    IF (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'staff_task_given') <> 4 THEN
        RAISE EXCEPTION 'every task given is logged';
    END IF;

    -- Only a super admin gives tasks, only to active people.
    refused := false;
    BEGIN PERFORM public.admin_staff_task_add(noor, karrar, 'x', NULL, NULL, NULL); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'support staff gave a task'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_task_add(ali, old, 'x', NULL, NULL, NULL); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'task_person_not_found'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a task went to a switched-off login'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_task_add(ali, noor, '   ', NULL, NULL, NULL); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'task_needs_words'; END;
    IF NOT refused THEN RAISE EXCEPTION 'an empty task was given'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_task_add(ali, noor, 'x', NULL, gen_random_uuid(), NULL); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'task_shop_not_found'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a missing shop was taken'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_task_add(ali, noor, 'x', NULL, NULL, now() + interval '200 days'); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'task_time_out_of_range'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a far time was taken'; END IF;

    -- Noor's list: late task first, with Ali's name and the shop.
    list := public.admin_staff_tasks(noor);
    IF jsonb_array_length(list->'open') <> 2 THEN RAISE EXCEPTION 'Noor should have 2 open: %', list; END IF;
    IF list->'open'->0->>'id' <> t1->>'id' OR (list->'open'->0->>'late')::boolean IS NOT TRUE THEN
        RAISE EXCEPTION 'the late task should be first: %', list;
    END IF;
    IF list->'open'->0->>'from_name' <> 'Ali' OR list->'open'->0->>'business_name' <> 'Rose perfumes'
       OR (list->'open'->0->>'display_id')::bigint <> 100171 THEN
        RAISE EXCEPTION 'task lacks giver or shop: %', list->'open'->0;
    END IF;
    IF (list->'team'->>noor::text)::int <> 2 OR (list->'team'->>karrar::text)::int <> 1 OR list->'team' ? old::text THEN
        RAISE EXCEPTION 'team counts wrong: %', list->'team';
    END IF;

    -- Karrar may not tick Noor's task; Noor may; ticking twice logs once.
    refused := false;
    BEGIN PERFORM public.admin_staff_task_done(karrar, (t1->>'id')::uuid, true); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'task_not_yours'; END;
    IF NOT refused THEN RAISE EXCEPTION 'someone else ticked the task'; END IF;
    PERFORM public.admin_staff_task_done(noor, (t1->>'id')::uuid, true);
    PERFORM public.admin_staff_task_done(noor, (t1->>'id')::uuid, true);
    IF (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'staff_task_done' AND admin_user_id = noor) <> 1 THEN
        RAISE EXCEPTION 'ticking twice should log once';
    END IF;
    list := public.admin_staff_tasks(noor);
    IF jsonb_array_length(list->'open') <> 1 OR jsonb_array_length(list->'done') <> 1 THEN
        RAISE EXCEPTION 'after the tick: 1 open, 1 done expected: %', list;
    END IF;
    IF (list->'done'->0->>'late')::boolean THEN RAISE EXCEPTION 'a done task is never late'; END IF;

    -- Ticked back on.
    PERFORM public.admin_staff_task_done(noor, (t1->>'id')::uuid, false);
    IF jsonb_array_length(public.admin_staff_tasks(noor)->'open') <> 2 THEN RAISE EXCEPTION 'tick back on failed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'staff_task_reopened') THEN RAISE EXCEPTION 'reopen not logged'; END IF;

    -- A task done yesterday leaves the list.
    UPDATE public.staff_tasks SET done_at = now() - interval '2 days', done_by = noor WHERE id = (t2->>'id')::uuid;
    list := public.admin_staff_tasks(noor);
    IF jsonb_array_length(list->'open') <> 1 OR jsonb_array_length(list->'done') <> 0 THEN
        RAISE EXCEPTION 'yesterday''s done task should be gone: %', list;
    END IF;

    -- Only the giver takes it back.
    refused := false;
    BEGIN PERFORM public.admin_staff_task_cancel(noor, (t1->>'id')::uuid); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'support staff took a task back'; END IF;
    PERFORM public.admin_staff_task_cancel(ali, (t1->>'id')::uuid);
    IF jsonb_array_length(public.admin_staff_tasks(noor)->'open') <> 0 THEN RAISE EXCEPTION 'a taken-back task still shows'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_task_done(noor, (t1->>'id')::uuid, true); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'task_not_found'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a taken-back task was ticked'; END IF;

    -- Ali ticks off a task he gave Karrar.
    PERFORM public.admin_staff_task_done(ali, (t3->>'id')::uuid, true);
    IF (SELECT done_by FROM public.staff_tasks WHERE id = (t3->>'id')::uuid) <> ali THEN RAISE EXCEPTION 'giver tick not kept'; END IF;

    -- Service role only.
    PERFORM set_config('test.role', 'authenticated', true);
    refused := false;
    BEGIN PERFORM public.admin_staff_task_add(ali, noor, 'x', NULL, NULL, NULL); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'a non-service caller gave a task'; END IF;
    PERFORM set_config('test.role', '', true);
END;
$test$;

RESET ROLE;

-- Grants: the browser roles may not call the functions or read the table.
DO $grants$
BEGIN
    IF has_function_privilege('authenticated', 'public.admin_staff_task_add(uuid, uuid, text, text, uuid, timestamptz)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.admin_staff_tasks(uuid, timestamptz)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.admin_staff_task_done(uuid, uuid, boolean)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.admin_staff_task_cancel(uuid, uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'a browser role may call a task function';
    END IF;
    IF has_table_privilege('authenticated', 'public.staff_tasks', 'SELECT') OR has_table_privilege('anon', 'public.staff_tasks', 'SELECT') THEN
        RAISE EXCEPTION 'a browser role may read staff_tasks';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.staff_tasks'::regclass) THEN
        RAISE EXCEPTION 'staff_tasks needs RLS on';
    END IF;
END;
$grants$;

ROLLBACK;
