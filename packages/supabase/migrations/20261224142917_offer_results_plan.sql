-- =====================================================================
-- Offer results: plan each read for the shop and period it is asked for
-- =====================================================================
-- The two private helpers were SQL functions, which Postgres plans without
-- knowing the shop or the dates: it guessed a handful of orders and joined
-- them row by row, 6.3 s for a year of shop #100012 (4,300 orders). As
-- plpgsql with force_custom_plan each call is planned with its real values.
-- Same columns, same rules, same numbers; the grants stay as they are
-- (CREATE OR REPLACE keeps them).
-- =====================================================================
BEGIN;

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
                   -round(coalesce(pa.fee, f.fee, 0) + coalesce(c.fee, 0))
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

CREATE OR REPLACE FUNCTION public.offer_result_refs(_tenant_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE (order_id uuid, kind text, ref_id text, name text, saved numeric, piece_kept numeric, piece_cost_missing boolean)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
SET plan_cache_mode = force_custom_plan
AS $function$
BEGIN
    RETURN QUERY
    SELECT oo.order_id, 'offer', oo.offer_id::text, max(f.name), sum(oo.saved_iqd)::numeric, NULL::numeric, false
      FROM public.order_offers oo
      JOIN public.orders o ON o.id = oo.order_id AND o.tenant_id = _tenant_id
      LEFT JOIN public.offers f ON f.id = oo.offer_id AND f.tenant_id = _tenant_id
     WHERE oo.tenant_id = _tenant_id AND o.created_at >= _from AND o.created_at < _to
     GROUP BY oo.order_id, oo.offer_id
    UNION ALL
    SELECT r.order_id, 'code', r.code_lower, upper(r.code_lower),
           coalesce(r.saved_iqd, o.discount_amount, 0)::numeric, NULL::numeric, false
      FROM public.coupon_redemptions r
      JOIN public.orders o ON o.id = r.order_id AND o.tenant_id = _tenant_id
     WHERE r.tenant_id = _tenant_id AND o.created_at >= _from AND o.created_at < _to
    UNION ALL
    SELECT o.id, it.item->'offer'->>'source', it.item->'offer'->>'id', max(it.item->'offer'->>'name'), NULL::numeric,
           round(sum(q.qty * (q.price - q.cost))), bool_or(q.qty > 0 AND q.cost IS NULL)
      FROM public.orders o
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END)
           WITH ORDINALITY AS it(item, ord)
      CROSS JOIN LATERAL (
          SELECT CASE WHEN jsonb_typeof(it.item->'quantity') = 'number'
                      THEN greatest((it.item->>'quantity')::numeric, 0) ELSE 1 END AS qty,
                 CASE WHEN jsonb_typeof(it.item->'price') = 'number'
                      THEN (it.item->>'price')::numeric ELSE 0 END AS price,
                 coalesce(nullif(o.item_unit_costs[it.ord::int], 0), nullif(v.cost, 0), nullif(p.cost, 0)) AS cost
            FROM (SELECT 1) one
            LEFT JOIN public.products p ON p.tenant_id = _tenant_id AND p.id::text = it.item->>'product_id'
            LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.id::text = it.item->>'variant_id'
      ) q
     WHERE o.tenant_id = _tenant_id AND o.created_at >= _from AND o.created_at < _to
       AND o.deleted_at IS NULL
       AND o.items @> '[{"offer": {}}]'
       AND it.item->'offer'->>'source' IN ('deal', 'bump')
       AND it.item->'offer'->>'id' IS NOT NULL
     GROUP BY o.id, 2, 3;
END;
$function$;

COMMIT;
