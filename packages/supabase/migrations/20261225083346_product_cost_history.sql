-- What each product cost over time, and which prices a rise asks to raise.
--
-- The price of a product has a history (product_price_history); its cost had
-- none: the new cost replaced the old one and the old one was gone. The
-- database now writes a row on every change of products.cost and
-- product_variants.cost, whoever makes it (the editor, a received purchase
-- order, the products sheet, Claude).
--
-- The past is not made up: each product with a cost gets one first row, today's
-- cost with no old cost. (The costs frozen on old orders cannot rebuild it:
-- most were frozen later, all at the cost of that day.)
--
-- Reads: only members who may see cost. Writes: only the trigger, and
-- keep_prices_after_cost_rise() for «خليها مثل ما هي».
-- Rollback: drop the two functions, the two triggers and the table.

-- Give up rather than queue the shops' writes behind a lock.
SET LOCAL lock_timeout = '3s';

CREATE TABLE public.product_cost_history (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    variant_id  uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    old_cost    numeric,
    new_cost    numeric,
    changed_by  uuid,
    created_at  timestamptz NOT NULL DEFAULT now(),
    -- The merchant saw this rise and kept the price.
    reviewed_at timestamptz,
    -- The order of writing: changes of one transaction share created_at (a
    -- received order with the product on two lines writes two).
    seq         bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX product_cost_history_product_idx ON public.product_cost_history (product_id, created_at DESC);
CREATE INDEX product_cost_history_variant_idx ON public.product_cost_history (variant_id) WHERE variant_id IS NOT NULL;
-- The rises nobody has looked at yet, for cost_rises().
CREATE INDEX product_cost_history_open_idx ON public.product_cost_history (tenant_id, created_at)
    WHERE reviewed_at IS NULL AND variant_id IS NULL AND old_cost IS NOT NULL;

ALTER TABLE public.product_cost_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY product_cost_history_select ON public.product_cost_history
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()) AND public.can_see_product_cost(tenant_id));

REVOKE ALL ON public.product_cost_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.product_cost_history TO authenticated;
GRANT ALL ON public.product_cost_history TO service_role;

CREATE OR REPLACE FUNCTION public.log_product_cost_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    -- 0 means "no cost on file", the same as empty.
    v_old numeric := CASE WHEN TG_OP = 'UPDATE' THEN nullif(OLD.cost, 0) END;
    v_new numeric := nullif(NEW.cost, 0);
BEGIN
    IF v_old IS NOT DISTINCT FROM v_new OR NEW.tenant_id IS NULL THEN
        RETURN NULL;
    END IF;
    INSERT INTO public.product_cost_history (product_id, variant_id, tenant_id, old_cost, new_cost, changed_by)
    VALUES (
        CASE WHEN TG_TABLE_NAME = 'products' THEN NEW.id ELSE (to_jsonb(NEW) ->> 'product_id')::uuid END,
        CASE WHEN TG_TABLE_NAME = 'products' THEN NULL ELSE NEW.id END,
        NEW.tenant_id, v_old, v_new, auth.uid()
    );
    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.log_product_cost_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER log_product_cost_change
    AFTER INSERT OR UPDATE OF cost ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.log_product_cost_change();

CREATE TRIGGER log_variant_cost_change
    AFTER INSERT OR UPDATE OF cost ON public.product_variants
    FOR EACH ROW EXECUTE FUNCTION public.log_product_cost_change();

INSERT INTO public.product_cost_history (product_id, tenant_id, new_cost)
SELECT p.id, p.tenant_id, p.cost
  FROM public.products p
 WHERE p.tenant_id IS NOT NULL AND p.cost > 0;

INSERT INTO public.product_cost_history (product_id, variant_id, tenant_id, new_cost)
SELECT v.product_id, v.id, v.tenant_id, v.cost
  FROM public.product_variants v
 WHERE v.tenant_id IS NOT NULL AND v.cost > 0;

-- Products whose cost rose while the price stayed: they earn less than they did,
-- and nobody raised the price or chose to keep it.
CREATE OR REPLACE FUNCTION public.cost_rises(p_tenant_id uuid)
RETURNS TABLE (product_id uuid, old_cost numeric, new_cost numeric, price numeric, website_price numeric, since timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.manage') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH opened AS (
        -- The first unseen rise while the price stands where it stood then. The
        -- price is compared, not only its history: a new price that was taken
        -- back (Undo) decided nothing.
        SELECT DISTINCT ON (h.product_id) h.product_id AS pid, h.old_cost AS base, h.created_at AS at
          FROM public.product_cost_history h
          JOIN public.products q ON q.id = h.product_id
         WHERE h.tenant_id = p_tenant_id
           AND h.variant_id IS NULL
           AND h.reviewed_at IS NULL
           AND h.old_cost IS NOT NULL
           AND q.price = coalesce((
                   SELECT ph.old_price FROM public.product_price_history ph
                    WHERE ph.product_id = h.product_id AND ph.variant_id IS NULL AND ph.created_at >= h.created_at
                    ORDER BY ph.created_at LIMIT 1), q.price)
         ORDER BY h.product_id, h.created_at, h.seq
    )
    SELECT p.id, o.base, p.cost, p.price, p.website_price, o.at
      FROM opened o
      JOIN public.products p ON p.id = o.pid AND p.tenant_id = p_tenant_id
     WHERE p.cost > o.base
       AND p.price > 0
       AND NOT p.is_archived
       AND NOT p.is_supply
       AND NOT p.is_filler
     ORDER BY (p.cost - o.base) DESC, p.name;
END;
$function$;
REVOKE ALL ON FUNCTION public.cost_rises(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cost_rises(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.keep_prices_after_cost_rise(p_tenant_id uuid, p_product_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_count integer;
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.manage') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    UPDATE public.product_cost_history h
       SET reviewed_at = now()
     WHERE h.tenant_id = p_tenant_id
       AND h.product_id = ANY (p_product_ids)
       AND h.variant_id IS NULL
       AND h.old_cost IS NOT NULL
       AND h.reviewed_at IS NULL;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.keep_prices_after_cost_rise(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.keep_prices_after_cost_rise(uuid, uuid[]) TO authenticated, service_role;
