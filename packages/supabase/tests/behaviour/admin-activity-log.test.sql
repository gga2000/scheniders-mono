-- No filter of the Activity page, and not its unfiltered first page or the
-- bell's newest 20, reads the whole staff log (20261224201003).
ANALYZE public.admin_activity_logs;

CREATE FUNCTION pg_temp.plan_of(_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    _line text;
    _plan text := '';
BEGIN
    FOR _line IN EXECUTE 'EXPLAIN ' || _sql LOOP
        _plan := _plan || _line || E'\n';
    END LOOP;
    RETURN _plan;
END;
$$;

DO $$
DECLARE
    _read record;
    _plan text;
BEGIN
    FOR _read IN
        SELECT * FROM (VALUES
            ('newest steps', 'true'),
            ('one day', $q$created_at >= '2026-11-20 00:00+03' AND created_at < '2026-11-21 00:00+03'$q$),
            ('one person', $q$admin_user_id = '00000000-0000-4000-8000-000000000001'$q$),
            ('one shop', $q$tenant_id = '10000000-0000-4000-8000-000000000007'$q$),
            ('one person on one day', $q$admin_user_id = '00000000-0000-4000-8000-000000000001' AND created_at >= '2026-11-20 00:00+03' AND created_at < '2026-11-21 00:00+03'$q$)
        ) AS r(name, filter)
    LOOP
        _plan := pg_temp.plan_of('SELECT * FROM public.admin_activity_logs WHERE ' || _read.filter || ' ORDER BY created_at DESC, id DESC LIMIT 50');
        ASSERT _plan NOT LIKE '%Seq Scan%', _read.name || ' reads the whole log: ' || _plan;
    END LOOP;

    -- The page's total of a day is counted from the index too.
    _plan := pg_temp.plan_of($q$SELECT count(*) FROM public.admin_activity_logs WHERE created_at >= '2026-11-20 00:00+03' AND created_at < '2026-11-21 00:00+03'$q$);
    ASSERT _plan LIKE '%idx_admin_activity_logs_created%', 'a day is counted over the whole log: ' || _plan;

    ASSERT (SELECT count(*) FROM public.admin_activity_logs
             WHERE created_at >= '2026-11-20 00:00+03' AND created_at < '2026-11-21 00:00+03') = 500,
           'a Baghdad day holds its own 500 steps';
END;
$$;
