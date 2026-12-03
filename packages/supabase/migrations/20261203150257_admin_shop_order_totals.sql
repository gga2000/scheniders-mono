-- Staff console Home numbers: all-time counts from running totals.
--
-- admin_dashboard_stats still read every order ever made for three all-time
-- numbers (orders all time, each shop's order count and first order). A
-- trigger on orders now keeps those per shop in admin_shop_order_totals, using
-- the same rule as admin_order_facts (not deleted, not pending_checkout, not
-- test, not practice, not stock-take). Demo shops are left out when read.
-- Only staff functions read the table: RLS on, no policies, no grants.

CREATE TABLE public.admin_shop_order_totals (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE CASCADE,
    orders_all bigint NOT NULL DEFAULT 0 CHECK (orders_all >= 0),
    first_order_at timestamptz
);
ALTER TABLE public.admin_shop_order_totals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_shop_order_totals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_shop_order_totals TO service_role;

-- The rule admin_order_facts uses for a real order, minus the demo-shop check
-- (a shop can become demo later; that is checked when read).
CREATE OR REPLACE FUNCTION public.admin_order_counts(
    _deleted_at timestamptz, _status text, _is_test boolean, _guide_practice boolean, _take_kind text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT _deleted_at IS NULL
       AND coalesce(_status <> 'pending_checkout', false)
       AND NOT coalesce(_is_test, false)
       AND NOT coalesce(_guide_practice, false)
       AND _take_kind IS NULL
$function$;

-- Runs as the table owner: a shop's own order writes go through RLS, and the
-- totals table has no policies for them.
CREATE OR REPLACE FUNCTION public.admin_shop_order_totals_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    was boolean := false;
    is_now boolean := false;
    first_at timestamptz;
BEGIN
    IF TG_OP <> 'INSERT' THEN
        was := public.admin_order_counts(OLD.deleted_at, OLD.status, OLD.is_test, OLD.guide_practice, OLD.take_kind);
    END IF;
    IF TG_OP <> 'DELETE' THEN
        is_now := public.admin_order_counts(NEW.deleted_at, NEW.status, NEW.is_test, NEW.guide_practice, NEW.take_kind);
    END IF;

    -- Most updates (status, address, notes) change nothing counted here.
    IF TG_OP = 'UPDATE' AND was = is_now
       AND (NOT was OR (OLD.tenant_id = NEW.tenant_id AND OLD.created_at = NEW.created_at)) THEN
        RETURN NULL;
    END IF;

    IF was THEN
        UPDATE public.admin_shop_order_totals
           SET orders_all = orders_all - 1
         WHERE tenant_id = OLD.tenant_id
        RETURNING first_order_at INTO first_at;
        -- The shop's first order left the count: find the next one.
        IF first_at IS NOT NULL AND OLD.created_at <= first_at THEN
            UPDATE public.admin_shop_order_totals
               SET first_order_at = (
                   SELECT min(o.created_at) FROM public.orders o
                    WHERE o.tenant_id = OLD.tenant_id
                      AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind))
             WHERE tenant_id = OLD.tenant_id;
        END IF;
    END IF;

    IF is_now THEN
        INSERT INTO public.admin_shop_order_totals AS t (tenant_id, orders_all, first_order_at)
        VALUES (NEW.tenant_id, 1, NEW.created_at)
        ON CONFLICT (tenant_id) DO UPDATE
           SET orders_all = t.orders_all + 1,
               first_order_at = LEAST(t.first_order_at, EXCLUDED.first_order_at);
    END IF;

    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_shop_order_totals_sync() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_shop_order_totals_clear()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    DELETE FROM public.admin_shop_order_totals;
    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_shop_order_totals_clear() FROM PUBLIC, anon, authenticated;

-- Creating the trigger locks orders against writes until this migration
-- commits, so the fill below and the trigger see the same orders.
CREATE TRIGGER admin_shop_order_totals_sync
AFTER INSERT OR UPDATE OF tenant_id, created_at, deleted_at, status, is_test, guide_practice, take_kind OR DELETE
ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.admin_shop_order_totals_sync();

CREATE TRIGGER admin_shop_order_totals_clear
AFTER TRUNCATE ON public.orders
FOR EACH STATEMENT EXECUTE FUNCTION public.admin_shop_order_totals_clear();

INSERT INTO public.admin_shop_order_totals (tenant_id, orders_all, first_order_at)
SELECT o.tenant_id, count(*), min(o.created_at)
FROM public.orders o
WHERE public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
GROUP BY o.tenant_id;

CREATE OR REPLACE FUNCTION public.admin_dashboard_stats(_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
WITH clock AS (
    SELECT date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad') AS today,
           date_trunc('month', _now AT TIME ZONE 'Asia/Baghdad') AS month_start
),
-- Every number below except the all-time ones looks back at most 90 days
-- (the 90-day boxes; this month and the one before are inside them), so only
-- orders made or earned in those 90 days are read here. The bound is on
-- created_at itself so the orders index serves it.
f AS (
    SELECT v.tenant_id, v.status, v.price, v.city, v.governorate_code, v.source, v.is_return,
           v.created_at, v.created_local, v.is_earned, v.earned_local,
           v.created_local >= c.today - interval '89 days' AS in90,
           coalesce(v.is_earned AND v.earned_local >= c.today - interval '89 days', false) AS earned90
    FROM public.admin_order_facts v
    CROSS JOIN clock c
    WHERE v.created_at >= (c.today - interval '89 days') AT TIME ZONE 'Asia/Baghdad'
       OR (v.is_earned AND v.earned_local >= c.today - interval '89 days')
),
-- All-time counts per shop come from the running totals kept by the orders
-- trigger, not from reading every order. Demo shops are left out here, as in
-- admin_order_facts.
alltime AS (
    SELECT t.tenant_id, t.orders_all, t.first_order_at
    FROM public.admin_shop_order_totals t
    WHERE t.orders_all > 0
      AND NOT EXISTS (SELECT 1 FROM public.tenants dt WHERE dt.id = t.tenant_id AND dt.is_demo)
),
days7 AS (
    SELECT g.i, (c.today - make_interval(days => 6 - g.i))::date AS d
    FROM clock c
    CROSS JOIN generate_series(0, 6) AS g(i)
),
counts AS (
    SELECT jsonb_build_object(
        'today',     count(*) FILTER (WHERE f.created_local >= c.today),
        'yesterday', count(*) FILTER (WHERE f.created_local >= c.today - interval '1 day' AND f.created_local < c.today),
        'last7',     count(*) FILTER (WHERE f.created_local >= c.today - interval '6 days'),
        'prev7',     count(*) FILTER (WHERE f.created_local >= c.today - interval '13 days' AND f.created_local < c.today - interval '6 days'),
        'month',     count(*) FILTER (WHERE f.created_local >= c.month_start),
        'prevMonth', count(*) FILTER (WHERE f.created_local >= c.month_start - interval '1 month' AND f.created_local < c.month_start),
        'allTime',   (SELECT coalesce(sum(a.orders_all), 0) FROM alltime a)
    ) AS obj
    FROM f
    CROSS JOIN clock c
),
orders_daily AS (
    SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY d.i) AS arr
    FROM days7 d
    LEFT JOIN (
        SELECT f.created_local::date AS d, count(*) AS n
        FROM f
        CROSS JOIN clock c
        WHERE f.created_local >= c.today - interval '6 days'
        GROUP BY 1
    ) x ON x.d = d.d
),
sales AS (
    SELECT jsonb_build_object(
        'month',     coalesce(sum(f.price) FILTER (WHERE f.earned_local >= c.month_start), 0),
        'prevMonth', coalesce(sum(f.price) FILTER (WHERE f.earned_local >= c.month_start - interval '1 month' AND f.earned_local < c.month_start), 0),
        'last7',     coalesce(sum(f.price) FILTER (WHERE f.earned_local >= c.today - interval '6 days'), 0),
        'prev7',     coalesce(sum(f.price) FILTER (WHERE f.earned_local >= c.today - interval '13 days' AND f.earned_local < c.today - interval '6 days'), 0),
        'sum90',     coalesce(sum(f.price) FILTER (WHERE f.earned90), 0),
        'count90',   count(*) FILTER (WHERE f.earned90)
    ) AS obj
    FROM f
    CROSS JOIN clock c
    WHERE f.is_earned
),
sales_daily AS (
    SELECT jsonb_agg(coalesce(x.iqd, 0) ORDER BY d.i) AS arr
    FROM days7 d
    LEFT JOIN (
        SELECT f.earned_local::date AS d, sum(f.price) AS iqd
        FROM f
        CROSS JOIN clock c
        WHERE f.is_earned AND f.earned_local >= c.today - interval '6 days'
        GROUP BY 1
    ) x ON x.d = d.d
),
-- Courier outcome of sale orders made in each 7-day window: delivered against
-- delivered plus refused at the door. The merchant dashboard's own rule.
delivery AS (
    SELECT jsonb_build_object(
        'delivered',     count(*) FILTER (WHERE t.cur AND t.status <> 'rejected'),
        'ended',         count(*) FILTER (WHERE t.cur),
        'prevDelivered', count(*) FILTER (WHERE NOT t.cur AND t.status <> 'rejected'),
        'prevEnded',     count(*) FILTER (WHERE NOT t.cur)
    ) AS obj
    FROM (
        SELECT f.status, f.created_local >= c.today - interval '6 days' AS cur
        FROM f
        CROSS JOIN clock c
        WHERE NOT f.is_return
          AND f.status IN ('delivered', 'completed', 'rejected')
          AND f.created_local >= c.today - interval '13 days'
    ) t
),
statuses AS (
    SELECT coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb) AS obj
    FROM (SELECT f.status, count(*) AS n FROM f WHERE f.in90 AND NOT f.is_return GROUP BY 1) s
),
shops AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenantId', s.tenant_id,
               'ordersAll', s.orders_all,
               'firstOrderAt', s.first_order_at,
               'orders90', s.orders90,
               'sales90', s.sales90,
               'daily7', s.daily7
           ) ORDER BY s.orders90 DESC, s.tenant_id), '[]'::jsonb) AS arr
    FROM (
        SELECT a.tenant_id,
               a.orders_all,
               a.first_order_at,
               coalesce(r.orders90, 0) AS orders90,
               coalesce(r.sales90, 0) AS sales90,
               coalesce(r.daily7, '[0,0,0,0,0,0,0]'::jsonb) AS daily7
        FROM alltime a
        LEFT JOIN (
        SELECT f.tenant_id,
               count(*) FILTER (WHERE f.in90) AS orders90,
               coalesce(sum(f.price) FILTER (WHERE f.earned90), 0) AS sales90,
               jsonb_build_array(
                   count(*) FILTER (WHERE f.created_local >= c.today - interval '6 days' AND f.created_local < c.today - interval '5 days'),
                   count(*) FILTER (WHERE f.created_local >= c.today - interval '5 days' AND f.created_local < c.today - interval '4 days'),
                   count(*) FILTER (WHERE f.created_local >= c.today - interval '4 days' AND f.created_local < c.today - interval '3 days'),
                   count(*) FILTER (WHERE f.created_local >= c.today - interval '3 days' AND f.created_local < c.today - interval '2 days'),
                   count(*) FILTER (WHERE f.created_local >= c.today - interval '2 days' AND f.created_local < c.today - interval '1 day'),
                   count(*) FILTER (WHERE f.created_local >= c.today - interval '1 day' AND f.created_local < c.today),
                   count(*) FILTER (WHERE f.created_local >= c.today)
               ) AS daily7
        FROM f
        CROSS JOIN clock c
        GROUP BY f.tenant_id
        ) r ON r.tenant_id = a.tenant_id
    ) s
),
governorates AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('code', g.code, 'orders', g.orders, 'sales', g.sales)
                              ORDER BY g.orders DESC, g.code), '[]'::jsonb) AS arr
    FROM (
        SELECT nullif(f.governorate_code, '') AS code,
               count(*) FILTER (WHERE f.in90) AS orders,
               coalesce(sum(f.price) FILTER (WHERE f.earned90), 0) AS sales
        FROM f
        WHERE nullif(f.governorate_code, '') IS NOT NULL AND (f.in90 OR f.earned90)
        GROUP BY 1
    ) g
),
-- Orders with no governorate code, by the city the customer typed: the
-- console reads the city with the same rule as the Merchants map, so
-- "بغداد" lands on Baghdad and the rest is "Unknown city". Every such
-- city, so nothing is left out of the map's totals.
uncoded AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('city', x.city, 'orders', x.orders, 'sales', x.sales)
                              ORDER BY x.orders DESC, x.city), '[]'::jsonb) AS arr
    FROM (
        SELECT coalesce(btrim(f.city), '') AS city,
               count(*) FILTER (WHERE f.in90) AS orders,
               coalesce(sum(f.price) FILTER (WHERE f.earned90), 0) AS sales
        FROM f
        WHERE nullif(f.governorate_code, '') IS NULL AND (f.in90 OR f.earned90)
        GROUP BY 1
    ) x
),
sources AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('source', x.source, 'sales', x.sales)
                              ORDER BY x.sales DESC, x.source), '[]'::jsonb) AS arr
    FROM (
        SELECT coalesce(nullif(f.source, ''), 'direct') AS source, sum(f.price) AS sales
        FROM f
        WHERE f.earned90
        GROUP BY 1
    ) x
),
hours AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('dow', x.dow, 'hour', x.hour, 'count', x.n)
                              ORDER BY x.dow, x.hour), '[]'::jsonb) AS arr
    FROM (
        SELECT extract(dow FROM f.created_local)::int AS dow,
               extract(hour FROM f.created_local)::int AS hour,
               count(*) AS n
        FROM f
        WHERE f.in90
        GROUP BY 1, 2
    ) x
)
SELECT jsonb_build_object(
    'today', (SELECT to_char(c.today, 'YYYY-MM-DD') FROM clock c),
    'orders', (SELECT obj FROM counts) || jsonb_build_object('daily7', (SELECT arr FROM orders_daily)),
    'sales', (SELECT obj FROM sales) || jsonb_build_object('daily7', (SELECT arr FROM sales_daily)),
    'delivery', (SELECT obj FROM delivery),
    'statuses90', (SELECT obj FROM statuses),
    'shops', (SELECT arr FROM shops),
    'governorates90', (SELECT arr FROM governorates),
    'uncodedPlaces90', (SELECT arr FROM uncoded),
    'sources90', (SELECT arr FROM sources),
    'hours90', (SELECT arr FROM hours)
);
$function$;
REVOKE ALL ON FUNCTION public.admin_dashboard_stats(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats(timestamptz) TO service_role;
