-- Price tests: one product sold at two or more prices at the same time, each
-- storefront visitor kept on one price (sticky by visitor key), and a report
-- of profit per visitor for each price.
--
-- Three tables:
--   price_tests          the test: product, arms (id + price), running/stopped
--   price_test_visitors  who saw the product page during the test, and on
--                        which arm (written by the storefront, service role)
--   price_test_orders    which orders those visitors placed, and on which arm
--                        (written by the storefront, service role)
--
-- The arm a visitor gets is decided in code (@scheniders/shared price-test:
-- equal split by hash of test id + visitor key), so the page, the cart, the
-- checkout and the report all agree without a lookup.

CREATE TABLE public.price_tests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    name text NOT NULL,
    -- [{ "id": "a", "price": 34750 }, ...] — whole IQD, positive, ids unique.
    arms jsonb NOT NULL,
    status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'stopped')),
    -- What a refused parcel and a delivered parcel cost the shop in courier
    -- fees when the order has no courier charge of its own yet.
    courier_fee_iqd integer NOT NULL DEFAULT 5000 CHECK (courier_fee_iqd >= 0),
    started_at timestamptz NOT NULL DEFAULT now(),
    stopped_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT price_tests_arms_shape CHECK (
        jsonb_typeof(arms) = 'array' AND jsonb_array_length(arms) BETWEEN 2 AND 4
    ),
    CONSTRAINT price_tests_stopped_at CHECK ((status = 'stopped') = (stopped_at IS NOT NULL))
);

-- At most one running test per product: two would fight over its price.
CREATE UNIQUE INDEX price_tests_one_running_per_product
    ON public.price_tests (product_id) WHERE status = 'running';
CREATE INDEX price_tests_tenant_running ON public.price_tests (tenant_id) WHERE status = 'running';

CREATE TABLE public.price_test_visitors (
    test_id uuid NOT NULL REFERENCES public.price_tests(id) ON DELETE CASCADE,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    visitor_key text NOT NULL,
    arm_id text NOT NULL,
    first_seen_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (test_id, visitor_key)
);

CREATE TABLE public.price_test_orders (
    test_id uuid NOT NULL REFERENCES public.price_tests(id) ON DELETE CASCADE,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    visitor_key text NOT NULL,
    arm_id text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (test_id, order_id)
);
CREATE INDEX price_test_orders_order ON public.price_test_orders (order_id);

ALTER TABLE public.price_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_test_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_test_orders ENABLE ROW LEVEL SECURITY;

-- Members of the shop see its tests. Only the storefront (service role)
-- writes visitors and orders; tests are set up by staff for now, so no
-- member write policy exists.
CREATE POLICY "tenant_isolation_select" ON public.price_tests
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY "tenant_isolation_select" ON public.price_test_visitors
    FOR SELECT TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'system.financials.view'));
CREATE POLICY "tenant_isolation_select" ON public.price_test_orders
    FOR SELECT TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'system.financials.view'));

REVOKE ALL ON public.price_tests, public.price_test_visitors, public.price_test_orders FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.price_tests, public.price_test_visitors, public.price_test_orders FROM authenticated;
GRANT SELECT ON public.price_tests, public.price_test_visitors, public.price_test_orders TO authenticated;
GRANT ALL ON public.price_tests, public.price_test_visitors, public.price_test_orders TO service_role;

-- The report: visitors per arm, and one row per counted order with what it
-- earns if delivered, what it loses if refused at the door, and — for an
-- order still on its way — this shop's own odds of each, from its storefront
-- orders that finished. Money needs system.financials.view.
--
-- An order counts when its visitor saw the product page during the test (or
-- the order holds the product), it is not a test/deleted order, and it is not
-- an abandoned-cart row that the shopper later replaced with a real order.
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
    counted AS (
        SELECT
            tg.arm_id,
            o.id,
            o.status,
            o.created_at,
            coalesce(o.price, 0) + coalesce(o.delivery_fee, 0) AS collected,
            (
                SELECT coalesce(sum(
                    greatest(coalesce((li->>'quantity')::numeric, 1), 0) * coalesce(p.cost, 0)
                ), 0)
                FROM jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) li
                LEFT JOIN public.products p
                    ON p.id::text = li->>'product_id' AND p.tenant_id = t.tenant_id
                WHERE li ? 'product_id'
            ) AS goods_cost,
            coalesce(
                (SELECT max(ps.shipment_charge) FROM public.prime_shipments ps WHERE ps.order_id = o.id),
                t.courier_fee_iqd
            ) AS courier
        FROM tagged tg
        JOIN public.orders o ON o.id = tg.order_id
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
            round(collected - goods_cost - courier - 55)::integer AS profit_if_delivered,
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

REVOKE ALL ON FUNCTION public.price_test_report(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.price_test_report(uuid) TO authenticated, service_role;
