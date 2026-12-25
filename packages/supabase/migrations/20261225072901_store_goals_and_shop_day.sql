-- The shop's own daily goal, and the one small read behind everything that
-- celebrates the day (Home's goal band, "goal reached", "first order ever").
--
-- What counts as an order that came in today: created on this Baghdad day, not
-- archived or deleted, not an unfinished checkout, not a practice or test order,
-- not a return, a replacement or stock handed out in person. Home's "orders
-- today" also counts older orders scheduled for today, so the two can differ;
-- a goal is about orders that came in.

-- 1) The goal: one row for each shop. Members see it, the shop's managers set it.
CREATE TABLE IF NOT EXISTS public.store_goals (
    tenant_id    uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    daily_orders integer NOT NULL CHECK (daily_orders BETWEEN 1 AND 10000),
    created_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY store_goals_select ON public.store_goals
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

CREATE POLICY store_goals_insert ON public.store_goals
    FOR INSERT TO authenticated
    WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE POLICY store_goals_update ON public.store_goals
    FOR UPDATE TO authenticated
    USING (public.is_tenant_admin(tenant_id))
    WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE POLICY store_goals_delete ON public.store_goals
    FOR DELETE TO authenticated
    USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.store_goals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_goals TO authenticated;
GRANT ALL ON public.store_goals TO service_role;

-- 2) The day. SECURITY INVOKER: the caller's own row security applies as well.
CREATE OR REPLACE FUNCTION public.get_shop_day(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
    v_now    timestamp := now() AT TIME ZONE 'Asia/Baghdad';
    v_today  date := v_now::date;
    v_from   timestamptz := (v_today - 14)::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_until  timestamptz := (v_today + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_goal   integer;
    v_last   timestamptz;
    v_first  jsonb;
    v_result jsonb;
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: not a member of this store' USING ERRCODE = '42501';
    END IF;

    SELECT g.daily_orders INTO v_goal FROM public.store_goals g WHERE g.tenant_id = p_tenant_id;

    WITH came_in AS (
        SELECT o.created_at, (o.created_at AT TIME ZONE 'Asia/Baghdad') AS at_local
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND o.is_archived = false
          AND o.created_at >= v_from AND o.created_at < v_until
          AND o.deleted_at IS NULL
          AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_replacement, false)
          AND o.take_kind IS NULL
    ),
    today AS (
        SELECT c.created_at, EXTRACT(hour FROM c.at_local)::int AS hour,
               row_number() OVER (ORDER BY c.created_at) AS n
        FROM came_in c
        WHERE c.at_local::date = v_today
    )
    SELECT jsonb_build_object(
               'day', v_today,
               'goal', v_goal,
               'orders', (SELECT count(*) FROM today),
               'hours', (SELECT jsonb_agg(COALESCE(t.orders, 0) ORDER BY h.hour)
                           FROM generate_series(0, 23) AS h(hour)
                           LEFT JOIN (SELECT hour, count(*) AS orders FROM today GROUP BY hour) t USING (hour)),
               'before', (SELECT jsonb_agg(COALESCE(b.orders, 0) ORDER BY d.day)
                            FROM (SELECT v_today - back AS day FROM generate_series(1, 14) AS back) d
                            LEFT JOIN (SELECT at_local::date AS day, count(*) AS orders FROM came_in GROUP BY 1) b USING (day)),
               'reached_at', (SELECT created_at FROM today WHERE n = v_goal)
           ),
           (SELECT max(created_at) FROM came_in)
      INTO v_result, v_last;

    -- Quiet for longer than the two weeks above: one more look, along the index.
    IF v_last IS NULL THEN
        SELECT o.created_at INTO v_last
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id AND o.is_archived = false AND o.created_at < v_from
          AND o.deleted_at IS NULL AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false) AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_replacement, false) AND o.take_kind IS NULL
        ORDER BY o.created_at DESC
        LIMIT 1;
    END IF;

    -- The first order the shop ever had, while it is still news (two days).
    -- Archived orders count as older ones: a shop that tidied its list away is not new.
    IF NOT EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.tenant_id = p_tenant_id AND o.is_archived IN (true, false)
          AND o.created_at < now() - interval '48 hours'
          AND o.deleted_at IS NULL AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false) AND o.take_kind IS NULL
    ) THEN
        SELECT jsonb_build_object('id', o.id, 'order_id', o.order_id, 'customer', o.customer_name, 'city', o.city,
                                  'price', o.price, 'at', o.created_at)
          INTO v_first
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id AND o.is_archived = false
          AND o.created_at >= now() - interval '48 hours'
          AND o.deleted_at IS NULL AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false) AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_replacement, false) AND o.take_kind IS NULL
        ORDER BY o.created_at
        LIMIT 1;
    END IF;

    RETURN v_result || jsonb_build_object('last_order_at', v_last, 'first_order', v_first);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_shop_day(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_shop_day(uuid) TO authenticated;

COMMENT ON TABLE public.store_goals IS 'The daily orders goal a shop set for itself. One row per shop; no row = no goal.';
COMMENT ON FUNCTION public.get_shop_day(uuid) IS 'Today for one shop: its goal, orders so far by hour, the 14 days before (oldest first), when the goal was reached, the last order, and the first order ever while it is under two days old.';
