-- Behaviour test for consume_ai_budget (audit round 4, N-01 and N-02), run
-- against the newest definition in packages/supabase/migrations (see run.sh).
-- Every check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   a store that has paid a subscription month (or the house's internal
--   store) spends one unit from the platform's day and one from its share;
--   a store that never paid (top-ups, gifts and order fees are not a paid
--   month) spends from its smaller share and from the part of the day all
--   such stores share too;
--   that shared part used up: refused as 'never_paid' with no counter moved,
--   while a paying store still spends the rest of the platform's day;
--   the shared part counts the platform's window, not one of its own;
--   the share, the shared part and the platform's day are refused in that
--   order, and a refused call costs nothing;
--   exactly one spend a window says it took the platform to half its cap;
--   'gemini' keeps the rows consume_gemini_budget counts in, and the two
--   budgets never share a row;
--   bad arguments are refused; only the service role may run it;
--   two stores that never paid racing for the shared part's last unit: one
--   gets it, the other waits on the lock and is refused.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- A bucket's count; 0 when it has no row.
CREATE FUNCTION pg_temp.spent(p_key text) RETURNS integer LANGUAGE sql AS $$
    SELECT COALESCE((SELECT request_count FROM public.api_rate_limits WHERE bucket_key = p_key), 0)
$$;

-- P paid a month; H is the house's own store; N1 to N4 never paid (a top-up,
-- a gift, an order fee, nothing at all); R is a paid store for the race.
INSERT INTO public.tenants (id, plan) VALUES
    ('10000000-0000-4000-8000-000000000001', 'growth'),
    ('10000000-0000-4000-8000-000000000002', 'internal'),
    ('20000000-0000-4000-8000-000000000001', 'growth'),
    ('20000000-0000-4000-8000-000000000002', 'starter'),
    ('20000000-0000-4000-8000-000000000003', 'growth'),
    ('20000000-0000-4000-8000-000000000004', 'growth'),
    ('20000000-0000-4000-8000-000000000005', 'growth'),
    ('20000000-0000-4000-8000-000000000006', 'growth');
INSERT INTO public.wallet_transactions (tenant_id, type, reference_id, amount_iqd) VALUES
    ('10000000-0000-4000-8000-000000000001', 'topup', 'admin_topup:1', 50000),
    ('10000000-0000-4000-8000-000000000001', 'charge', 'subscription:10000000-0000-4000-8000-000000000001:20261101T000000', -42600),
    ('20000000-0000-4000-8000-000000000001', 'topup', 'admin_topup:2', 50000),
    ('20000000-0000-4000-8000-000000000002', 'gift', 'gift:1', 0),
    ('20000000-0000-4000-8000-000000000003', 'charge', 'delivered:order-1', -55);

-- -----------------------------------------------------------------------------
-- Who has paid, and what each spends.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    _p constant uuid := '10000000-0000-4000-8000-000000000001';
    _h constant uuid := '10000000-0000-4000-8000-000000000002';
    _r record;
BEGIN
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _p, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed AND _r.refused IS NULL, 'paid: the call is spent');
    PERFORM pg_temp.check(_r.never_paid IS FALSE, 'paid: a subscription month makes a paying store');
    PERFORM pg_temp.check(_r.reset_at = now() + interval '1 day', 'paid: the store''s window ends a day after it opened');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 1, 'paid: the platform spent one');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-store:' || _p) = 1, 'paid: the store spent one');
    PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM public.api_rate_limits WHERE bucket_key = 'anthropic-never-paid'),
        'paid: the never-paid part is not touched');

    -- The paying store's own share is the larger one: three calls.
    PERFORM public.consume_ai_budget('anthropic', _p, 3, 1, 2, 10, 86400);
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _p, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed, 'paid: its third call fits its share');
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _p, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'store', 'paid: the fourth is past its share');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 3, 'paid: a refused call costs the platform nothing');

    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _h, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed AND _r.never_paid IS FALSE, 'house: the internal store counts as paying');
END $$;

DO $$
DECLARE
    _n1 constant uuid := '20000000-0000-4000-8000-000000000001';
    _n2 constant uuid := '20000000-0000-4000-8000-000000000002';
    _n3 constant uuid := '20000000-0000-4000-8000-000000000003';
    _r record;
BEGIN
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n1, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed AND _r.never_paid, 'never paid: a top-up is not a paid month');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 1, 'never paid: the shared part spent one');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-store:' || _n1) = 1, 'never paid: the store spent one');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 5, 'never paid: the platform spent one');

    -- Its own share is the smaller one: one call.
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n1, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'store', 'never paid: the second call is past its small share');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 1, 'never paid: a refused call costs the shared part nothing');

    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n2, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed AND _r.never_paid, 'never paid: a gift is not a paid month');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 2, 'never paid: the shared part is at its cap');

    -- The shared part is used up: a third store that never paid is refused,
    -- though its own share and the platform's day have room.
    FOR i IN 1..3 LOOP
        SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n3, 3, 1, 2, 10, 86400);
        PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'never_paid', 'shared part: an order fee is not a paid month either');
        PERFORM pg_temp.check(_r.never_paid, 'shared part: says the store never paid');
        PERFORM pg_temp.check(_r.reset_at = (SELECT window_start FROM public.api_rate_limits WHERE bucket_key = 'anthropic-platform') + interval '1 day',
            'shared part: comes back when the platform''s day ends');
    END LOOP;
    PERFORM pg_temp.check(pg_temp.spent('anthropic-store:' || _n3) = 0, 'shared part: the refused store spent nothing');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 2, 'shared part: stays at its cap');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 6, 'shared part: the platform is not charged');
END $$;

-- Paying stores keep the rest of the day: the house spends to the platform's
-- cap while every store that never paid is refused.
DO $$
DECLARE
    _h constant uuid := '10000000-0000-4000-8000-000000000002';
    _n4 constant uuid := '20000000-0000-4000-8000-000000000004';
    _r record;
BEGIN
    FOR i IN 1..4 LOOP
        SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _h, 100, 1, 2, 10, 86400);
        PERFORM pg_temp.check(_r.allowed, 'rest of the day: the paying store spends ' || i);
    END LOOP;
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 10, 'rest of the day: the platform is at its cap');
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _h, 100, 1, 2, 10, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'platform', 'rest of the day: then the platform refuses');
    -- The shared part is named before the platform.
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n4, 100, 1, 2, 10, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'never_paid', 'order: the shared part is named before the platform');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 10, 'rest of the day: the platform stays at its cap');
END $$;

-- -----------------------------------------------------------------------------
-- The shared part counts the platform's window.
-- -----------------------------------------------------------------------------

-- The platform's day is over: both start again with the next call.
UPDATE public.api_rate_limits SET window_start = now() - interval '25 hours';

DO $$
DECLARE
    _n4 constant uuid := '20000000-0000-4000-8000-000000000004';
    _r record;
BEGIN
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n4, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed, 'new window: the store that never paid spends again');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 1, 'new window: the platform counts from one');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 1, 'new window: the shared part counts from one');
    PERFORM pg_temp.check((SELECT window_start FROM public.api_rate_limits WHERE bucket_key = 'anthropic-never-paid') = now(),
        'new window: the shared part opens with the platform''s window');
END $$;

-- The shared part's count is from an earlier platform window, though under a
-- day old: it does not hold in this one.
DO $$
DECLARE
    _n1 constant uuid := '20000000-0000-4000-8000-000000000001';
    _r record;
BEGIN
    UPDATE public.api_rate_limits SET window_start = now() - interval '2 hours', request_count = 1
     WHERE bucket_key = 'anthropic-platform';
    UPDATE public.api_rate_limits SET window_start = now() - interval '20 hours', request_count = 2
     WHERE bucket_key = 'anthropic-never-paid';
    UPDATE public.api_rate_limits SET window_start = now() - interval '25 hours'
     WHERE bucket_key = 'anthropic-store:' || _n1;
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n1, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(_r.allowed, 'platform''s window: an earlier window''s shared count does not hold');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 1, 'platform''s window: the shared part counts from one');
    PERFORM pg_temp.check((SELECT window_start FROM public.api_rate_limits WHERE bucket_key = 'anthropic-never-paid') = now() - interval '2 hours',
        'platform''s window: the shared part takes the platform''s start');
END $$;

-- In the platform's window, the shared part holds to the window's end even
-- 23 hours on.
DO $$
DECLARE
    _n2 constant uuid := '20000000-0000-4000-8000-000000000002';
    _r record;
BEGIN
    UPDATE public.api_rate_limits SET window_start = now() - interval '23 hours'
     WHERE bucket_key IN ('anthropic-platform', 'anthropic-never-paid');
    UPDATE public.api_rate_limits SET request_count = 2 WHERE bucket_key = 'anthropic-never-paid';
    UPDATE public.api_rate_limits SET window_start = now() - interval '25 hours' WHERE bucket_key = 'anthropic-store:' || _n2;
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _n2, 3, 1, 2, 10, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'never_paid', 'same window: the shared part still refuses');
    PERFORM pg_temp.check(_r.reset_at = now() + interval '1 hour', 'same window: it ends an hour from now');
END $$;

-- -----------------------------------------------------------------------------
-- Half the platform's day: said once.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    _p constant uuid := '10000000-0000-4000-8000-000000000001';
    _r record;
    _said integer := 0;
BEGIN
    DELETE FROM public.api_rate_limits WHERE bucket_key LIKE 'gemini-%';
    FOR i IN 1..7 LOOP
        SELECT * INTO _r FROM public.consume_ai_budget('gemini', _p, 100, 100, 100, 5, 86400);
        IF _r.half_crossed THEN
            _said := _said + 1;
            PERFORM pg_temp.check(i = 3, 'half: the third of five is the one that reaches half');
        END IF;
    END LOOP;
    PERFORM pg_temp.check(_said = 1, 'half: said exactly once in the window');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 5, 'half: the platform ended at its cap');
END $$;

-- -----------------------------------------------------------------------------
-- 'gemini' counts in consume_gemini_budget's rows; the budgets never mix.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    _p constant uuid := '10000000-0000-4000-8000-000000000001';
    _r record;
BEGIN
    DELETE FROM public.api_rate_limits;
    -- The day consume_gemini_budget has counted so far.
    INSERT INTO public.api_rate_limits (bucket_key, window_start, request_count) VALUES
        ('gemini-platform', now(), 4),
        ('gemini-store:' || _p, now(), 2);
    SELECT * INTO _r FROM public.consume_ai_budget('gemini', _p, 3, 3, 10, 5, 86400);
    PERFORM pg_temp.check(_r.allowed, 'carry over: the day in progress goes on');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 5 AND pg_temp.spent('gemini-store:' || _p) = 3,
        'carry over: the same rows count on');
    SELECT * INTO _r FROM public.consume_ai_budget('gemini', _p, 3, 3, 10, 5, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'store', 'carry over: the store''s share is the one already counted');
    SELECT * INTO _r FROM public.consume_ai_budget('anthropic', _p, 3, 3, 10, 5, 86400);
    PERFORM pg_temp.check(_r.allowed, 'apart: the Claude day is its own');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 1 AND pg_temp.spent('gemini-platform') = 5,
        'apart: each budget counts in its own row');
END $$;

-- -----------------------------------------------------------------------------
-- Bad arguments, and who may run it.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    _p constant uuid := '10000000-0000-4000-8000-000000000001';
BEGIN
    BEGIN
        PERFORM public.consume_ai_budget('checkout', _p, 1, 1, 1, 1, 60);
        RAISE EXCEPTION 'FAIL a budget with no counters of its own was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_ai_budget(NULL, _p, 1, 1, 1, 1, 60);
        RAISE EXCEPTION 'FAIL a call without a budget was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_ai_budget('gemini', NULL, 1, 1, 1, 1, 60);
        RAISE EXCEPTION 'FAIL a call without a tenant was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_ai_budget('gemini', _p, 1, -1, 1, 1, 60);
        RAISE EXCEPTION 'FAIL a negative never-paid share was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_ai_budget('gemini', _p, 1, 1, NULL, 1, 60);
        RAISE EXCEPTION 'FAIL a missing never-paid cap was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_ai_budget('gemini', _p, 1, 1, 1, 1, 0);
        RAISE EXCEPTION 'FAIL an empty window was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
END $$;

DO $$
DECLARE
    _fn constant text := 'public.consume_ai_budget(text, uuid, integer, integer, integer, integer, integer)';
BEGIN
    PERFORM pg_temp.check(NOT has_function_privilege('anon', _fn, 'EXECUTE'), 'access: anon can run it');
    PERFORM pg_temp.check(NOT has_function_privilege('authenticated', _fn, 'EXECUTE'), 'access: authenticated can run it');
    PERFORM pg_temp.check(has_function_privilege('service_role', _fn, 'EXECUTE'), 'access: the service role cannot run it');
    PERFORM pg_temp.check(NOT EXISTS (
        SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
         WHERE p.oid = _fn::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'),
        'access: PUBLIC can run it');
    PERFORM pg_temp.check((SELECT prosecdef FROM pg_proc WHERE oid = _fn::regprocedure), 'access: not SECURITY DEFINER');
    PERFORM pg_temp.check((SELECT 'search_path=public, pg_temp' = ANY (proconfig) FROM pg_proc WHERE oid = _fn::regprocedure),
        'access: search_path is not pinned');
END $$;

-- A session whose token is not the service role's, even one that could run it.
SET test.role = 'authenticated';
DO $$
BEGIN
    PERFORM public.consume_ai_budget('gemini', '10000000-0000-4000-8000-000000000001', 100, 100, 100, 100, 60);
    RAISE EXCEPTION 'FAIL a signed-in member spent from the budget';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SET test.role = '';

SET ROLE authenticated;
DO $$
BEGIN
    PERFORM public.consume_ai_budget('gemini', '10000000-0000-4000-8000-000000000001', 100, 100, 100, 100, 60);
    RAISE EXCEPTION 'FAIL the authenticated role ran it';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- -----------------------------------------------------------------------------
-- Two stores that never paid racing for the shared part's last unit, on rows
-- neither has made yet. The rows are committed so both sessions see them; the
-- database is thrown away.
-- -----------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS dblink;

DELETE FROM public.api_rate_limits;

CREATE FUNCTION pg_temp.race(p_first text, p_second text) RETURNS TABLE (first_allowed boolean, first_refused text,
    second_allowed boolean, second_refused text) LANGUAGE plpgsql AS $$
DECLARE
    _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
        current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
    _b_pid integer;
    _waited integer := 0;
BEGIN
    PERFORM dblink_connect('a', _conn);
    PERFORM dblink_connect('b', _conn);
    SELECT pid INTO _b_pid FROM dblink('b', 'SELECT pg_backend_pid()') AS t(pid integer);

    PERFORM dblink_exec('a', 'BEGIN');
    SELECT t.allowed, t.refused INTO first_allowed, first_refused
      FROM dblink('a', p_first) AS t(allowed boolean, refused text);
    PERFORM dblink_send_query('b', p_second);

    -- B is waiting on A once it holds a lock it has not been granted.
    WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = _b_pid AND NOT granted) LOOP
        _waited := _waited + 1;
        IF _waited > 200 THEN RAISE EXCEPTION 'FAIL session B never waited on session A'; END IF;
        PERFORM pg_sleep(0.05);
    END LOOP;

    PERFORM dblink_exec('a', 'COMMIT');
    SELECT t.allowed, t.refused INTO second_allowed, second_refused
      FROM dblink_get_result('b') AS t(allowed boolean, refused text);
    PERFORM * FROM dblink_get_result('b') AS t(allowed boolean, refused text);
    PERFORM dblink_disconnect('a');
    PERFORM dblink_disconnect('b');
    RETURN NEXT;
END $$;

DO $$
DECLARE
    _n5 constant uuid := '20000000-0000-4000-8000-000000000005';
    _n6 constant uuid := '20000000-0000-4000-8000-000000000006';
    _q constant text := 'SELECT allowed, refused FROM public.consume_ai_budget(''anthropic'', %L, 5, 5, 1, 100, 86400)';
    _r record;
BEGIN
    SELECT * INTO _r FROM pg_temp.race(format(_q, _n5), format(_q, _n6));
    PERFORM pg_temp.check(_r.first_allowed, 'race: the first store gets the shared part''s last unit');
    PERFORM pg_temp.check(NOT _r.second_allowed AND _r.second_refused = 'never_paid',
        'race: the second store is refused by the shared part');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-never-paid') = 1, 'race: the shared part ends at its cap');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-platform') = 1, 'race: the platform spent only what was spent');
    PERFORM pg_temp.check(pg_temp.spent('anthropic-store:' || _n6) = 0, 'race: the refused store spent nothing');
END $$;

SELECT 'AI BUDGET PASSED' AS status;
