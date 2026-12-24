-- Money audit round 1 (PG-18): two small figures.
--
-- 1. refresh_tenant_public_stats: the storefront's "orders delivered" counted
--    `completed` only. A sale is delivered or completed, and not a return.
-- 2. price_test_report: the profit of a test order took 55 IQD off for every
--    shop. It now takes the fee the shop's plan charges (plan_order_fee).
--
-- No row changes here: tenant_public_stats follows at the refresh after a
-- shop's next order change. Rollback: the bodies from 20261122194222 and
-- 20261208091326.

CREATE OR REPLACE FUNCTION public.refresh_tenant_public_stats()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_now timestamptz := now();
begin
    -- 1. Shops whose orders changed since their counts were worked out are
    --    counted again; one with no counted order left loses its row.
    WITH changed AS (
        SELECT t.id AS tenant_id
          FROM public.tenants t
          LEFT JOIN public.tenant_public_stats s ON s.tenant_id = t.id
         WHERE EXISTS (SELECT 1
                         FROM public.orders o
                        WHERE o.tenant_id = t.id
                          AND o.updated_at >= coalesce(s.counts_refreshed_at - interval '1 hour', '-infinity'))
            -- A row never counted under this rule, or whose shop has no order
            -- left at all (orders removed outright leave no updated_at).
            OR (s.tenant_id IS NOT NULL
                AND (s.counts_refreshed_at IS NULL
                     OR NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.tenant_id = t.id)))
    ), counted AS (
        INSERT INTO public.tenant_public_stats AS s (
            tenant_id, completed_orders, customers,
            governorates_served, first_order_at, orders_7d, refreshed_at, counts_refreshed_at
        )
        SELECT
            o.tenant_id,
            count(*) FILTER (WHERE o.status IN ('delivered', 'completed') AND NOT coalesce(o.is_return, false)),
            count(DISTINCT public.normalize_phone(o.phone))
                FILTER (WHERE o.phone IS NOT NULL AND o.phone <> ''),
            count(DISTINCT coalesce(
                nullif(o.validated_governorate_code, ''),
                nullif(o.governorate_code, '')
            )) FILTER (
                WHERE coalesce(
                    nullif(o.validated_governorate_code, ''),
                    nullif(o.governorate_code, '')
                ) IS NOT NULL
            ),
            min(o.created_at),
            count(*) FILTER (
                WHERE o.created_at > v_now - interval '7 days'
                  AND o.status <> 'pending_checkout'
            ),
            v_now,
            v_now
        FROM public.orders o
        WHERE o.tenant_id IN (SELECT c.tenant_id FROM changed c)
            AND o.deleted_at IS NULL
            AND coalesce(o.is_test, false) = false
            AND o.take_kind IS NULL
        GROUP BY o.tenant_id
        ON CONFLICT (tenant_id) DO UPDATE SET
            completed_orders    = EXCLUDED.completed_orders,
            customers           = EXCLUDED.customers,
            governorates_served = EXCLUDED.governorates_served,
            first_order_at      = EXCLUDED.first_order_at,
            orders_7d           = EXCLUDED.orders_7d,
            refreshed_at        = EXCLUDED.refreshed_at,
            counts_refreshed_at = EXCLUDED.counts_refreshed_at
        RETURNING s.tenant_id
    )
    DELETE FROM public.tenant_public_stats s
     USING changed c
     WHERE s.tenant_id = c.tenant_id
       AND c.tenant_id NOT IN (SELECT k.tenant_id FROM counted k);

    -- 2. Every other shop: this week's orders, as orders age out of it.
    WITH week AS (
        SELECT o.tenant_id, count(*)::int AS n
          FROM public.orders o
         WHERE o.created_at > v_now - interval '7 days'
           AND o.status <> 'pending_checkout'
           AND o.deleted_at IS NULL
           AND coalesce(o.is_test, false) = false
           AND o.take_kind IS NULL
         GROUP BY o.tenant_id
    )
    UPDATE public.tenant_public_stats s
       SET orders_7d = coalesce(w.n, 0),
           refreshed_at = v_now
      FROM public.tenant_public_stats k
      LEFT JOIN week w ON w.tenant_id = k.tenant_id
     WHERE s.tenant_id = k.tenant_id
       AND s.refreshed_at < v_now;
end;
$function$;

REVOKE ALL ON FUNCTION public.refresh_tenant_public_stats() FROM PUBLIC, anon, authenticated;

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
    -- the product at its checkout price is not counted at all.
    lines AS (
        SELECT
            tg.arm_id,
            o.id AS order_id,
            sum(greatest(coalesce((li->>'quantity')::numeric, 1), 0) * coalesce((li->>'price')::numeric, 0)) AS revenue,
            sum(greatest(coalesce((li->>'quantity')::numeric, 1), 0)) AS qty
        FROM tagged tg
        JOIN public.orders o ON o.id = tg.order_id
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) li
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

REVOKE ALL ON FUNCTION public.price_test_report(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.price_test_report(uuid) TO authenticated, service_role;
