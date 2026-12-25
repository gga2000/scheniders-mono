-- «آخر سعر»: the lowest price staff may give when a customer bargains.
--
-- It only tells: nothing is blocked and nothing waits for an approval (Ali, 24
-- Dec 2026). The order windows show it beside each line and say when the
-- order's discount goes under it.
--
-- Its own table, not a column on products: a product that is visible in the
-- store can be read by anyone with an account, and this price is for the
-- shop's own people only.
--
-- Every member of the shop reads it; only products.manage writes it, like the
-- price. Rollback: DROP TABLE public.product_floor_prices.

-- Give up rather than queue the shops' writes behind a lock.
SET LOCAL lock_timeout = '3s';

CREATE TABLE public.product_floor_prices (
    product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    price      integer NOT NULL CHECK (price > 0),
    set_by     uuid DEFAULT auth.uid(),
    set_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX product_floor_prices_tenant_idx ON public.product_floor_prices (tenant_id);

ALTER TABLE public.product_floor_prices ENABLE ROW LEVEL SECURITY;

CREATE POLICY product_floor_prices_select ON public.product_floor_prices
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

CREATE POLICY product_floor_prices_insert ON public.product_floor_prices
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.manage'));

CREATE POLICY product_floor_prices_update ON public.product_floor_prices
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.manage'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.manage'));

CREATE POLICY product_floor_prices_delete ON public.product_floor_prices
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.manage'));

-- The product and the row belong to the same shop.
CREATE TRIGGER product_floor_prices_tenant_guard
    BEFORE INSERT OR UPDATE OF product_id, tenant_id ON public.product_floor_prices
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('product_id', 'products', 'id', 'uuid');

REVOKE ALL ON public.product_floor_prices FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.product_floor_prices TO authenticated;
GRANT INSERT (product_id, tenant_id, price) ON public.product_floor_prices TO authenticated;
-- product_id and tenant_id too: an upsert names every column it sends.
GRANT UPDATE (product_id, tenant_id, price) ON public.product_floor_prices TO authenticated;
GRANT ALL ON public.product_floor_prices TO service_role;

-- Who set it and when follow the change; the browser cannot name them.
CREATE OR REPLACE FUNCTION public.product_floor_prices_stamp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
    NEW.set_by := coalesce(auth.uid(), NEW.set_by);
    NEW.set_at := now();
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.product_floor_prices_stamp() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER product_floor_prices_stamp
    BEFORE INSERT OR UPDATE ON public.product_floor_prices
    FOR EACH ROW EXECUTE FUNCTION public.product_floor_prices_stamp();
