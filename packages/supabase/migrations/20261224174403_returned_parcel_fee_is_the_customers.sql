-- Prime's fee on a returned parcel is the customer's (Ali, 24 Dec 2026): it is
-- no longer a cost of the shop. Another courier's fee stays as it was.
--
-- 1. trial_report_core: the net profit of the Finances page.
-- 2. offer_result_money: a parcel Prime brought back costs the offer nothing.
-- 3. price_test_report: nor does it cost the tested price.
--
-- No row is changed here; the grants stay as they are.

CREATE OR REPLACE FUNCTION public.trial_report_core(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _shop record;
    _from_day date;
    _to_day date;
    _starts timestamptz;
    _ends timestamptz;
    _fin jsonb;
    _plan public.plan_tier;
    _elapsed numeric;
BEGIN
    SELECT t.id, t.plan, t.created_at, t.trial_ends_at
      INTO _shop
      FROM public.tenants t
     WHERE t.id = p_tenant;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'no such shop' USING ERRCODE = 'P0002';
    END IF;

    -- The plan the first charge takes: the one picked for after the trial,
    -- as renew_subscription_core and billing_lock_snapshot read it.
    _plan := coalesce((SELECT coalesce(s.pending_plan, s.plan)
                         FROM public.subscriptions s
                        WHERE s.tenant_id = _shop.id), _shop.plan);
    -- The trial's real days so far, for its pace: from signup to now or to its
    -- end, at least one. Calendar days counted both partial end days whole.
    _elapsed := greatest(1, round(extract(epoch FROM least(now(), coalesce(_shop.trial_ends_at, now())) - _shop.created_at) / 86400, 2));
    _from_day := (_shop.created_at AT TIME ZONE 'Asia/Baghdad')::date;
    _to_day := greatest(_from_day, (least(now(), coalesce(_shop.trial_ends_at, now())) AT TIME ZONE 'Asia/Baghdad')::date);
    _starts := _from_day::timestamp AT TIME ZONE 'Asia/Baghdad';
    _ends := (_to_day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    _fin := public.finance_summary_core(_shop.id, _from_day, _to_day);

    RETURN jsonb_build_object(
        'from_day', _from_day,
        'to_day', _to_day,
        'days', ceil(_elapsed)::integer,
        'elapsed_days', _elapsed,
        'trial_ends_at', _shop.trial_ends_at,
        'ended', _shop.trial_ends_at IS NOT NULL AND _shop.trial_ends_at <= now(),
        'plan', _plan,
        -- The shop's real orders, by the same rule as admin_order_facts but
        -- without its demo-store wall: this is the shop's own report.
        'orders', (SELECT count(*)::integer FROM public.orders o
                    WHERE o.tenant_id = _shop.id
                      AND o.deleted_at IS NULL
                      AND o.status <> 'pending_checkout'
                      AND NOT coalesce(o.is_test, false)
                      AND NOT coalesce(o.guide_practice, false)
                      AND o.take_kind IS NULL
                      AND o.created_at >= _starts AND o.created_at < _ends),
        'delivered', coalesce((_fin->'sales'->>'orders')::integer, 0),
        'sales_iqd', coalesce((_fin->'sales'->>'revenue')::numeric, 0),
        'profit_iqd',
            coalesce((_fin->'sales'->>'revenue')::numeric, 0)
            - coalesce((_fin->'sales'->>'product_cost')::numeric, 0)
            - coalesce((_fin->'refunds'->>'amount')::numeric, 0)
            - coalesce((_fin->>'salaries_paid')::numeric, 0)
            - coalesce((_fin->'courier'->>'file_fee')::numeric, 0)
            - coalesce((_fin->'courier'->>'prime_fee')::numeric, 0)
            + coalesce((_fin->'courier'->>'customer_fee')::numeric, 0)
            - coalesce((_fin->'courier'->>'refund_trip_fee')::numeric, 0)
            - coalesce((SELECT sum((e->>'amount')::numeric)
                          FROM jsonb_array_elements(coalesce(_fin->'expenses', '[]'::jsonb)) e
                         WHERE e->>'category' IS DISTINCT FROM 'product_cost'), 0),
        'missing_cost_units', coalesce((_fin->'sales'->>'missing_cost_units')::integer, 0),
        'with_courier_iqd', coalesce((_fin->'cash'->'split'->>'unpaid')::numeric, 0),
        'with_courier_orders', coalesce((_fin->'cash'->'split'->>'unpaid_orders')::integer, 0),
        'shield_flagged', (SELECT count(*)::integer FROM public.orders o
                            WHERE o.tenant_id = _shop.id
                              AND o.deleted_at IS NULL
                              AND NOT coalesce(o.is_test, false)
                              AND (o.shield_snapshot->>'flagged')::boolean
                              AND (o.shield_snapshot->>'at')::timestamptz >= _starts
                              AND (o.shield_snapshot->>'at')::timestamptz < _ends),
        'whatsapp_utility', (SELECT count(*)::integer FROM public.whatsapp_message_charges c
                              WHERE c.tenant_id = _shop.id AND c.category = 'utility'
                                AND c.created_at >= _starts AND c.created_at < _ends),
        'whatsapp_marketing', (SELECT count(*)::integer FROM public.whatsapp_message_charges c
                                WHERE c.tenant_id = _shop.id AND c.category = 'marketing'
                                  AND c.created_at >= _starts AND c.created_at < _ends),
        'prices', (SELECT jsonb_build_object(
                              'plan_month_iqd', coalesce(public.subscription_price_iqd(_shop.id, _plan), 0),
                              'per_delivered_iqd', coalesce(pl.order_price_iqd, 0),
                              'whatsapp_utility_iqd', coalesce(pl.whatsapp_message_price_iqd, 0),
                              'whatsapp_marketing_iqd', coalesce(pl.whatsapp_marketing_price_iqd, 0))
                     FROM public.plan_limits pl
                    WHERE pl.plan = _plan)
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.offer_result_money(_tenant_id uuid, _from timestamptz, _to timestamptz, _order_ids uuid[] DEFAULT NULL)
RETURNS TABLE (order_id uuid, created_at timestamptz, from_store boolean, outcome text, total numeric, kept numeric, cost_missing boolean)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
SET plan_cache_mode = force_custom_plan
AS $function$
BEGIN
    RETURN QUERY
    WITH o AS (
        SELECT x.id, x.created_at, x.items, x.item_unit_costs, x.source,
               coalesce(x.price, 0) + coalesce(x.delivery_fee, 0) AS total,
               coalesce(x.delivery_fee, 0) AS delivery_fee,
               x.refunded_amount,
               x.status IN ('delivered', 'completed') AS paid,
               CASE
                   WHEN x.status IN ('delivered', 'completed') AND x.refund_status = 'refunded' THEN 'returned'
                   WHEN x.status IN ('delivered', 'completed') THEN 'delivered'
                   WHEN x.status IN ('rejected', 'return_pending', 'refund_delivered') THEN 'returned'
                   WHEN x.status IN ('cancelled', 'no_response') THEN 'cancelled'
                   ELSE 'open'
               END AS outcome
          FROM public.orders x
         WHERE x.tenant_id = _tenant_id
           AND x.created_at >= _from AND x.created_at < _to
           AND (_order_ids IS NULL OR x.id = ANY (_order_ids))
           AND x.deleted_at IS NULL
           AND x.status <> 'pending_checkout'
           AND x.take_kind IS NULL
           AND x.rejection_reason IS DISTINCT FROM 'duplicate_merged'
           AND NOT coalesce(x.is_test, false)
           AND NOT coalesce(x.is_return, false)
           AND NOT coalesce(x.is_replacement, false)
           AND NOT coalesce(x.guide_practice, false)
           AND (x.abandoned_cart_order_id IS NULL OR x.abandoned_cart_order_id = x.id)
    ),
    goods AS (
        SELECT o.id,
               sum(l.qty * coalesce(nullif(o.item_unit_costs[l.ord::int], 0), nullif(v.cost, 0), nullif(p.cost, 0))) AS cost,
               bool_or(l.qty > 0 AND coalesce(nullif(o.item_unit_costs[l.ord::int], 0), nullif(v.cost, 0), nullif(p.cost, 0)) IS NULL) AS missing
          FROM o
          CROSS JOIN LATERAL (
              SELECT it.item, it.ord,
                     CASE WHEN jsonb_typeof(it.item->'quantity') = 'number'
                          THEN greatest((it.item->>'quantity')::numeric, 0) ELSE 1 END AS qty
                FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END)
                     WITH ORDINALITY AS it(item, ord)
          ) l
          LEFT JOIN public.products p ON p.tenant_id = _tenant_id AND p.id::text = l.item->>'product_id'
          LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.id::text = l.item->>'variant_id'
         WHERE o.paid
         GROUP BY o.id
    ),
    parcel AS (
        SELECT ps.order_id AS id, sum(ps.shipment_charge) AS fee
          FROM public.prime_shipments ps
         WHERE ps.tenant_id = _tenant_id AND ps.cancelled_at IS NULL
           AND ps.order_id IN (SELECT o.id FROM o)
         GROUP BY ps.order_id
    ),
    filed AS (
        SELECT DISTINCT ON (i.order_id) i.order_id AS id, i.pdf_delivery_fee AS fee
          FROM public.delivery_import_items i
          JOIN public.delivery_imports di ON di.id = i.import_id
         WHERE di.tenant_id = _tenant_id AND di.status IN ('confirmed', 'completed')
           AND i.order_id IN (SELECT o.id FROM o)
           AND i.pdf_delivery_fee IS NOT NULL
         ORDER BY i.order_id, di.created_at DESC, i.id
    ),
    waived AS (
        SELECT oo.order_id AS id, sum(oo.saved_iqd) AS fee
          FROM public.order_offers oo
         WHERE oo.tenant_id = _tenant_id AND oo.kind = 'delivery'
           AND oo.order_id IN (SELECT o.id FROM o)
         GROUP BY oo.order_id
    ),
    charged AS (
        -- Charges are negative rows and give-backs positive ones; a delivery
        -- undone and redone adds "#n" to the reference.
        SELECT split_part(substr(wt.reference_id, 11), '#', 1) AS id, -sum(wt.amount_iqd) AS fee
          FROM public.wallet_transactions wt
         WHERE wt.tenant_id = _tenant_id
           AND wt.reference_id LIKE 'delivered:%'
           AND wt.created_at >= _from
         GROUP BY 1
    )
    SELECT o.id, o.created_at, coalesce(o.source = 'storefront', false), o.outcome, o.total,
           CASE
               WHEN o.paid AND NOT coalesce(g.missing, false) THEN
                   round(o.total - o.refunded_amount - coalesce(g.cost, 0)
                         - coalesce(pa.fee, f.fee, o.delivery_fee + coalesce(w.fee, 0))
                         - coalesce(c.fee, 0))
               WHEN NOT o.paid AND o.outcome = 'returned' THEN
                   -- Prime's fee on a parcel that came back is the customer's.
                   -round(CASE WHEN pa.id IS NULL THEN coalesce(f.fee, 0) ELSE 0 END + coalesce(c.fee, 0))
           END,
           o.paid AND coalesce(g.missing, false)
      FROM o
      LEFT JOIN goods g ON g.id = o.id
      LEFT JOIN parcel pa ON pa.id = o.id
      LEFT JOIN filed f ON f.id = o.id
      LEFT JOIN waived w ON w.id = o.id
      LEFT JOIN charged c ON c.id = o.id::text;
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
    v_prime boolean;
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

    -- Prime's fee on a parcel that came back is the customer's, not the shop's.
    v_prime := EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.tenant_id = t.tenant_id);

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
            CASE WHEN v_prime THEN 0 ELSE courier::integer END AS loss_if_refused,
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
