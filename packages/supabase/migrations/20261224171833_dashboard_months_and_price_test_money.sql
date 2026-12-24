-- Money audit round 2, numbers.
--
-- 1. get_dashboard_monthly_sales: test orders and stock taken by hand are not
--    sales, the rule get_dashboard_metrics already has.
-- 2. price_test_report: an order's discount comes off the test product too, so
--    a test run beside a code or an offer cannot name the wrong winner.
--
-- No row is changed here. Both keep their plan lock.

CREATE OR REPLACE FUNCTION public.get_dashboard_monthly_sales(p_tenant_id uuid, p_months integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_months        integer := LEAST(GREATEST(COALESCE(p_months, 24), 1), 36);
  v_can_see_money boolean;
  v_last_month    timestamp := date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad');
  v_first_month   timestamp;
  v_from          timestamptz;
  v_result        jsonb;
BEGIN
  -- The tool is locked on the server too (plan_server_lock).
  PERFORM public.require_plan_feature(p_tenant_id, 'analytics.pro');
  v_can_see_money := EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'super_admin')
  );
  v_first_month := v_last_month - make_interval(months => v_months - 1);
  v_from := v_first_month AT TIME ZONE 'Asia/Baghdad';

  WITH
  base AS (
    SELECT o.status, o.price,
           o.created_at AT TIME ZONE 'Asia/Baghdad' AS c_local,
           COALESCE(o.delivered_at, o.completed_at) AT TIME ZONE 'Asia/Baghdad' AS r_local
    FROM public.orders o
    WHERE o.tenant_id = p_tenant_id
      AND o.is_archived = false
      AND o.deleted_at IS NULL
      AND o.take_kind IS NULL
      AND NOT COALESCE(o.is_test, false)
      AND o.status <> 'pending_checkout'
      AND (o.created_at >= v_from OR o.delivered_at >= v_from OR o.completed_at >= v_from)
  ),
  months AS (
    SELECT generate_series(v_first_month, v_last_month, interval '1 month') AS m
  ),
  created AS (
    SELECT date_trunc('month', c_local) AS m, count(*)::int AS n
    FROM base WHERE c_local >= v_first_month
    GROUP BY 1
  ),
  realized AS (
    SELECT date_trunc('month', r_local) AS m, COALESCE(sum(price), 0)::bigint AS iqd
    FROM base
    WHERE status IN ('delivered', 'completed') AND r_local >= v_first_month
    GROUP BY 1
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'month',   to_char(months.m, 'YYYY-MM'),
           'orders',  COALESCE(created.n, 0),
           'revenue', CASE WHEN v_can_see_money THEN COALESCE(realized.iqd, 0) END
         ) ORDER BY months.m), '[]'::jsonb)
    INTO v_result
  FROM months
  LEFT JOIN created  ON created.m  = months.m
  LEFT JOIN realized ON realized.m = months.m;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.price_test_report(p_test_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    t public.price_tests%ROWTYPE;
    v_ship_rate numeric;
    v_deliver_rate numeric;
    v_order_fee integer;
    v_result jsonb;
BEGIN
    SELECT * INTO t FROM public.price_tests WHERE id = p_test_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'price test not found' USING ERRCODE = 'P0002';
    END IF;
    -- Shop members need the money permission. The storefront's service role
    -- and a direct database session (staff checks) may read any test.
    IF session_user <> 'postgres'
       AND coalesce(auth.role(), '') <> 'service_role'
       AND NOT public.has_tenant_permission(t.tenant_id, 'system.financials.view') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    -- The tool is locked on the server too (plan_tools_server_lock).
    PERFORM public.require_plan_feature(t.tenant_id, 'price.tests');

    -- Fermi's fee on a delivered order, on the plan the shop pays now.
    SELECT coalesce(public.plan_order_fee(te.id, te.plan), 0)
      INTO v_order_fee
      FROM public.tenants te
     WHERE te.id = t.tenant_id;

    -- The shop's own odds, from storefront orders 7 to 90 days old (old
    -- enough to have finished): how many open orders ship, and how many
    -- shipped parcels are delivered rather than refused.
    WITH done AS (
        SELECT o.status
        FROM public.orders o
        WHERE o.tenant_id = t.tenant_id
          AND o.source = 'storefront'
          AND o.deleted_at IS NULL
          AND coalesce(o.is_test, false) = false
          AND o.status <> 'pending_checkout'
          AND o.created_at BETWEEN now() - interval '90 days' AND now() - interval '7 days'
    )
    SELECT
        coalesce(
            count(*) FILTER (WHERE status IN ('delivered', 'completed', 'rejected', 'refund_delivered', 'return_pending', 'in_transit'))::numeric
            / nullif(count(*) FILTER (WHERE status IN ('delivered', 'completed', 'rejected', 'refund_delivered', 'return_pending', 'in_transit', 'cancelled', 'no_response')), 0),
            0.7),
        coalesce(
            count(*) FILTER (WHERE status IN ('delivered', 'completed'))::numeric
            / nullif(count(*) FILTER (WHERE status IN ('delivered', 'completed', 'rejected', 'refund_delivered', 'return_pending')), 0),
            0.9)
    INTO v_ship_rate, v_deliver_rate
    FROM done;

    WITH arms AS (
        SELECT a->>'id' AS arm_id, (a->>'price')::integer AS price
        FROM jsonb_array_elements(t.arms) a
    ),
    visitors AS (
        SELECT arm_id, count(*) AS n
        FROM public.price_test_visitors
        WHERE test_id = t.id
        GROUP BY arm_id
    ),
    tagged AS (
        SELECT DISTINCT ON (pto.order_id) pto.order_id, pto.arm_id
        FROM public.price_test_orders pto
        WHERE pto.test_id = t.id
        ORDER BY pto.order_id, pto.created_at
    ),
    -- Only the test product's own lines count: what it sold for, what it
    -- cost, and the parcel's courier and Fermi fee. Other perfumes in the same
    -- order, and lines added after the order (post-purchase deals), are left
    -- out: they do not depend on the test price. An order that does not hold
    -- the product at its checkout price is not counted at all. A code or an
    -- offer on the order comes off its lines by their share, as in
    -- get_product_sales: the line earned what the customer paid for it.
    lines AS (
        SELECT
            tg.arm_id,
            o.id AS order_id,
            sum(greatest(coalesce((li->>'quantity')::numeric, 1), 0) * coalesce((li->>'price')::numeric, 0))
                * coalesce(max(o.price) / nullif(max(whole.products), 0), 1) AS revenue,
            sum(greatest(coalesce((li->>'quantity')::numeric, 1), 0)) AS qty
        FROM tagged tg
        JOIN public.orders o ON o.id = tg.order_id
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) li
        CROSS JOIN LATERAL (
            SELECT sum(greatest(coalesce((x->>'quantity')::numeric, 1), 0) * coalesce((x->>'price')::numeric, 0)) AS products
            FROM jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) x
        ) whole
        WHERE li->>'product_id' = t.product_id::text
          AND NOT (li ? 'added_after_order')
        GROUP BY tg.arm_id, o.id
    ),
    counted AS (
        SELECT
            l.arm_id,
            o.id,
            o.status,
            o.created_at,
            l.revenue + coalesce(o.delivery_fee, 0) AS collected,
            l.qty * coalesce(p.cost, 0) AS goods_cost,
            coalesce(
                (SELECT max(ps.shipment_charge) FROM public.prime_shipments ps WHERE ps.order_id = o.id),
                t.courier_fee_iqd
            ) AS courier
        FROM lines l
        JOIN public.orders o ON o.id = l.order_id
        LEFT JOIN public.products p ON p.id = t.product_id AND p.tenant_id = t.tenant_id
        WHERE o.tenant_id = t.tenant_id
          AND o.deleted_at IS NULL
          AND coalesce(o.is_test, false) = false
          AND o.status <> 'pending_checkout'
          AND NOT (o.abandoned_cart_order_id IS NOT NULL AND o.abandoned_cart_order_id <> o.id)
    ),
    order_rows AS (
        SELECT
            arm_id,
            CASE
                WHEN status IN ('delivered', 'completed') THEN 'delivered'
                WHEN status IN ('rejected', 'refund_delivered', 'return_pending') THEN 'refused'
                WHEN status IN ('cancelled', 'no_response') THEN 'cancelled'
                WHEN status = 'in_transit' THEN 'shipped'
                ELSE 'open'
            END AS outcome,
            round(collected - goods_cost - courier - v_order_fee)::integer AS profit_if_delivered,
            courier::integer AS loss_if_refused,
            created_at
        FROM counted
    )
    SELECT jsonb_build_object(
        'test', jsonb_build_object(
            'id', t.id,
            'name', t.name,
            'product_id', t.product_id,
            'status', t.status,
            'started_at', t.started_at,
            'stopped_at', t.stopped_at,
            'courier_fee_iqd', t.courier_fee_iqd
        ),
        'odds', jsonb_build_object('ship', round(v_ship_rate, 4), 'deliver', round(v_deliver_rate, 4)),
        'arms', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'id', a.arm_id,
                'price', a.price,
                'visitors', coalesce(v.n, 0)
            ) ORDER BY a.price DESC), '[]'::jsonb)
            FROM arms a LEFT JOIN visitors v ON v.arm_id = a.arm_id
        ),
        'orders', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'arm_id', r.arm_id,
                'outcome', r.outcome,
                'profit_if_delivered', r.profit_if_delivered,
                'loss_if_refused', r.loss_if_refused,
                'created_at', r.created_at
            ) ORDER BY r.created_at), '[]'::jsonb)
            FROM order_rows r
        )
    ) INTO v_result;

    RETURN v_result;
END;
$$;

-- Same callers as before.
REVOKE ALL ON FUNCTION public.get_dashboard_monthly_sales(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_monthly_sales(uuid, integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.price_test_report(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.price_test_report(uuid) TO authenticated, service_role;
