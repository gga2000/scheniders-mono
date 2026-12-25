-- How each product (and each size of it) is selling and how long it was really
-- on the shelf, for the Stock tab under Products: what sleeps, what runs out,
-- how many of each size to buy. No cost here, so any member may read it.
--
-- sold_*  = pieces of placed orders the shop accepted (confirmed onwards), by
--           the day they were placed, and pieces written off as sold by hand:
--           demand. get_product_sales counts only delivered money and stays the
--           source for sales figures.
-- shelf_* = days of the window it was there to sell. A size that ran out ten
--           days ago sold nothing since, and its rate must not drop for it.
--           Rebuilt backwards from today's stock through inventory_ledger. The
--           store may keep selling at zero: days at or below zero count up to
--           the last order that came in them.
CREATE INDEX IF NOT EXISTS idx_inventory_ledger_tenant_created
    ON public.inventory_ledger (tenant_id, created_at DESC);

-- The numbers themselves, with no question of who asks: for functions of the
-- database only. People read them through stock_pulse below.
CREATE OR REPLACE FUNCTION public.stock_pulse_rows(p_tenant_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, sold_30d bigint, sold_90d bigint, last_sold_at timestamptz,
               last_in_at timestamptz, shelf_30d numeric, shelf_90d numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_now   timestamptz := now();
    v_from  timestamptz := now() - interval '90 days';
BEGIN
    RETURN QUERY
    WITH items AS (
        -- One row per product, and one more per size it has.
        SELECT p.id AS pid, NULL::uuid AS vid, p.id AS item, p.created_at AS born,
               CASE WHEN s.n > 0 THEN s.available ELSE coalesce(p.stock_quantity, 0) - coalesce(p.reserved_quantity, 0) END AS available,
               coalesce(s.n, 0) > 0 AS has_sizes
          FROM public.products p
          LEFT JOIN LATERAL (
                SELECT count(*) AS n, sum(coalesce(v.stock_quantity, 0) - coalesce(v.reserved_quantity, 0))::integer AS available
                  FROM public.product_variants v
                 WHERE v.product_id = p.id AND v.tenant_id = p_tenant_id
          ) s ON true
         WHERE p.tenant_id = p_tenant_id
           AND NOT coalesce(p.is_supply, false)
           AND NOT coalesce(p.is_archived, false)
        UNION ALL
        SELECT v.product_id, v.id, v.id, coalesce(v.created_at, p.created_at),
               coalesce(v.stock_quantity, 0) - coalesce(v.reserved_quantity, 0), false
          FROM public.product_variants v
          JOIN public.products p ON p.id = v.product_id
         WHERE v.tenant_id = p_tenant_id
           AND p.tenant_id = p_tenant_id
           AND NOT coalesce(p.is_supply, false)
           AND NOT coalesce(p.is_archived, false)
    ), lines AS (
        SELECT lower(e->>'product_id') AS pref, lower(nullif(e->>'variant_id', '')) AS vref,
               greatest(coalesce((e->>'quantity')::numeric, 0), 0) AS qty, o.created_at AS placed
          FROM public.orders o
         CROSS JOIN LATERAL jsonb_array_elements(o.items) e
         WHERE o.tenant_id = p_tenant_id
           AND o.created_at >= v_now - interval '365 days'
           AND o.status IN ('confirmed', 'in_transit', 'delivered', 'completed')
           AND o.deleted_at IS NULL
           AND NOT coalesce(o.is_return, false)
           AND NOT coalesce(o.is_test, false)
           AND NOT coalesce(o.guide_practice, false)
           AND o.take_kind IS NULL
           AND jsonb_typeof(o.items) = 'array'
           AND jsonb_typeof(e) = 'object'
           -- An opened piece sells from its own pile, at its own price.
           AND NOT coalesce((e->>'is_open_box')::boolean, false)
    ), refs AS (
        SELECT l.pref AS ref, l.qty, l.placed FROM lines l WHERE l.qty > 0
        UNION ALL
        SELECT l.vref, l.qty, l.placed FROM lines l WHERE l.qty > 0 AND l.vref IS NOT NULL
        UNION ALL
        -- Sold outside Fermi and taken off the stock by hand.
        SELECT x.ref, -g.delta_stock, g.created_at
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         CROSS JOIN LATERAL (VALUES (coalesce(g.product_id, v.product_id)::text), (g.variant_id::text)) x(ref)
         WHERE g.tenant_id = p_tenant_id
           AND g.reason = 'manual:sold'
           AND g.delta_stock < 0
           AND g.created_at >= v_now - interval '365 days'
           AND x.ref IS NOT NULL
    ), sold AS (
        SELECT r.ref,
               coalesce(round(sum(r.qty) FILTER (WHERE r.placed >= v_now - interval '30 days')), 0)::bigint AS d30,
               coalesce(round(sum(r.qty) FILTER (WHERE r.placed >= v_from)), 0)::bigint AS d90,
               max(r.placed) AS last_at
          FROM refs r
         GROUP BY r.ref
    ), ledger AS (
        SELECT coalesce(g.product_id, v.product_id) AS pid, g.variant_id AS vid, g.created_at AS at, g.delta_stock - g.delta_reserved AS delta
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         WHERE g.tenant_id = p_tenant_id
           AND g.created_at >= v_from
           AND g.delta_stock <> g.delta_reserved
    ), moves AS (
        SELECT i.item, l.at, sum(l.delta)::integer AS delta
          FROM ledger l
          JOIN items i ON i.item = l.pid AND i.has_sizes = (l.vid IS NOT NULL)
         GROUP BY i.item, l.at
        UNION ALL
        SELECT l.vid, l.at, sum(l.delta)::integer
          FROM ledger l
          JOIN items i ON i.item = l.vid
         GROUP BY l.vid, l.at
    ), points AS (
        -- Every moment the stock moved or an order came, and where the window starts.
        SELECT x.item, x.at, sum(x.delta)::integer AS delta, bool_or(x.ordered) AS ordered
          FROM (
                SELECT m.item, m.at, m.delta, false AS ordered FROM moves m
                UNION ALL
                SELECT i.item, greatest(v_from, i.born), 0, false FROM items i
                UNION ALL
                SELECT i.item, r.placed, 0, true FROM refs r JOIN items i ON i.item::text = r.ref WHERE r.placed >= greatest(v_from, i.born)
               ) x
         GROUP BY x.item, x.at
    ), levels AS (
        -- Was there something free to sell from this moment until the next one?
        SELECT pt.item, pt.at, pt.ordered,
               lead(pt.at, 1, v_now) OVER (PARTITION BY pt.item ORDER BY pt.at) AS until,
               i.available - coalesce(sum(pt.delta) OVER (PARTITION BY pt.item ORDER BY pt.at DESC
                                        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) > 0 AS there
          FROM points pt
          JOIN items i ON i.item = pt.item
    ), runs AS (
        -- One number for each unbroken time with stock, or without.
        SELECT l.*, count(*) FILTER (WHERE l.there IS DISTINCT FROM l.before) OVER (PARTITION BY l.item ORDER BY l.at) AS run
          FROM (SELECT lv.*, lag(lv.there) OVER (PARTITION BY lv.item ORDER BY lv.at) AS before FROM levels lv) l
    ), sellable AS (
        SELECT r.item, r.at,
               CASE WHEN r.there THEN r.until
                    -- Without stock: for sale up to the last order. The one that took the last piece starts the run.
                    ELSE least(r.until, coalesce(max(r.at) FILTER (WHERE r.ordered) OVER (PARTITION BY r.item, r.run), r.at)) END AS until
          FROM runs r
    ), shelf AS (
        SELECT sl.item,
               sum(extract(epoch FROM greatest(sl.until - greatest(sl.at, v_now - interval '30 days'), interval '0')) / 86400) AS d30,
               sum(extract(epoch FROM greatest(sl.until - sl.at, interval '0')) / 86400) AS d90
          FROM sellable sl
         GROUP BY sl.item
    ), came AS MATERIALIZED (
        -- Read once: written inline, the whole ledger was read again for every row.
        SELECT coalesce(g.product_id, v.product_id) AS pid, g.variant_id AS vid, max(g.created_at) AS at
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         WHERE g.tenant_id = p_tenant_id AND g.reason = 'manual:received' AND g.delta_stock > 0
         GROUP BY 1, 2
    )
    SELECT i.pid, i.vid,
           coalesce(s.d30, 0), coalesce(s.d90, 0), s.last_at,
           (SELECT max(c.at) FROM came c WHERE c.pid = i.pid AND (i.vid IS NULL OR c.vid = i.vid)),
           round(coalesce(h.d30, 0), 1), round(coalesce(h.d90, 0), 1)
      FROM items i
      LEFT JOIN sold s ON s.ref = i.item::text
      LEFT JOIN shelf h ON h.item = i.item
     ORDER BY i.pid, i.vid NULLS FIRST;
END;
$function$;

REVOKE ALL ON FUNCTION public.stock_pulse_rows(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stock_pulse_rows(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.stock_pulse(p_tenant_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, sold_30d bigint, sold_90d bigint, last_sold_at timestamptz,
               last_in_at timestamptz, shelf_30d numeric, shelf_90d numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this tenant' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY SELECT * FROM public.stock_pulse_rows(p_tenant_id);
END;
$function$;

COMMENT ON FUNCTION public.stock_pulse(uuid) IS
    'Per product and per size: pieces ordered in 30 and 90 days, last sale, last arrival, and the days it was in stock.';
REVOKE ALL ON FUNCTION public.stock_pulse(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_pulse(uuid) TO authenticated, service_role;
