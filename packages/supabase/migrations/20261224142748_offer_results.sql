-- =====================================================================
-- Offer results: what each offer and code brought (/offers/results)
-- =====================================================================
-- One read per question, both member-checked:
--   offer_results(shop, from, to)          every offer and code side by side,
--                                          the orders with and without one,
--                                          and the orders per day
--   offer_result_detail(shop, kind, ids,   one offer's own days and orders
--                       from, to)
--
-- What brought an order (offer_result_refs):
--   offer  an offer-builder offer        order_offers, written by checkout
--   code   a discount code               coupon_redemptions
--   deal   an after-order offer          the line's `offer` mark
--   bump   an order-form add-on          the line's `offer` mark
--
-- How an order ended (offer_result_money): delivered; returned (refused at
-- the door, coming back, or refunded in full); cancelled (also no answer);
-- open (everything still moving). Refund and replacement orders, tests,
-- practice orders, abandoned carts, stock handed out in person and orders
-- merged into another are left out.
--
-- What the shop kept, on a delivered order: what the customer paid (goods
-- and delivery) less money given back, the goods' cost (frozen at delivery,
-- else the cost on file, as finance_summary_core), the courier's fee (the
-- parcel's, else the payment file's, else the delivery the shopper would
-- have paid) and the per-order charge its wallet paid. A parcel that came
-- back costs its courier fee. An offer or a code is judged on its whole
-- order; an add-on only on the added pieces, because its order was already
-- placed (the same number offer_stats gives the Offers page). An order with
-- a piece that has no cost on file is counted in cost_missing, not in kept.
--
-- Kept shows only to members who may see cost. The two helpers have no
-- browser grants.
-- =====================================================================
BEGIN;

-- What a code took off each order. The order row only keeps the sum of every
-- discount, so the checkout writes the code's own part from now on; null on
-- older rows, which read the order's whole discount.
ALTER TABLE public.coupon_redemptions
    ADD COLUMN IF NOT EXISTS saved_iqd integer CHECK (saved_iqd >= 0);

CREATE OR REPLACE FUNCTION public.offer_result_money(_tenant_id uuid, _from timestamptz, _to timestamptz, _order_ids uuid[] DEFAULT NULL)
RETURNS TABLE (order_id uuid, created_at timestamptz, from_store boolean, outcome text, total numeric, kept numeric, cost_missing boolean)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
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
$function$;
REVOKE ALL ON FUNCTION public.offer_result_money(uuid, timestamptz, timestamptz, uuid[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.offer_result_refs(_tenant_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE (order_id uuid, kind text, ref_id text, name text, saved numeric, piece_kept numeric, piece_cost_missing boolean)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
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
$function$;
REVOKE ALL ON FUNCTION public.offer_result_refs(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.offer_results(_tenant_id uuid, _from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_cost boolean;
    v_result jsonb;
BEGIN
    IF _tenant_id IS NULL OR NOT (_tenant_id IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'not a member' USING ERRCODE = '42501';
    END IF;
    IF _from IS NULL OR _to IS NULL OR _to <= _from OR _to - _from > interval '400 days' THEN
        RAISE EXCEPTION 'bad period' USING ERRCODE = '22023';
    END IF;
    v_cost := public.can_see_product_cost(_tenant_id);

    WITH money AS MATERIALIZED (
        SELECT * FROM public.offer_result_money(_tenant_id, _from, _to)
    ),
    refs AS MATERIALIZED (
        SELECT r.kind, r.ref_id, r.name, r.saved, m.order_id, m.outcome, m.total,
               CASE WHEN r.kind IN ('deal', 'bump')
                    THEN CASE WHEN m.outcome = 'delivered' AND NOT r.piece_cost_missing THEN r.piece_kept END
                    ELSE m.kept END AS kept,
               CASE WHEN r.kind IN ('deal', 'bump') THEN m.outcome = 'delivered' AND r.piece_cost_missing
                    ELSE m.cost_missing END AS cost_missing
          FROM public.offer_result_refs(_tenant_id, _from, _to) r
          JOIN money m ON m.order_id = r.order_id
    ),
    per_order AS MATERIALIZED (
        -- An order two offers were on counts once: whole when an offer or a
        -- code priced it, else only what was added to it.
        SELECT m.order_id, m.created_at, m.outcome, m.total, m.kept AS order_kept, m.cost_missing AS order_cost_missing,
               r.order_id IS NOT NULL AS has_offer, r.saved,
               CASE WHEN r.order_id IS NULL OR r.whole THEN m.kept ELSE r.kept END AS offer_kept,
               CASE WHEN r.order_id IS NULL OR r.whole THEN m.cost_missing ELSE coalesce(r.cost_missing, false) END AS offer_cost_missing
          FROM money m
          LEFT JOIN (
              SELECT x.order_id, bool_or(x.kind IN ('offer', 'code')) AS whole, sum(x.saved) AS saved,
                     sum(x.kept) FILTER (WHERE x.kind IN ('deal', 'bump')) AS kept,
                     bool_or(x.cost_missing) AS cost_missing
                FROM refs x GROUP BY x.order_id
          ) r ON r.order_id = m.order_id
         WHERE r.order_id IS NOT NULL OR m.from_store
    )
    SELECT jsonb_build_object(
        'can_see_cost', v_cost,
        'sources', (
            SELECT coalesce(jsonb_agg(s ORDER BY s.orders DESC, s.kind, s.id), '[]'::jsonb)
              FROM (
                SELECT r.kind, r.ref_id AS id, max(r.name) AS name,
                       count(*) AS orders,
                       count(*) FILTER (WHERE r.outcome = 'delivered') AS delivered,
                       count(*) FILTER (WHERE r.outcome = 'returned') AS returned,
                       count(*) FILTER (WHERE r.outcome = 'cancelled') AS cancelled,
                       count(*) FILTER (WHERE r.outcome = 'open') AS open,
                       coalesce(sum(r.total) FILTER (WHERE r.outcome = 'delivered'), 0) AS sales,
                       sum(r.saved) FILTER (WHERE r.outcome = 'delivered') AS saved,
                       CASE WHEN v_cost THEN coalesce(sum(r.kept), 0) END AS kept,
                       CASE WHEN v_cost THEN count(*) FILTER (WHERE r.cost_missing) END AS cost_missing
                  FROM refs r
                 GROUP BY r.kind, r.ref_id
              ) s),
        'events', (
            SELECT coalesce(jsonb_agg(e), '[]'::jsonb)
              FROM (
                SELECT ev.source AS kind, ev.offer_id::text AS id, ev.placement,
                       count(*) FILTER (WHERE ev.event = 'shown') AS shown,
                       count(*) FILTER (WHERE ev.event = 'taken') AS taken
                  FROM public.offer_events ev
                 WHERE ev.tenant_id = _tenant_id AND ev.created_at >= _from AND ev.created_at < _to
                 GROUP BY 1, 2, 3
              ) e),
        'groups', (
            SELECT jsonb_object_agg(CASE WHEN g.has_offer THEN 'with' ELSE 'without' END, to_jsonb(g) - 'has_offer')
              FROM (
                SELECT h.has_offer,
                       count(p.order_id) AS orders,
                       count(*) FILTER (WHERE p.outcome = 'delivered') AS delivered,
                       count(*) FILTER (WHERE p.outcome = 'returned') AS returned,
                       count(*) FILTER (WHERE p.outcome = 'cancelled') AS cancelled,
                       count(*) FILTER (WHERE p.outcome = 'open') AS open,
                       coalesce(sum(p.total) FILTER (WHERE p.outcome = 'delivered'), 0) AS sales,
                       coalesce(sum(p.saved) FILTER (WHERE p.outcome = 'delivered'), 0) AS saved,
                       CASE WHEN v_cost THEN coalesce(sum(p.offer_kept), 0) END AS kept,
                       CASE WHEN v_cost THEN count(*) FILTER (WHERE p.offer_cost_missing) END AS cost_missing,
                       -- Whole delivered orders, for "kept per delivered order" with and without.
                       CASE WHEN v_cost THEN coalesce(sum(p.order_kept) FILTER (WHERE p.outcome = 'delivered'), 0) END AS order_kept,
                       CASE WHEN v_cost THEN count(*) FILTER (WHERE p.outcome = 'delivered' AND NOT p.order_cost_missing) END AS order_kept_count
                  FROM (VALUES (true), (false)) h(has_offer)
                  LEFT JOIN per_order p ON p.has_offer = h.has_offer
                 GROUP BY h.has_offer
              ) g),
        'daily', (
            SELECT coalesce(jsonb_agg(d ORDER BY d.day), '[]'::jsonb)
              FROM (
                SELECT (p.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day,
                       count(*) FILTER (WHERE p.has_offer) AS "with",
                       count(*) FILTER (WHERE NOT p.has_offer) AS without
                  FROM per_order p
                 GROUP BY 1
              ) d)
    ) INTO v_result;
    RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION public.offer_results(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_results(uuid, timestamptz, timestamptz) TO authenticated;

-- One offer's orders, newest first, up to 100. Who ordered is not in here:
-- the page reads the order rows itself, under the member's own row rules.
CREATE OR REPLACE FUNCTION public.offer_result_detail(_tenant_id uuid, _kind text, _ids text[], _from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_cost boolean;
    v_result jsonb;
BEGIN
    IF _tenant_id IS NULL OR NOT (_tenant_id IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'not a member' USING ERRCODE = '42501';
    END IF;
    IF _kind NOT IN ('offer', 'code', 'deal', 'bump') OR coalesce(cardinality(_ids), 0) = 0 OR cardinality(_ids) > 500
       OR _from IS NULL OR _to IS NULL OR _to <= _from OR _to - _from > interval '400 days' THEN
        RAISE EXCEPTION 'bad request' USING ERRCODE = '22023';
    END IF;
    v_cost := public.can_see_product_cost(_tenant_id);

    WITH refs AS MATERIALIZED (
        SELECT r.order_id, sum(r.saved) AS saved, sum(r.piece_kept) AS piece_kept, bool_or(r.piece_cost_missing) AS piece_cost_missing
          FROM public.offer_result_refs(_tenant_id, _from, _to) r
         WHERE r.kind = _kind AND r.ref_id = ANY (_ids)
         GROUP BY r.order_id
    ),
    facts AS MATERIALIZED (
        SELECT m.order_id, m.created_at, m.outcome, r.saved,
               CASE WHEN _kind IN ('deal', 'bump')
                    THEN CASE WHEN m.outcome = 'delivered' AND NOT r.piece_cost_missing THEN r.piece_kept END
                    ELSE m.kept END AS kept
          FROM public.offer_result_money(_tenant_id, _from, _to, ARRAY(SELECT x.order_id FROM refs x)) m
          JOIN refs r ON r.order_id = m.order_id
    )
    SELECT jsonb_build_object(
        'daily', (
            SELECT coalesce(jsonb_agg(d ORDER BY d.day), '[]'::jsonb)
              FROM (SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, count(*) AS orders
                      FROM facts f GROUP BY 1) d),
        'orders', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'id', x.order_id, 'outcome', x.outcome, 'saved', x.saved,
                       'kept', CASE WHEN v_cost THEN x.kept END) ORDER BY x.created_at DESC, x.order_id), '[]'::jsonb)
              FROM (SELECT * FROM facts f ORDER BY f.created_at DESC, f.order_id LIMIT 100) x)
    ) INTO v_result;
    RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION public.offer_result_detail(uuid, text, text[], timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_result_detail(uuid, text, text[], timestamptz, timestamptz) TO authenticated;

COMMIT;
