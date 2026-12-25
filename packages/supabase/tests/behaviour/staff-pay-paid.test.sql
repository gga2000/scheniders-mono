-- Behaviour test for staff pay marked as paid (20261224201032):
-- admin_staff_pay_mark and admin_staff_pay_undo, called as the service role.
--
-- Rules under test:
--   only an active super admin marks or undoes, whatever the server sends;
--   only support staff have staff pay, one switched off since included;
--   a future month, a day that is no month or an amount of 0 writes nothing;
--   a second mark gives back the first: one record, one log line;
--   undo is once, keeps the record, and the month can be marked again;
--   the table and functions are closed to the browser.

BEGIN;
SET LOCAL ROLE service_role;

DO $test$
DECLARE
    ali constant uuid := 'a0000000-0000-4000-8000-000000000001';
    noor constant uuid := 'a0000000-0000-4000-8000-000000000002';
    karrar constant uuid := 'a0000000-0000-4000-8000-000000000003';
    old constant uuid := 'a0000000-0000-4000-8000-000000000004';
    sara constant uuid := 'a0000000-0000-4000-8000-000000000005';
    at constant timestamptz := '2026-12-24T09:00Z';
    paid jsonb; again jsonb; refused boolean; bad date;
BEGIN
    refused := false;
    BEGIN PERFORM public.admin_staff_pay_mark(noor, noor, '2026-11-01', 262000, 12, at); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'support staff marked their own pay'; END IF;
    FOREACH bad IN ARRAY ARRAY['2027-01-01', '2026-11-02']::date[] LOOP
        refused := false;
        BEGIN PERFORM public.admin_staff_pay_mark(ali, noor, bad, 262000, 12, at); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'staff_pay_month_wrong'; END;
        IF NOT refused THEN RAISE EXCEPTION '% was marked', bad; END IF;
    END LOOP;
    refused := false;
    BEGIN PERFORM public.admin_staff_pay_mark(ali, sara, '2026-11-01', 262000, 12, at); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'staff_pay_person_wrong'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a super admin has no staff pay'; END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_pay_mark(ali, noor, '2026-11-01', 0, 0, at); EXCEPTION WHEN check_violation THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'an amount of 0 was marked'; END IF;
    PERFORM set_config('test.role', 'authenticated', true);
    refused := false;
    BEGIN PERFORM public.admin_staff_pay_mark(ali, noor, '2026-11-01', 262000, 12, at); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'a signed-in browser marked a payment'; END IF;
    PERFORM set_config('test.role', 'service_role', true);
    IF EXISTS (SELECT 1 FROM public.admin_staff_pay_marks) OR EXISTS (SELECT 1 FROM public.admin_activity_logs) THEN
        RAISE EXCEPTION 'a refusal wrote something';
    END IF;

    paid := public.admin_staff_pay_mark(ali, noor, '2026-11-01', 262000, 12, at);
    IF (paid->>'duplicate')::boolean OR paid->>'by' <> 'Ali' OR (paid->>'amount_iqd')::int <> 262000 THEN RAISE EXCEPTION 'mark: %', paid; END IF;
    -- Pressed again by someone else, at another amount: the first record stands.
    again := public.admin_staff_pay_mark(sara, noor, '2026-11-01', 270000, 20, at);
    IF again->>'id' <> paid->>'id' OR NOT (again->>'duplicate')::boolean OR again->>'by' <> 'Ali' OR (again->>'amount_iqd')::int <> 262000 THEN
        RAISE EXCEPTION 'second mark: %', again;
    END IF;
    IF (SELECT count(*) FROM public.admin_staff_pay_marks) <> 1
       OR (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'staff_pay_marked_paid' AND admin_user_id = ali
              AND details->>'person' = 'Noor' AND (details->>'amount_iqd')::int = 262000 AND details->>'month' = '2026-11') <> 1 THEN
        RAISE EXCEPTION 'marking twice must leave one record and one log line';
    END IF;
    refused := false;
    BEGIN
        INSERT INTO public.admin_staff_pay_marks (admin_user_id, person_name, month, amount_iqd, payers, marked_by, marked_by_name)
        VALUES (noor, 'Noor', '2026-11-01', 1, 0, ali, 'Ali');
    EXCEPTION WHEN unique_violation THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'the table itself allows two marks'; END IF;

    refused := false;
    BEGIN PERFORM public.admin_staff_pay_undo(noor, (paid->>'id')::uuid); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
    IF NOT refused THEN RAISE EXCEPTION 'support staff undid a mark'; END IF;
    again := public.admin_staff_pay_undo(sara, (paid->>'id')::uuid);
    IF (again->>'duplicate')::boolean THEN RAISE EXCEPTION 'undo: %', again; END IF;
    again := public.admin_staff_pay_undo(ali, (paid->>'id')::uuid);
    IF NOT (again->>'duplicate')::boolean OR (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'staff_pay_paid_undone') <> 1 THEN
        RAISE EXCEPTION 'undo is once';
    END IF;
    refused := false;
    BEGIN PERFORM public.admin_staff_pay_undo(ali, gen_random_uuid()); EXCEPTION WHEN raise_exception THEN refused := SQLERRM = 'staff_pay_mark_not_found'; END;
    IF NOT refused THEN RAISE EXCEPTION 'a missing mark was undone'; END IF;

    paid := public.admin_staff_pay_mark(sara, noor, '2026-11-01', 270000, 20, at);
    IF (paid->>'duplicate')::boolean OR (SELECT count(*) FROM public.admin_staff_pay_marks) <> 2 THEN RAISE EXCEPTION 'mark after undo: %', paid; END IF;
    -- Someone who left, someone with no name, and the running month.
    PERFORM public.admin_staff_pay_mark(ali, old, '2026-11-01', 270000, 20, at);
    PERFORM public.admin_staff_pay_mark(ali, karrar, '2026-12-01', 270000, 20, at);
    IF (SELECT person_name FROM public.admin_staff_pay_marks WHERE admin_user_id = karrar) <> 'Unnamed' THEN RAISE EXCEPTION 'no name'; END IF;
END;
$test$;

RESET ROLE;
DO $rights$
DECLARE r text; f text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_table_privilege(r, 'public.admin_staff_pay_marks', 'SELECT') OR has_table_privilege(r, 'public.admin_staff_pay_marks', 'INSERT') THEN
            RAISE EXCEPTION '% reaches the marks', r;
        END IF;
        FOREACH f IN ARRAY ARRAY['admin_staff_pay_mark(uuid, uuid, date, bigint, integer, timestamptz)', 'admin_staff_pay_undo(uuid, uuid)'] LOOP
            IF has_function_privilege(r, 'public.' || f, 'EXECUTE') THEN RAISE EXCEPTION '% runs %', r, f; END IF;
        END LOOP;
    END LOOP;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.admin_staff_pay_marks'::regclass) THEN RAISE EXCEPTION 'RLS is off'; END IF;
END;
$rights$;

SELECT 'ALL ASSERTIONS PASSED' AS status;
ROLLBACK;
