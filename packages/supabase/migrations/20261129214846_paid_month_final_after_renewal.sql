-- Security week (29 Nov), E-06: a paid month is final only after its
-- renewal has run.
--
-- admin_paying_merchants counts, for each past month, the shops paid across
-- its end (paid_at before the end, paid_until at or after it). The console
-- marked every past month final the moment it ended, but a shop renews on
-- the wait day after its month (paid_plan_months, 20261119073725) and the
-- renewal runs once a day: a month's count could still go up for a day or
-- two, after a commission or bonus had already been read from it as final.
-- Each month now says when it is final: once month_end + the wait day + one
-- daily renewal run (24 hours, plus an hour of slack) have passed. The
-- console reads it (an older console ignores it, as before).
--
-- The body is the newest in the migrations (checked equal to live by md5 on
-- 29 Nov) with that field added. Grants are stated again.

CREATE OR REPLACE FUNCTION public.admin_paying_merchants(p_months integer DEFAULT 6)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _now constant timestamptz := now();
    _this_month constant timestamp := date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_paying_merchants is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_months IS NULL OR p_months < 1 OR p_months > 36 THEN
        RAISE EXCEPTION 'p_months must be 1 to 36' USING ERRCODE = '22023';
    END IF;

    RETURN (
        WITH paid AS (
            SELECT p.tenant_id, p.paid_at, p.paid_until, p.month_end FROM public.paid_plan_months() p
        ),
        paying_now AS (
            -- month_end: the paid month's own end, without the renewal wait
            -- day paid_until may carry (the count reads paid_until).
            SELECT p.tenant_id, max(p.paid_until) AS paid_until, max(p.month_end) AS month_end
              FROM paid p
             WHERE p.paid_at <= _now AND p.paid_until > _now
             GROUP BY p.tenant_id
        )
        SELECT jsonb_build_object(
            'at', _now,
            'shops', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'tenant_id', t.id,
                           'display_id', t.display_id,
                           'name', t.business_name,
                           'plan', t.plan,
                           'paid_until', n.paid_until,
                           'month_end', n.month_end,
                           'first_paid_at', (SELECT min(p.paid_at) FROM paid p WHERE p.tenant_id = t.id),
                           'source', CASE WHEN EXISTS (SELECT 1 FROM public.leads l WHERE l.converted_tenant_id = t.id)
                                          THEN 'outreach' ELSE 'signup' END
                       ) ORDER BY n.paid_until, t.id)
                  FROM paying_now n
                  JOIN public.tenants t ON t.id = n.tenant_id
            ), '[]'::jsonb),
            'month_ends', (
                SELECT jsonb_agg(jsonb_build_object(
                           'month', to_char(m.month_start, 'YYYY-MM'),
                           'payers', (SELECT count(DISTINCT p.tenant_id)::integer
                                        FROM paid p
                                       WHERE p.paid_at < m.month_end AND p.paid_until >= m.month_end),
                           -- Final once the wait day is over and the daily renewal
                           -- (03:00 UTC, every 24 hours, an hour of slack as in the
                           -- console's billing check) has run after it: until then a
                           -- shop renewing on its wait day can still count.
                           'final', _now >= m.month_end + interval '1 day' + interval '25 hours'
                       ) ORDER BY m.month_start)
                  FROM (
                        SELECT s AS month_start,
                               (s + interval '1 month') AT TIME ZONE 'Asia/Baghdad' AS month_end
                          FROM generate_series(_this_month - make_interval(months => p_months),
                                               _this_month - interval '1 month',
                                               interval '1 month') s
                  ) m
            )
        )
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_paying_merchants(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_paying_merchants(integer) TO service_role;
