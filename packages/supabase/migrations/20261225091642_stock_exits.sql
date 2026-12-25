-- «وين راحت القطع»: every piece that left the shelf, by month, in one of six
-- plain reasons: sold, broken, taken (gift, staff, owner), opened as a tester,
-- missing in the count, or written out by hand for another reason.
-- The source is inventory_ledger, which every stock write goes through, so the
-- months always add up to what really left.

-- One row per ledger movement, already named. Internal: the two functions
-- below check the member and decide about cost.
CREATE OR REPLACE FUNCTION public.stock_exit_rows(p_tenant_id uuid, p_from timestamptz, p_to timestamptz)
 RETURNS TABLE(at timestamptz, kind text, product_id uuid, variant_id uuid, order_id uuid, pieces integer, who text, note text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH moved AS (
        SELECT g.created_at AS at, g.reason, g.order_id, g.variant_id,
               coalesce(g.product_id, v.product_id) AS product_id,
               -- A piece moved to the opened pile is still in the shop.
               -(g.delta_stock + g.delta_open_box) AS pieces
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         WHERE g.tenant_id = p_tenant_id
           AND g.created_at >= p_from AND g.created_at < p_to
           AND g.delta_stock + g.delta_open_box <> 0
    ), named AS (
        SELECT m.*,
               CASE
                   WHEN m.reason LIKE 'trigger:FULFILLED:%' OR m.reason LIKE 'trigger:OPEN_BOX:%'
                       THEN CASE WHEN o.take_kind IS NULL THEN 'sold' ELSE 'taken' END
                   WHEN m.reason LIKE 'after_sale:%' OR m.reason = 'manual:sold' THEN 'sold'
                   WHEN m.reason IN ('manual:damaged', 'return:write_off', 'undo_return:return:write_off') THEN 'broken'
                   WHEN m.reason = 'till_tester:open' THEN 'tester'
                   WHEN m.reason IN ('manual:count', 'till:count', 'manual:open_box_count') THEN 'count'
                   WHEN m.reason IN ('manual:other', 'manual:adjusted') AND m.pieces > 0 THEN 'other'
               END AS kind,
               o.taken_by
          FROM moved m
          LEFT JOIN public.orders o ON o.id = m.order_id
    ), written_off AS (
        -- A sold piece that came back broken after the sale (refund, swap) moves
        -- no stock, so the ledger has no row for it: it was not sold, it broke.
        SELECT s.received_at AS at, k.kind, coalesce(s.product_id, v.product_id) AS product_id, s.variant_id, s.order_id,
               CASE k.kind WHEN 'sold' THEN -s.qty ELSE s.qty END AS pieces, s.received_by, s.inspected_note
          FROM public.after_sale_items s
          LEFT JOIN public.product_variants v ON v.id = s.variant_id
         CROSS JOIN (VALUES ('sold'), ('broken')) k(kind)
         WHERE s.tenant_id = p_tenant_id
           AND s.disposition = 'write_off'
           AND s.received_at >= p_from AND s.received_at < p_to
    ), everything AS (
        SELECT n.at, n.kind, n.product_id, n.variant_id, n.order_id, n.pieces,
               coalesce(n.taken_by, h.who, t.who, r.changed_by) AS who, h.notes AS note
          FROM named n
          -- The stock history and the tester are written in the same transaction,
          -- so they carry the same moment.
          LEFT JOIN LATERAL (
                SELECT nullif(btrim(i.notes), '') AS notes, u.display_name AS who
                  FROM public.inventory_history i
                  LEFT JOIN public.user_profiles u ON u.id::text = i.changed_by
                 WHERE n.kind IN ('broken', 'count', 'other')
                   AND i.product_id = n.product_id AND i.tenant_id = p_tenant_id
                   AND i.created_at = n.at AND i.quantity_change = -n.pieces
                 LIMIT 1
          ) h ON true
          LEFT JOIN LATERAL (
                SELECT u.display_name AS who
                  FROM public.till_testers x
                  LEFT JOIN public.user_profiles u ON u.id = x.opened_by
                 WHERE n.kind = 'tester'
                   AND x.tenant_id = p_tenant_id AND x.product_id = n.product_id
                   AND x.variant_id IS NOT DISTINCT FROM n.variant_id AND x.opened_at = n.at
                 LIMIT 1
          ) t ON true
          LEFT JOIN LATERAL (
                SELECT x.changed_by
                  FROM public.order_status_history x
                 WHERE n.kind = 'broken' AND n.order_id IS NOT NULL
                   AND x.order_id = n.order_id AND x.changed_at = n.at AND x.to_status = 'rejected'
                 -- The status trigger may add its own unnamed row; process_return's carries the reason.
                 ORDER BY (x.notes IS NOT NULL) DESC
                 LIMIT 1
          ) r ON true
         WHERE n.kind IS NOT NULL
        UNION ALL
        SELECT w.at, w.kind, w.product_id, w.variant_id, w.order_id, w.pieces, w.received_by, nullif(btrim(w.inspected_note), '')
          FROM written_off w
    )
    SELECT e.at, e.kind, e.product_id, e.variant_id, e.order_id, e.pieces::integer, e.who, e.note
      FROM everything e
      JOIN public.products p ON p.id = e.product_id AND p.tenant_id = p_tenant_id
     WHERE NOT coalesce(p.is_supply, false);
$function$;
REVOKE ALL ON FUNCTION public.stock_exit_rows(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stock_exit_rows(uuid, timestamptz, timestamptz) TO service_role;

-- The bars. A count is settled per item over the month: three missing on
-- Monday and found on Thursday is nothing missing.
CREATE OR REPLACE FUNCTION public.stock_exit_months(p_tenant_id uuid, p_months integer DEFAULT 6)
 RETURNS TABLE(month date, kind text, pieces bigint, cost numeric, pieces_without_cost bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_cost boolean;
    v_this date := date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad')::date;
    v_from date;
BEGIN
    IF NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'not allowed to see where stock went' USING ERRCODE = '42501';
    END IF;
    IF p_months IS NULL OR p_months < 1 OR p_months > 12 THEN
        RAISE EXCEPTION 'months must be 1 to 12' USING ERRCODE = '22023';
    END IF;
    v_cost := public.can_see_product_cost(p_tenant_id);
    v_from := (v_this - make_interval(months => p_months - 1))::date;

    RETURN QUERY
    WITH items AS (
        SELECT date_trunc('month', r.at AT TIME ZONE 'Asia/Baghdad')::date AS m, r.kind AS k, r.product_id AS pid, r.variant_id AS vid,
               sum(r.pieces) AS n
          FROM public.stock_exit_rows(p_tenant_id, v_from::timestamp AT TIME ZONE 'Asia/Baghdad', now() + interval '1 minute') r
         GROUP BY 1, 2, 3, 4
    ), settled AS (
        SELECT i.m, CASE WHEN i.k <> 'count' THEN i.k WHEN i.n > 0 THEN 'missing' ELSE 'found' END AS k,
               CASE WHEN i.k = 'count' THEN abs(i.n) ELSE i.n END AS n,
               coalesce(nullif(v.cost, 0), nullif(p.cost, 0)) AS unit
          FROM items i
          JOIN public.products p ON p.id = i.pid
          LEFT JOIN public.product_variants v ON v.id = i.vid
         WHERE i.n <> 0
    )
    SELECT s.m, s.k, sum(s.n)::bigint,
           CASE WHEN v_cost THEN coalesce(round(sum(s.n * s.unit)), 0) END,
           CASE WHEN v_cost THEN coalesce(sum(s.n) FILTER (WHERE s.unit IS NULL), 0)::bigint END
      FROM settled s
     GROUP BY s.m, s.k
     ORDER BY s.m, s.k;
END;
$function$;
REVOKE ALL ON FUNCTION public.stock_exit_months(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_exit_months(uuid, integer) TO authenticated, service_role;

-- The pieces of one month that were not sold: which, why, what they cost, who
-- wrote it. Adds up to that month's bar.
CREATE OR REPLACE FUNCTION public.stock_exit_lines(p_tenant_id uuid, p_month date)
 RETURNS TABLE(at timestamptz, kind text, product_id uuid, product_name text, image_url text, variant_name text,
               pieces bigint, cost numeric, who text, note text, order_ref text, take_kind text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_cost  boolean;
    v_month date := date_trunc('month', p_month)::date;
BEGIN
    IF NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'not allowed to see where stock went' USING ERRCODE = '42501';
    END IF;
    IF p_month IS NULL THEN
        RAISE EXCEPTION 'which month' USING ERRCODE = '22023';
    END IF;
    v_cost := public.can_see_product_cost(p_tenant_id);

    RETURN QUERY
    WITH rows AS (
        SELECT r.*,
               -- Everything else is a line of its own; a count is settled per item,
               -- an order that came back takes its own pieces off.
               CASE WHEN r.kind = 'count' THEN 'count'
                    WHEN r.order_id IS NOT NULL THEN r.order_id::text
                    ELSE r.at::text END AS grp
          FROM public.stock_exit_rows(p_tenant_id, v_month::timestamp AT TIME ZONE 'Asia/Baghdad',
                                      (v_month + interval '1 month')::timestamp AT TIME ZONE 'Asia/Baghdad') r
         WHERE r.kind <> 'sold'
    ), lines AS (
        SELECT max(w.at) AS at, w.kind, w.product_id, w.variant_id, w.order_id, sum(w.pieces) AS n,
               (array_agg(w.who ORDER BY w.at DESC) FILTER (WHERE w.who IS NOT NULL))[1] AS who,
               (array_agg(w.note ORDER BY w.at DESC) FILTER (WHERE w.note IS NOT NULL))[1] AS note
          FROM rows w
         GROUP BY w.grp, w.kind, w.product_id, w.variant_id, w.order_id
        HAVING sum(w.pieces) <> 0
    )
    SELECT l.at,
           CASE WHEN l.kind <> 'count' THEN l.kind WHEN l.n > 0 THEN 'missing' ELSE 'found' END,
           p.id, p.name, p.image_url, v.name,
           CASE WHEN l.kind = 'count' THEN abs(l.n) ELSE l.n END::bigint,
           CASE WHEN v_cost THEN round(CASE WHEN l.kind = 'count' THEN abs(l.n) ELSE l.n END * coalesce(nullif(v.cost, 0), nullif(p.cost, 0))) END,
           l.who, l.note, o.order_id, o.take_kind
      FROM lines l
      JOIN public.products p ON p.id = l.product_id
      LEFT JOIN public.product_variants v ON v.id = l.variant_id
      LEFT JOIN public.orders o ON o.id = l.order_id AND o.tenant_id = p_tenant_id
     ORDER BY l.at DESC, p.name
     LIMIT 500;
END;
$function$;
REVOKE ALL ON FUNCTION public.stock_exit_lines(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_exit_lines(uuid, date) TO authenticated, service_role;
