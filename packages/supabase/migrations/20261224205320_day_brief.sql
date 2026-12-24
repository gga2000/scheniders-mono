-- The day brief: the card a merchant sees on the first open of the day (24 Dec 2026).
--
-- day_brief_facts   what happened to a shop overnight and yesterday, and what
--                   waits for it now. No caller in it, so a phone alert can
--                   read the same facts later. Service role only.
-- get_day_brief     the same facts for a signed-in member, without the sales
--                   figure for whoever may not see money, and whether this
--                   person already had today's card on any device.
-- day_brief_seen    one row per person per shop: the last Baghdad day the card
--                   was shown to them.
--
-- The rules, all on Baghdad days:
--   night      orders made since midnight, up to 9 AM. Yesterday is the whole
--              day before, so no order is in both.
--   orders     what customers ordered: no returns, takes, tests, practice
--              orders or unfinished checkouts.
--   sales      delivered or completed, not a return, on the day it arrived
--              (the money rule of the Dashboard and Finances). Without delivery.
--   waiting, to_pack, returns_ready count exactly what their page lists:
--              Orders «جديد», the shipping desk (order-repository findConfirmed)
--              and the returns page's ready lane (lib/returns/lanes.ts).

CREATE TABLE IF NOT EXISTS public.day_brief_seen (
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    day date NOT NULL,
    PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS day_brief_seen_user_idx ON public.day_brief_seen (user_id);

ALTER TABLE public.day_brief_seen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS day_brief_seen_select ON public.day_brief_seen;
CREATE POLICY day_brief_seen_select ON public.day_brief_seen
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid())
           AND tenant_id IN (SELECT public.get_user_tenant_ids()));

-- Written only by mark_day_brief_seen, so the day is always the database's.
REVOKE ALL ON public.day_brief_seen FROM anon, authenticated;
GRANT SELECT ON public.day_brief_seen TO authenticated;

CREATE OR REPLACE FUNCTION public.day_brief_facts(p_tenant_id uuid, p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH clock AS (
        SELECT (p_now AT TIME ZONE 'Asia/Baghdad')::date AS today,
               EXTRACT(hour FROM p_now AT TIME ZONE 'Asia/Baghdad')::int AS hour_now
    ),
    edges AS (
        SELECT c.today, c.hour_now,
               (c.today - 1)::timestamp AT TIME ZONE 'Asia/Baghdad' AS yesterday_at,
               c.today::timestamp AT TIME ZONE 'Asia/Baghdad' AS today_at
        FROM clock c
    ),
    came AS (
        SELECT o.created_at >= e.today_at AS is_today,
               EXTRACT(hour FROM o.created_at AT TIME ZONE 'Asia/Baghdad')::int AS h,
               count(*)::int AS n
        FROM edges e
        JOIN public.orders o
          ON o.tenant_id = p_tenant_id
         AND o.is_archived = false
         AND o.created_at >= e.yesterday_at
         AND o.created_at <= p_now
        WHERE o.deleted_at IS NULL
          AND o.take_kind IS NULL
          AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.guide_practice, false)
        GROUP BY 1, 2
    ),
    arrived AS (
        SELECT count(*)::int AS delivered, COALESCE(sum(o.price), 0) AS sales
        FROM edges e
        JOIN public.orders o
          ON o.tenant_id = p_tenant_id
         AND o.status IN ('delivered', 'completed')
         AND COALESCE(o.delivered_at, o.completed_at) >= e.yesterday_at
         AND COALESCE(o.delivered_at, o.completed_at) < e.today_at
        WHERE o.deleted_at IS NULL
          AND o.is_archived = false
          AND o.take_kind IS NULL
          AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.guide_practice, false)
    ),
    open_work AS (
        SELECT count(*) FILTER (WHERE o.status = 'new' AND o.take_kind IS NULL)::int AS waiting,
               count(*) FILTER (WHERE o.status = 'confirmed' OR (o.status = 'return_pending' AND o.is_return))::int AS to_pack
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND o.status IN ('new', 'confirmed', 'return_pending')
          AND o.deleted_at IS NULL
          AND o.is_archived = false
    ),
    back AS (
        SELECT count(*)::int AS ready
        FROM public.prime_shipments s
        JOIN public.orders o ON o.id = s.order_id AND o.tenant_id = s.tenant_id
        WHERE s.tenant_id = p_tenant_id
          AND s.step_code = 'RTN_WITH_PICKUPAGENT'
          AND s.cancelled_at IS NULL
          AND s.shipment_status IS DISTINCT FROM 'CNCL'
          AND o.status IN ('confirmed', 'in_transit')
          AND o.deleted_at IS NULL
          -- Asked to go out again and Prime has not moved it since: not coming back.
          AND NOT (s.shipment_status IS NOT DISTINCT FROM 'FAILED_DELIVER_RETURNED_TO_SENDER'
                   AND s.resent_at IS NOT NULL
                   AND (s.status_changed_at IS NULL OR s.resent_at >= s.status_changed_at))
    )
    SELECT jsonb_build_object(
        'day', e.today,
        'hour', e.hour_now,
        'first_day', (SELECT (t.created_at AT TIME ZONE 'Asia/Baghdad')::date >= e.today
                      FROM public.tenants t WHERE t.id = p_tenant_id),
        'night', (SELECT jsonb_agg(COALESCE(c.n, 0) ORDER BY g.h)
                  FROM generate_series(0, LEAST(8, e.hour_now)) AS g(h)
                  LEFT JOIN came c ON c.is_today AND c.h = g.h),
        'yesterday', jsonb_build_object(
            'hours', (SELECT jsonb_agg(COALESCE(c.n, 0) ORDER BY g.h)
                      FROM generate_series(0, 23) AS g(h)
                      LEFT JOIN came c ON NOT c.is_today AND c.h = g.h),
            'delivered', a.delivered,
            'sales', a.sales),
        'waiting', w.waiting,
        'to_pack', w.to_pack,
        'returns_ready', b.ready)
    FROM edges e, arrived a, open_work w, back b;
$function$;

CREATE OR REPLACE FUNCTION public.get_day_brief(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_facts jsonb;
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: not a member of this store' USING ERRCODE = '42501';
    END IF;

    v_facts := public.day_brief_facts(p_tenant_id);
    IF NOT public.can_view_dashboard_money(p_tenant_id) THEN
        v_facts := jsonb_set(v_facts, '{yesterday,sales}', 'null'::jsonb);
    END IF;

    RETURN v_facts || jsonb_build_object('seen', EXISTS (
        SELECT 1 FROM public.day_brief_seen s
        WHERE s.tenant_id = p_tenant_id AND s.user_id = (SELECT auth.uid())
          AND s.day >= (v_facts->>'day')::date));
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_day_brief_seen(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: not a member of this store' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.day_brief_seen AS s (tenant_id, user_id, day)
    VALUES (p_tenant_id, (SELECT auth.uid()), (now() AT TIME ZONE 'Asia/Baghdad')::date)
    ON CONFLICT (tenant_id, user_id) DO UPDATE SET day = EXCLUDED.day WHERE s.day < EXCLUDED.day;
END;
$function$;

REVOKE ALL ON FUNCTION public.day_brief_facts(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.day_brief_facts(uuid, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.get_day_brief(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_day_brief(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.mark_day_brief_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_day_brief_seen(uuid) TO authenticated, service_role;
