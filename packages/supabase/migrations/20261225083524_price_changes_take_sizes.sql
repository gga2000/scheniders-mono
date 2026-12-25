-- A new price reaches the sizes too.
--
-- Every size (or colour) keeps a price of its own, and that is the price a
-- customer pays; the product's price is what the lists show. Most products have
-- one price for all sizes, but a price changed from the products list (one
-- product, many at once, or after a cost rise) was written on the product
-- alone: the list showed the new price while the store went on charging the old
-- one on every size.
--
-- p_changes takes one more field, with_sizes: the sizes stand at the product's
-- price and move with it. The caller sends it only when that is so (undo sends
-- what the change sent), and it is checked here again. A size with a price of
-- its own is never touched: without the field nothing changes for anyone.
--
-- One product's price is now products.edit's to change here, as the row rules
-- on products and product_variants already have it: the quick price box in the
-- lists, which staff use, saves through this function. Many at once stay with
-- products.manage.
-- Rollback: the body in 20261225083254_stale_saves_answer_409.sql.

CREATE OR REPLACE FUNCTION public.set_product_prices(p_changes jsonb, p_reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_change  record;
    v_right   text;
    v_tenant  uuid;
    v_old     numeric;
    v_count   integer := 0;
BEGIN
    IF p_changes IS NULL OR jsonb_typeof(p_changes) <> 'array' OR jsonb_array_length(p_changes) = 0 THEN
        RAISE EXCEPTION 'nothing to change' USING ERRCODE = '22023';
    END IF;
    IF coalesce(btrim(p_reason), '') = '' THEN
        RAISE EXCEPTION 'reason is required' USING ERRCODE = '22023';
    END IF;

    v_right := CASE WHEN jsonb_array_length(p_changes) = 1 THEN 'products.edit' ELSE 'products.manage' END;

    -- Read by log_product_price_change(); lasts until this transaction ends.
    PERFORM set_config('app.price_change_reason', p_reason, true);

    FOR v_change IN
        SELECT c.id, c.price, c.expected_price,
               coalesce(c.set_compare_at, false) AS set_compare_at, c.compare_at_price,
               coalesce(c.set_website, false) AS set_website, c.website_price,
               coalesce(c.with_sizes, false) AS with_sizes
          FROM jsonb_to_recordset(p_changes) AS c(
              id uuid, price numeric, expected_price numeric, set_compare_at boolean, compare_at_price numeric,
              set_website boolean, website_price numeric, with_sizes boolean
          )
         ORDER BY c.id
    LOOP
        IF v_change.id IS NULL
           OR v_change.price IS NULL OR v_change.price <= 0 OR v_change.price <> trunc(v_change.price)
           OR (v_change.compare_at_price IS NOT NULL
               AND (v_change.compare_at_price < 0 OR v_change.compare_at_price <> trunc(v_change.compare_at_price)))
           OR (v_change.website_price IS NOT NULL
               AND (v_change.website_price <= 0 OR v_change.website_price <> trunc(v_change.website_price)))
        THEN
            RAISE EXCEPTION 'every change needs a product and a whole-number price above zero' USING ERRCODE = '22023';
        END IF;

        SELECT tenant_id, price INTO v_tenant, v_old
          FROM public.products WHERE id = v_change.id FOR UPDATE;
        IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, v_right) THEN
            RAISE EXCEPTION 'product not found or not allowed' USING ERRCODE = '42501';
        END IF;
        IF v_change.expected_price IS NOT NULL AND v_old IS DISTINCT FROM v_change.expected_price THEN
            RAISE EXCEPTION 'the price changed since this action; nothing was changed' USING ERRCODE = 'PT409';
        END IF;
        IF v_change.with_sizes THEN
            -- The caller saw one price for every size. A size with another
            -- price by now was changed by someone else.
            IF EXISTS (SELECT 1 FROM public.product_variants v
                        WHERE v.product_id = v_change.id AND v.price > 0 AND v.price <> v_old) THEN
                RAISE EXCEPTION 'a size has its own price since this action; nothing was changed' USING ERRCODE = 'PT409';
            END IF;
            UPDATE public.product_variants SET price = v_change.price WHERE product_id = v_change.id AND price > 0;
        END IF;

        UPDATE public.products
           SET price            = v_change.price,
               compare_at_price = CASE WHEN v_change.set_compare_at THEN v_change.compare_at_price ELSE compare_at_price END,
               website_price    = CASE WHEN v_change.set_website THEN v_change.website_price ELSE website_price END
         WHERE id = v_change.id;

        v_count := v_count + 1;
    END LOOP;

    RETURN v_count;
END;
$function$;
