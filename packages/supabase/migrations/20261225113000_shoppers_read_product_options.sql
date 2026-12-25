-- The store reads a product's options for the dots of its colours, the
-- merchant's own order of sizes and each size's real measures. No rule let a
-- shopper read them, so the list came back empty without an error: every
-- colour showed a dot guessed from its name, not the one the merchant picked.
-- The same bar as product_variants: a product on sale, in an open shop.
CREATE POLICY public_storefront_read_product_options ON public.product_options
    FOR SELECT
    TO anon
    USING (EXISTS (
        SELECT 1
          FROM public.products p
          JOIN public.tenants tn ON tn.id = p.tenant_id
         WHERE p.id = product_options.product_id
           AND p.tenant_id = product_options.tenant_id
           AND p.is_visible = true
           AND p.is_archived = false
           AND p.is_supply IS NOT TRUE
           AND tn.status = ANY (ARRAY['trial'::tenant_status, 'active'::tenant_status])));
