-- Money audit round 1: what a product sold (PG-2, PG-8).
--
-- 1. get_product_sales: a product's revenue is its share of what the customer
--    paid for the order, the rule of Finances' product list, so an order
--    discount is spread over its lines and the products add up to the sales.
--    It was quantity x unit price: on one shop 2.97 million over its sales. A
--    refund also counts on the day the money went back (refund_paid_at), as in
--    Finances, not on the day the parcel came back.
--    The share is taken over every line of the order, also one whose product
--    is not in the catalog (that part belongs to no product here).
-- 2. get_dashboard_metrics: "Top products" says units sold and revenue, so it
--    lists delivered and completed orders, not returns. It took every order
--    that was not cancelled or refused: new, on the road and refund rows too.
--    The city board still counts every order placed. Built from the live
--    body: each part must be found exactly once, or this migration fails.
--
-- No row changes. Rollback: get_product_sales from 20261030110000 with
-- "AND o.take_kind IS NULL" (20261104011510), and the three replacements below
-- the other way round.

CREATE OR REPLACE FUNCTION public.get_product_sales(p_tenant_id uuid)
RETURNS TABLE (
    product_id     uuid,
    units_sold     bigint,
    revenue        bigint,
    order_count    bigint,
    units_sold_30d bigint,
    revenue_30d    bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this tenant' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH counted AS (
        SELECT o.id,
               o.items,
               COALESCE(o.price, 0) AS order_price,
               COALESCE(o.is_return, false) AS is_return,
               CASE WHEN COALESCE(o.is_return, false)
                    THEN COALESCE(o.refund_paid_at, o.refunded_at, o.delivered_at, o.completed_at, o.created_at)
                    ELSE COALESCE(o.delivered_at, o.completed_at, o.created_at)
               END AS sold_at
          FROM public.orders o
         WHERE o.tenant_id = p_tenant_id
           AND o.deleted_at IS NULL
           AND NOT o.is_archived
           AND NOT COALESCE(o.is_test, false)
           AND o.take_kind IS NULL
           AND jsonb_typeof(o.items) = 'array'
           AND (   (NOT COALESCE(o.is_return, false) AND o.status IN ('completed', 'delivered'))
                OR (COALESCE(o.is_return, false) AND o.status = 'refund_delivered'))
    ), lines AS (
        SELECT c.id AS order_id,
               c.is_return,
               c.sold_at,
               c.order_price,
               e->>'product_id' AS product_ref,
               GREATEST(COALESCE((e->>'quantity')::numeric, 0), 0) AS qty,
               GREATEST(COALESCE((e->>'price')::numeric, 0), 0) AS unit_price
          FROM counted c
         CROSS JOIN LATERAL jsonb_array_elements(c.items) e
         WHERE jsonb_typeof(e) = 'object'
    ), valued AS (
        -- The line's share of the order's price, by line value (by quantity
        -- when no line has a price). A refund takes back what was paid back.
        SELECT l.order_id,
               l.is_return,
               l.sold_at,
               l.product_ref,
               CASE WHEN l.is_return THEN -l.qty ELSE l.qty END AS units,
               CASE WHEN l.is_return THEN -abs(l.order_price) ELSE l.order_price END
                 * CASE WHEN sum(l.qty * l.unit_price) OVER w > 0
                        THEN (l.qty * l.unit_price) / sum(l.qty * l.unit_price) OVER w
                        ELSE l.qty / sum(l.qty) OVER w
                   END AS amount
          FROM lines l
         WHERE l.qty > 0
        WINDOW w AS (PARTITION BY l.order_id)
    )
    SELECT p.id,
           round(sum(v.units))::bigint,
           round(sum(v.amount))::bigint,
           count(DISTINCT v.order_id) FILTER (WHERE NOT v.is_return),
           COALESCE(round(sum(v.units) FILTER (WHERE v.sold_at >= now() - interval '30 days')), 0)::bigint,
           COALESCE(round(sum(v.amount) FILTER (WHERE v.sold_at >= now() - interval '30 days')), 0)::bigint
      FROM valued v
      JOIN public.products p ON p.id::text = lower(v.product_ref) AND p.tenant_id = p_tenant_id
     GROUP BY p.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_product_sales(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_product_sales(uuid) TO authenticated, service_role;

DO $top$
DECLARE
    v_def text;
    v_cols_old constant text := 'o.is_replacement, (o.created_at';
    v_cols_new constant text := 'o.is_replacement, o.is_return, (o.created_at';
    v_cte_old constant text := '  prod_lines_weighted AS (';
    v_cte_new constant text := $q$  lb_sold AS (
    -- What was sold: delivered or completed, and not a return.
    SELECT * FROM ws WHERE status IN ('delivered', 'completed') AND NOT COALESCE(is_return, false)
  ),
  prod_lines_weighted AS ($q$;
    v_src_old constant text := $q$    FROM lb_src l
    CROSS JOIN LATERAL ($q$;
    v_src_new constant text := $q$    FROM lb_sold l
    CROSS JOIN LATERAL ($q$;
BEGIN
    v_def := pg_get_functiondef('public.get_dashboard_metrics(text,uuid)'::regprocedure);

    IF array_length(string_to_array(v_def, v_cols_old), 1) <> 2 THEN
        RAISE EXCEPTION 'top products: the order-set column list was not found exactly once';
    END IF;
    v_def := replace(v_def, v_cols_old, v_cols_new);

    IF array_length(string_to_array(v_def, v_cte_old), 1) <> 2 THEN
        RAISE EXCEPTION 'top products: the product lines part was not found exactly once';
    END IF;
    v_def := replace(v_def, v_cte_old, v_cte_new);

    IF array_length(string_to_array(v_def, v_src_old), 1) <> 2 THEN
        RAISE EXCEPTION 'top products: the product lines source was not found exactly once';
    END IF;
    v_def := replace(v_def, v_src_old, v_src_new);

    EXECUTE v_def;
END
$top$;
