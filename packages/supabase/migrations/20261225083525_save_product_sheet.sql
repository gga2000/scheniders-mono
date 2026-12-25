-- «جدول المنتجات»: price, cost, stock and shown/hidden of many products, each
-- with its own values, saved in one go. All of them or none.
--
-- p_rows: [{"id", "was": {field: value the sheet opened with},
--                 "now": {field: new value}}], fields price, cost, stock and
-- is_visible, only the ones that changed. A field someone else changed since
-- the sheet opened stops the save (PT409, with the product's id), so nobody's
-- work is overwritten. Undo is the same call with was and now swapped.
--
-- Price and cost need products.manage, like every change of many prices at
-- once; stock and shown/hidden need products.edit. Stock goes through
-- set_counted_stock (its history and ledger); prices, costs and the rest are
-- logged by their triggers.
--
-- Sizes keep a price and a cost of their own, which is what a customer pays and
-- what the money counts. While they all stand at the product's number the sheet
-- shows it as one number for all of them, and it moves on every size; a size
-- with another number is changed on the product's page, and so is the stock of
-- a product with sizes.
-- Rollback: DROP FUNCTION public.save_product_sheet(uuid, jsonb, text).

CREATE OR REPLACE FUNCTION public.save_product_sheet(p_tenant_id uuid, p_rows jsonb, p_reason text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_edit    boolean := public.has_tenant_permission(p_tenant_id, 'products.edit');
    v_manage  boolean := public.has_tenant_permission(p_tenant_id, 'products.manage');
    v_row     record;
    v_now     jsonb;
    v_was     jsonb;
    v_product public.products%ROWTYPE;
    v_count   integer := 0;
BEGIN
    IF p_tenant_id IS NULL OR NOT (v_edit OR v_manage) THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
        RAISE EXCEPTION 'nothing to change' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_rows) > 500 THEN
        RAISE EXCEPTION 'at most 500 products at a time' USING ERRCODE = '22023';
    END IF;
    IF coalesce(btrim(p_reason), '') = '' THEN
        RAISE EXCEPTION 'reason is required' USING ERRCODE = '22023';
    END IF;
    PERFORM set_config('app.price_change_reason', p_reason, true);

    FOR v_row IN
        SELECT r.id, r.was, r.now FROM jsonb_to_recordset(p_rows) AS r(id uuid, was jsonb, now jsonb) ORDER BY r.id
    LOOP
        v_now := coalesce(v_row.now, '{}'::jsonb);
        v_was := coalesce(v_row.was, '{}'::jsonb);
        IF jsonb_typeof(v_now) <> 'object' OR jsonb_typeof(v_was) <> 'object' OR v_now = '{}'::jsonb
           OR EXISTS (SELECT 1 FROM jsonb_object_keys(v_now) k WHERE k NOT IN ('price', 'cost', 'stock', 'is_visible') OR NOT v_was ? k) THEN
            RAISE EXCEPTION 'each row needs price, cost, stock or is_visible, with the value it had' USING ERRCODE = '22023';
        END IF;
        IF (v_now ? 'price' OR v_now ? 'cost') AND NOT v_manage THEN
            RAISE EXCEPTION 'not allowed to change price or cost' USING ERRCODE = '42501';
        END IF;
        IF (v_now ? 'stock' OR v_now ? 'is_visible') AND NOT v_edit THEN
            RAISE EXCEPTION 'not allowed to change stock or what the store shows' USING ERRCODE = '42501';
        END IF;
        IF v_now ? 'price' AND NOT coalesce(jsonb_typeof(v_now -> 'price') = 'number' AND (v_now ->> 'price')::numeric > 0
                                            AND (v_now ->> 'price')::numeric = trunc((v_now ->> 'price')::numeric), false)
           OR v_now ? 'cost' AND jsonb_typeof(v_now -> 'cost') <> 'null'
              AND NOT coalesce(jsonb_typeof(v_now -> 'cost') = 'number' AND (v_now ->> 'cost')::numeric >= 0
                               AND (v_now ->> 'cost')::numeric = trunc((v_now ->> 'cost')::numeric), false)
           OR v_now ? 'stock' AND NOT coalesce(jsonb_typeof(v_now -> 'stock') = 'number' AND (v_now ->> 'stock')::numeric BETWEEN 0 AND 1000000
                                               AND (v_now ->> 'stock')::numeric = trunc((v_now ->> 'stock')::numeric), false)
           OR v_now ? 'is_visible' AND jsonb_typeof(v_now -> 'is_visible') <> 'boolean' THEN
            RAISE EXCEPTION 'prices, costs and stock are whole numbers; price is above zero' USING ERRCODE = '22023';
        END IF;

        SELECT * INTO v_product FROM public.products p WHERE p.id = v_row.id AND p.tenant_id = p_tenant_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
        END IF;
        IF v_now ? 'price' AND v_product.price IS DISTINCT FROM (v_was ->> 'price')::numeric
           OR v_now ? 'cost' AND coalesce(v_product.cost, 0) <> coalesce((v_was ->> 'cost')::numeric, 0)
           OR v_now ? 'stock' AND coalesce(v_product.stock_quantity, 0) <> coalesce((v_was ->> 'stock')::integer, 0)
           OR v_now ? 'is_visible' AND v_product.is_visible IS DISTINCT FROM (v_was ->> 'is_visible')::boolean
           OR v_now ? 'price' AND EXISTS (SELECT 1 FROM public.product_variants v
                                           WHERE v.product_id = v_row.id AND v.price > 0 AND v.price <> v_product.price)
           OR v_now ? 'cost' AND EXISTS (SELECT 1 FROM public.product_variants v
                                          WHERE v.product_id = v_row.id AND v.cost > 0 AND v.cost <> coalesce(v_product.cost, 0)) THEN
            RAISE EXCEPTION 'this product changed since the sheet opened; nothing was saved'
                USING ERRCODE = 'PT409', DETAIL = v_row.id::text;
        END IF;
        IF v_now ? 'stock' AND EXISTS (SELECT 1 FROM public.product_variants v WHERE v.product_id = v_row.id AND v.is_enabled IS NOT FALSE) THEN
            RAISE EXCEPTION 'this product keeps its stock per size' USING ERRCODE = '22023', DETAIL = v_row.id::text;
        END IF;

        IF v_now ?| ARRAY['price', 'cost', 'is_visible'] THEN
            UPDATE public.products
               SET price      = CASE WHEN v_now ? 'price' THEN (v_now ->> 'price')::numeric ELSE price END,
                   cost       = CASE WHEN v_now ? 'cost' THEN (v_now ->> 'cost')::numeric ELSE cost END,
                   is_visible = CASE WHEN v_now ? 'is_visible' THEN (v_now ->> 'is_visible')::boolean ELSE is_visible END
             WHERE id = v_row.id;
        END IF;
        IF v_now ? 'price' THEN
            UPDATE public.product_variants SET price = (v_now ->> 'price')::numeric WHERE product_id = v_row.id AND price > 0;
        END IF;
        IF v_now ? 'cost' THEN
            UPDATE public.product_variants SET cost = (v_now ->> 'cost')::numeric WHERE product_id = v_row.id AND cost > 0;
        END IF;
        IF v_now ? 'stock' THEN
            PERFORM public.set_counted_stock(v_row.id, (v_now ->> 'stock')::integer, NULL, p_reason);
        END IF;
        v_count := v_count + 1;
    END LOOP;

    RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_product_sheet(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_sheet(uuid, jsonb, text) TO authenticated, service_role;
