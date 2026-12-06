-- Post-purchase deals set a price that lands on real orders, so writing one
-- needs the same products.edit permission as every other priced product
-- child table (product_order_bumps, product_tiered_pricing). Members keep
-- read access; a viewer can no longer create or change a deal.
DROP POLICY IF EXISTS "tenant_isolation_all" ON public.post_purchase_offers;
DROP POLICY IF EXISTS "tenant_isolation_select" ON public.post_purchase_offers;
DROP POLICY IF EXISTS "post_purchase_offers_insert" ON public.post_purchase_offers;
DROP POLICY IF EXISTS "post_purchase_offers_update" ON public.post_purchase_offers;
DROP POLICY IF EXISTS "post_purchase_offers_delete" ON public.post_purchase_offers;

CREATE POLICY "tenant_isolation_select" ON public.post_purchase_offers
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY "post_purchase_offers_insert" ON public.post_purchase_offers
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY "post_purchase_offers_update" ON public.post_purchase_offers
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY "post_purchase_offers_delete" ON public.post_purchase_offers
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'));
