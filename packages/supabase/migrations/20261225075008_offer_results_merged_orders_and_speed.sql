-- Offer results (/offers/results): right with merged orders, fast for a big shop.
--
-- 1. offer_result_money: the products are matched once for all the lines, not
--    once per line. A made-up shop with 2,000 products and 100,000 orders in the
--    year went from 6.5 s to 2.4 s. Every figure is the same.
-- 2. offer_result_refs: the same, and a merged order's offers and codes count
--    on the order it was merged into. The merge adds its price there, so that
--    order read as one "without an offer" and the offer lost its sale. The
--    codes page already counts them this way (offer_code_orders).
--
-- Both keep their arguments and grants; no row is changed.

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
    lines AS MATERIALIZED (
        -- The sold lines first, then the products once for all of them. Matched
        -- order by order, every line read the shop's whole product list again.
        SELECT o.id, it.item->>'product_id' AS product_id, it.item->>'variant_id' AS variant_id,
               nullif(o.item_unit_costs[it.ord::int], 0) AS frozen_cost,
               CASE WHEN jsonb_typeof(it.item->'quantity') = 'number'
                    THEN greatest((it.item->>'quantity')::numeric, 0) ELSE 1 END AS qty
          FROM o
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END)
               WITH ORDINALITY AS it(item, ord)
         WHERE o.paid
    ),
    goods AS (
        SELECT l.id,
               sum(l.qty * coalesce(l.frozen_cost, nullif(v.cost, 0), nullif(p.cost, 0))) AS cost,
               bool_or(l.qty > 0 AND coalesce(l.frozen_cost, nullif(v.cost, 0), nullif(p.cost, 0)) IS NULL) AS missing
          FROM lines l
          LEFT JOIN public.products p ON p.tenant_id = _tenant_id AND p.id::text = l.product_id
          LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.id::text = l.variant_id
         GROUP BY l.id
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
    ),
    partner AS (
        -- What a creator or partner earned on a delivered order.
        SELECT co.order_id AS id, co.commission AS fee
          FROM public.offer_code_orders(_tenant_id) co
         WHERE co.partner_id IS NOT NULL AND co.outcome = 'delivered'
           -- Reads every code use the shop ever had: not for a shop with no partner.
           AND EXISTS (SELECT 1 FROM public.offer_partners op WHERE op.tenant_id = _tenant_id)
    )
    SELECT o.id, o.created_at, coalesce(o.source = 'storefront', false), o.outcome, o.total,
           CASE
               WHEN o.paid AND NOT coalesce(g.missing, false) THEN
                   round(o.total - o.refunded_amount - coalesce(g.cost, 0)
                         - coalesce(pa.fee, f.fee, o.delivery_fee + coalesce(w.fee, 0))
                         - coalesce(c.fee, 0) - coalesce(pc.fee, 0))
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
      LEFT JOIN charged c ON c.id = o.id::text
      LEFT JOIN partner pc ON pc.id = o.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.offer_result_refs(_tenant_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE (order_id uuid, kind text, ref_id text, name text, saved numeric, piece_kept numeric, piece_cost_missing boolean)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
SET plan_cache_mode = force_custom_plan
AS $function$
BEGIN
    RETURN QUERY
    WITH RECURSIVE o AS MATERIALIZED (
        SELECT x.id, x.items, x.item_unit_costs, x.deleted_at, x.discount_amount
          FROM public.orders x
         WHERE x.tenant_id = _tenant_id AND x.created_at >= _from AND x.created_at < _to
    ),
    merged AS (
        -- Every order merged into one of the period's, however many steps back.
        -- One taken out of its merge again is an order of its own: it stops here.
        SELECT o.id AS at_id, a.id, a.discount_amount, 1 AS hops
          FROM o
          JOIN public.order_merge_log l ON l.keep_order_id = o.id AND l.tenant_id = _tenant_id AND l.undone_at IS NULL
          JOIN public.orders a ON a.id = l.archive_order_id AND a.tenant_id = _tenant_id AND a.rejection_reason = 'duplicate_merged'
        UNION ALL
        SELECT m.at_id, a.id, a.discount_amount, m.hops + 1
          FROM merged m
          JOIN public.order_merge_log l ON l.keep_order_id = m.id AND l.tenant_id = _tenant_id AND l.undone_at IS NULL
          JOIN public.orders a ON a.id = l.archive_order_id AND a.tenant_id = _tenant_id AND a.rejection_reason = 'duplicate_merged'
         WHERE m.hops < 20
    ),
    marked AS MATERIALIZED (
        -- The order that counts (at_id) and the order whose marks it carries.
        SELECT o.id AS at_id, o.id, o.discount_amount FROM o
        UNION ALL
        SELECT DISTINCT m.at_id, m.id, m.discount_amount FROM merged m
    ),
    pieces AS MATERIALIZED (
        SELECT o.id, it.item->'offer'->>'source' AS source, it.item->'offer'->>'id' AS offer_id, it.item->'offer'->>'name' AS offer_name,
               it.item->>'product_id' AS product_id, it.item->>'variant_id' AS variant_id,
               nullif(o.item_unit_costs[it.ord::int], 0) AS frozen_cost,
               CASE WHEN jsonb_typeof(it.item->'quantity') = 'number'
                    THEN greatest((it.item->>'quantity')::numeric, 0) ELSE 1 END AS qty,
               CASE WHEN jsonb_typeof(it.item->'price') = 'number'
                    THEN (it.item->>'price')::numeric ELSE 0 END AS price
          FROM o
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END)
               WITH ORDINALITY AS it(item, ord)
         WHERE o.deleted_at IS NULL
           AND o.items @> '[{"offer": {}}]'
           AND it.item->'offer'->>'source' IN ('deal', 'bump')
           AND it.item->'offer'->>'id' IS NOT NULL
    )
    SELECT k.at_id, 'offer', oo.offer_id::text, max(f.name), sum(oo.saved_iqd)::numeric, NULL::numeric, false
      FROM public.order_offers oo
      JOIN marked k ON k.id = oo.order_id
      LEFT JOIN public.offers f ON f.id = oo.offer_id AND f.tenant_id = _tenant_id
     WHERE oo.tenant_id = _tenant_id
     GROUP BY k.at_id, oo.offer_id
    UNION ALL
    SELECT k.at_id, 'code', r.code_lower, upper(r.code_lower),
           sum(coalesce(r.saved_iqd, k.discount_amount, 0))::numeric, NULL::numeric, false
      FROM public.coupon_redemptions r
      JOIN marked k ON k.id = r.order_id
     WHERE r.tenant_id = _tenant_id
     GROUP BY k.at_id, r.code_lower
    UNION ALL
    -- An add-on is a line of the order, so a merge already moved it.
    SELECT e.id, e.source, e.offer_id, max(e.offer_name), NULL::numeric,
           round(sum(e.qty * (e.price - coalesce(e.frozen_cost, nullif(v.cost, 0), nullif(p.cost, 0))))),
           bool_or(e.qty > 0 AND coalesce(e.frozen_cost, nullif(v.cost, 0), nullif(p.cost, 0)) IS NULL)
      FROM pieces e
      LEFT JOIN public.products p ON p.tenant_id = _tenant_id AND p.id::text = e.product_id
      LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.id::text = e.variant_id
     GROUP BY e.id, e.source, e.offer_id;
END;
$function$;
