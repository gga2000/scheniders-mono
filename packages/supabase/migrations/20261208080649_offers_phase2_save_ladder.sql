-- Offers phase 2, audit round 4 (PR 1831).
-- A quantity offer («قطعتين بأقل») is saved by save_quantity_ladder, which
-- checks cost the way the offer guard (tg_offer_value_guard) does for
-- after-order offers and add-ons: no cost on file = offer_cost_missing;
-- a piece below cost = offer_below_cost unless the member confirmed it.
-- It replaces ladder_cost_check, which answered for any price without
-- saving anything: a member who may not see cost could narrow it down.
-- Now a price that passes is a real save of the shop's prices.
-- Cost here is the highest among the product and its options on sale
-- (a ladder prices every option the same); a cost of 0 is "not on file".
-- The product editor still writes tiers through save_product_children.

DROP FUNCTION IF EXISTS public.ladder_cost_check(uuid, numeric);

CREATE OR REPLACE FUNCTION public.save_quantity_ladder(_product_id uuid, _rows jsonb, _confirm_loss boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_tenant uuid;
    v_cost numeric;
    v_min_ladder numeric;
BEGIN
    SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = _product_id;
    IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, 'products.edit') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(_rows) r
         WHERE jsonb_typeof(r->'min_quantity') IS DISTINCT FROM 'number'
            OR jsonb_typeof(r->'price') IS DISTINCT FROM 'number'
            OR (r->>'min_quantity')::numeric < 1
            OR (r->>'min_quantity')::numeric <> trunc((r->>'min_quantity')::numeric)
            OR (r->>'price')::numeric < 0
            OR (r->>'price')::numeric <> trunc((r->>'price')::numeric)
            OR (jsonb_typeof(r->'max_quantity') = 'number' AND (r->>'max_quantity')::numeric < (r->>'min_quantity')::numeric)
            OR (r ? 'max_quantity' AND jsonb_typeof(r->'max_quantity') NOT IN ('number', 'null'))) THEN
        RAISE EXCEPTION 'ladder_rows_invalid' USING ERRCODE = '22023';
    END IF;

    SELECT min((r->>'price')::numeric) INTO v_min_ladder
      FROM jsonb_array_elements(_rows) r
     WHERE (r->>'min_quantity')::int >= 2;
    IF v_min_ladder IS NOT NULL THEN
        SELECT max(c) INTO v_cost
          FROM (
            SELECT NULLIF(p.cost, 0) AS c FROM public.products p WHERE p.id = _product_id AND p.tenant_id = v_tenant
            UNION ALL
            SELECT NULLIF(v.cost, 0) FROM public.product_variants v
             WHERE v.product_id = _product_id AND v.is_enabled IS DISTINCT FROM false
          ) costs;
        IF v_cost IS NULL THEN
            RAISE EXCEPTION 'offer_cost_missing' USING ERRCODE = 'P0001';
        END IF;
        IF v_min_ladder < v_cost AND NOT coalesce(_confirm_loss, false) THEN
            RAISE EXCEPTION 'offer_below_cost' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    DELETE FROM public.product_tiered_pricing t WHERE t.product_id = _product_id AND t.tenant_id = v_tenant;
    INSERT INTO public.product_tiered_pricing (product_id, tenant_id, min_quantity, max_quantity, price)
    SELECT _product_id, v_tenant, (r->>'min_quantity')::int,
           CASE WHEN jsonb_typeof(r->'max_quantity') = 'number' THEN (r->>'max_quantity')::int END,
           (r->>'price')::numeric
      FROM jsonb_array_elements(_rows) r;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_quantity_ladder(uuid, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_quantity_ladder(uuid, jsonb, boolean) TO authenticated;
