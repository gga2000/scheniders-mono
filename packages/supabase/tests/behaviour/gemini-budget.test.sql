-- Behaviour test for consume_gemini_budget (audit C-02), run against the
-- newest definition in packages/supabase/migrations (see run.sh). Every check
-- raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   one read spends one unit from the platform's day and one from the
--   store's share, and says when the store's window ends;
--   the store's share used up: refused as 'store', and the platform's counter
--   does not move, however often the store asks;
--   the platform's day used up: refused as 'platform', and the store's
--   counter does not move;
--   a window more than _window_seconds old starts again with the next read;
--   bad arguments are refused; only the service role may run it;
--   two sessions racing for the last unit: one gets it, the other waits on
--   the lock and is refused, and the counters end exactly at the cap.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- A bucket's count; 0 when it has no row.
CREATE FUNCTION pg_temp.spent(p_key text) RETURNS integer LANGUAGE sql AS $$
    SELECT COALESCE((SELECT request_count FROM public.api_rate_limits WHERE bucket_key = p_key), 0)
$$;

-- -----------------------------------------------------------------------------
-- Both allow, then the store's share runs out.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    _a constant uuid := 'a0000000-0000-4000-8000-00000000000a';
    _r record;
BEGIN
    SELECT * INTO _r FROM public.consume_gemini_budget(_a, 2, 3, 86400);
    PERFORM pg_temp.check(_r.allowed AND _r.refused IS NULL, 'both allow: the first read is spent');
    PERFORM pg_temp.check(_r.reset_at = now() + interval '1 day', 'both allow: the store''s window ends a day after it opened');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 1, 'both allow: the platform spent one');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _a) = 1, 'both allow: the store spent one');

    SELECT * INTO _r FROM public.consume_gemini_budget(_a, 2, 3, 86400);
    PERFORM pg_temp.check(_r.allowed, 'both allow: the second read is spent');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 2 AND pg_temp.spent('gemini-store:' || _a) = 2,
        'both allow: two each');

    FOR i IN 1..3 LOOP
        SELECT * INTO _r FROM public.consume_gemini_budget(_a, 2, 3, 86400);
        PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'store', 'store refuses: named as the store');
        PERFORM pg_temp.check(_r.reset_at = now() + interval '1 day', 'store refuses: says when the store''s window ends');
    END LOOP;
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 2, 'store refuses: the platform is not charged');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _a) = 2, 'store refuses: the store stays at its cap');
END $$;

-- -----------------------------------------------------------------------------
-- The platform's day runs out.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    _b constant uuid := 'b0000000-0000-4000-8000-00000000000b';
    _c constant uuid := 'c0000000-0000-4000-8000-00000000000c';
    _r record;
BEGIN
    SELECT * INTO _r FROM public.consume_gemini_budget(_b, 5, 3, 86400);
    PERFORM pg_temp.check(_r.allowed, 'platform: the last unit is spent');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 3, 'platform: at its cap');

    FOR i IN 1..3 LOOP
        SELECT * INTO _r FROM public.consume_gemini_budget(_c, 5, 3, 86400);
        PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'platform', 'platform refuses: named as the platform');
    END LOOP;
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _c) = 0, 'platform refuses: the store is not charged');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 3, 'platform refuses: the platform stays at its cap');

    SELECT * INTO _r FROM public.consume_gemini_budget(_b, 5, 3, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'platform', 'platform refuses: a store with share left too');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _b) = 1, 'platform refuses: that store keeps its share');
END $$;

-- -----------------------------------------------------------------------------
-- A window that is over starts again with the next read.
-- -----------------------------------------------------------------------------

UPDATE public.api_rate_limits SET window_start = now() - interval '25 hours';

DO $$
DECLARE
    _a constant uuid := 'a0000000-0000-4000-8000-00000000000a';
    _r record;
BEGIN
    SELECT * INTO _r FROM public.consume_gemini_budget(_a, 2, 3, 86400);
    PERFORM pg_temp.check(_r.allowed, 'new window: the read is spent');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 1, 'new window: the platform counts from one');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _a) = 1, 'new window: the store counts from one');
    PERFORM pg_temp.check((SELECT window_start FROM public.api_rate_limits WHERE bucket_key = 'gemini-platform') = now(),
        'new window: the platform''s window opens now');
    PERFORM pg_temp.check(_r.reset_at = now() + interval '1 day', 'new window: the store''s window ends a day from now');
END $$;

-- An hour short of the window is still inside it. One block, so now() is the
-- same moment in the seed and the check.
DO $$
DECLARE
    _r record;
BEGIN
    UPDATE public.api_rate_limits SET window_start = now() - interval '23 hours', request_count = 2
     WHERE bucket_key = 'gemini-store:a0000000-0000-4000-8000-00000000000a';
    SELECT * INTO _r FROM public.consume_gemini_budget('a0000000-0000-4000-8000-00000000000a', 2, 3, 86400);
    PERFORM pg_temp.check(NOT _r.allowed AND _r.refused = 'store', 'same window: still refused');
    PERFORM pg_temp.check(_r.reset_at = now() + interval '1 hour', 'same window: ends an hour from now');
END $$;

-- -----------------------------------------------------------------------------
-- Bad arguments, and who may run it.
-- -----------------------------------------------------------------------------

DO $$
BEGIN
    BEGIN
        PERFORM public.consume_gemini_budget(NULL, 1, 1, 60);
        RAISE EXCEPTION 'FAIL a read without a tenant was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_gemini_budget('a0000000-0000-4000-8000-00000000000a', -1, 1, 60);
        RAISE EXCEPTION 'FAIL a negative store cap was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_gemini_budget('a0000000-0000-4000-8000-00000000000a', 1, NULL, 60);
        RAISE EXCEPTION 'FAIL a missing platform cap was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.consume_gemini_budget('a0000000-0000-4000-8000-00000000000a', 1, 1, 0);
        RAISE EXCEPTION 'FAIL an empty window was accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
END $$;

DO $$
DECLARE
    _fn constant text := 'public.consume_gemini_budget(uuid, integer, integer, integer)';
BEGIN
    PERFORM pg_temp.check(NOT has_function_privilege('anon', _fn, 'EXECUTE'), 'access: anon can run it');
    PERFORM pg_temp.check(NOT has_function_privilege('authenticated', _fn, 'EXECUTE'), 'access: authenticated can run it');
    PERFORM pg_temp.check(has_function_privilege('service_role', _fn, 'EXECUTE'), 'access: the service role cannot run it');
    PERFORM pg_temp.check(NOT EXISTS (
        SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
         WHERE p.oid = _fn::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'),
        'access: PUBLIC can run it');
    PERFORM pg_temp.check((SELECT prosecdef FROM pg_proc WHERE oid = _fn::regprocedure), 'access: not SECURITY DEFINER');
    PERFORM pg_temp.check((SELECT 'search_path=public' = ANY (proconfig) FROM pg_proc WHERE oid = _fn::regprocedure),
        'access: search_path is not pinned');
END $$;

SET ROLE authenticated;
DO $$
BEGIN
    PERFORM public.consume_gemini_budget('a0000000-0000-4000-8000-00000000000a', 100, 100, 60);
    RAISE EXCEPTION 'FAIL a signed-in member spent from the budget';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- -----------------------------------------------------------------------------
-- Two sessions racing for the platform's last unit, from two stores, on rows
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
    _d constant uuid := 'd0000000-0000-4000-8000-00000000000d';
    _e constant uuid := 'e0000000-0000-4000-8000-00000000000e';
    _q constant text := 'SELECT allowed, refused FROM public.consume_gemini_budget(%L, 5, 1, 86400)';
    _r record;
BEGIN
    SELECT * INTO _r FROM pg_temp.race(format(_q, _d), format(_q, _e));
    PERFORM pg_temp.check(_r.first_allowed, 'platform race: the first store gets the last unit');
    PERFORM pg_temp.check(NOT _r.second_allowed AND _r.second_refused = 'platform',
        'platform race: the second store is refused by the platform');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 1, 'platform race: the platform ends at its cap');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _d) = 1, 'platform race: the first store spent one');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:' || _e) = 0, 'platform race: the refused store spent nothing');
END $$;

-- The same store from two sessions, for its share's last unit, on rows that
-- already exist.
DELETE FROM public.api_rate_limits;
SELECT public.consume_gemini_budget('f0000000-0000-4000-8000-00000000000f', 2, 100, 86400);

DO $$
DECLARE
    _q constant text := 'SELECT allowed, refused FROM public.consume_gemini_budget(''f0000000-0000-4000-8000-00000000000f'', 2, 100, 86400)';
    _r record;
BEGIN
    SELECT * INTO _r FROM pg_temp.race(_q, _q);
    PERFORM pg_temp.check(_r.first_allowed, 'store race: the first session gets the last unit');
    PERFORM pg_temp.check(NOT _r.second_allowed AND _r.second_refused = 'store',
        'store race: the second session is refused by the store''s share');
    PERFORM pg_temp.check(pg_temp.spent('gemini-store:f0000000-0000-4000-8000-00000000000f') = 2,
        'store race: the store ends at its cap');
    PERFORM pg_temp.check(pg_temp.spent('gemini-platform') = 2, 'store race: the platform spent only what was read');
END $$;

SELECT 'GEMINI BUDGET PASSED' AS status;
