-- Admin app security audit, round 1 (24 Dec 2026): one shop's order cannot
-- break a page or a job that reads every shop.
--
-- A merchant can write their own orders, and nothing refused a price of
-- 1e300 or NaN, a creation time of -infinity, or a line quantity that is not
-- a number. The All orders page, the 10-minute All customers refresh and the
-- best sellers job add those up across every shop, so one bad order stopped
-- them for all.
--   * orders.price between -10 and 10 billion IQD, orders.created_at a real
--     time (live, 24 Dec: prices are -73,500 to 447,500).
--   * tg_orders_items_tenant_guard: a line's quantity is a plain number from 1
--     to 100,000, or not given (live: whole numbers up to 10). Only judged
--     when the items change, as before.
--   * refresh_bestseller_ranks sums quantities as numeric: 1.5 kg failed the
--     whole-number cast and with it the job for every shop.
-- Rollback: drop the two constraints; run 20261129214938 again.

SET LOCAL lock_timeout = '3s';

ALTER TABLE public.orders
    ADD CONSTRAINT orders_price_in_range CHECK (price BETWEEN -10000000000 AND 10000000000) NOT VALID,
    ADD CONSTRAINT orders_created_at_finite CHECK (isfinite(created_at)) NOT VALID;
ALTER TABLE public.orders VALIDATE CONSTRAINT orders_price_in_range;
ALTER TABLE public.orders VALIDATE CONSTRAINT orders_created_at_finite;

CREATE OR REPLACE FUNCTION public.tg_orders_items_tenant_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_item jsonb;
    v_qty numeric;
    v_owner uuid;
    v_found boolean;
BEGIN
    IF NEW.items IS NULL OR jsonb_typeof(NEW.items) <> 'array' THEN
        RETURN NEW;
    END IF;
    IF tg_op = 'UPDATE'
       AND NEW.items IS NOT DISTINCT FROM OLD.items
       AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id THEN
        RETURN NEW;
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
        IF jsonb_typeof(v_item) <> 'object' THEN CONTINUE; END IF;

        -- A quantity that is given is a plain number: every sum over orders
        -- casts it, the ones over all shops too.
        IF (v_item->>'quantity') !~ '^\s*-?[0-9]{1,20}(\.[0-9]{1,20})?\s*$' THEN
            RAISE EXCEPTION 'order item quantity must be a number'
                USING ERRCODE = '23514';
        END IF;
        v_qty := (v_item->>'quantity')::numeric;
        -- A line of less than one is no line (G#5): zero or a fraction under
        -- one is refused like a negative quantity.
        IF v_qty < 1 THEN
            RAISE EXCEPTION 'order item quantity must be at least 1 (got %)', v_qty
                USING ERRCODE = '23514';
        END IF;
        IF v_qty > 100000 THEN
            RAISE EXCEPTION 'order item quantity must be at most 100000 (got %)', v_qty
                USING ERRCODE = '23514';
        END IF;

        IF (v_item->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
            SELECT true, tenant_id INTO v_found, v_owner
              FROM public.product_variants WHERE id = (v_item->>'variant_id')::uuid;
            IF v_found AND v_owner IS DISTINCT FROM NEW.tenant_id THEN
                RAISE EXCEPTION 'order item variant % belongs to another tenant', v_item->>'variant_id'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
        v_found := NULL;

        IF (v_item->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
            SELECT true, tenant_id INTO v_found, v_owner
              FROM public.products WHERE id = (v_item->>'product_id')::uuid;
            IF v_found AND v_owner IS DISTINCT FROM NEW.tenant_id THEN
                RAISE EXCEPTION 'order item product % belongs to another tenant', v_item->>'product_id'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
        v_found := NULL;
    END LOOP;

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.tg_orders_items_tenant_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_orders_items_tenant_guard() TO service_role;

CREATE OR REPLACE FUNCTION public.refresh_bestseller_ranks(p_window_days integer DEFAULT 180, p_top_n integer DEFAULT 20)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ranked integer;
BEGIN
  WITH sales AS (
    SELECT
      o.tenant_id,
      (it->>'product_id')::uuid AS product_id,
      SUM(COALESCE(NULLIF(it->>'quantity', '')::numeric, 1)) AS units
    FROM public.orders o
    CROSS JOIN LATERAL jsonb_array_elements(o.items) it
    WHERE o.status IN ('completed', 'delivered')
      AND o.created_at >= now() - make_interval(days => p_window_days)
      AND o.take_kind IS NULL
      AND NOT COALESCE(o.is_test, false)
      AND it ? 'product_id'
      AND (it->>'product_id') ~ '^[0-9a-fA-F-]{36}$'
    GROUP BY 1, 2
  ),
  ranked AS (
    SELECT
      s.tenant_id,
      s.product_id,
      ROW_NUMBER() OVER (
        PARTITION BY s.tenant_id
        ORDER BY s.units DESC, s.product_id
      )::smallint AS rnk
    FROM sales s
    JOIN public.products p
      ON p.id = s.product_id
     AND p.tenant_id = s.tenant_id
     AND p.is_archived = false
     AND p.is_visible = true
  )
  UPDATE public.products p
     SET bestseller_rank = r.rnk
    FROM ranked r
   WHERE p.id = r.product_id
     AND r.rnk <= p_top_n
     AND p.bestseller_rank IS DISTINCT FROM r.rnk;

  GET DIAGNOSTICS v_ranked = ROW_COUNT;

  UPDATE public.products p
     SET bestseller_rank = NULL
   WHERE p.bestseller_rank IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
         FROM public.orders o
         CROSS JOIN LATERAL jsonb_array_elements(o.items) it
        WHERE o.tenant_id = p.tenant_id
          AND o.status IN ('completed', 'delivered')
          AND o.created_at >= now() - make_interval(days => p_window_days)
          AND (it->>'product_id') = p.id::text
     );

  RETURN v_ranked;
END;
$function$;

REVOKE ALL ON FUNCTION public.refresh_bestseller_ranks(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_bestseller_ranks(integer, integer) TO service_role;