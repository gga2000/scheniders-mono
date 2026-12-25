-- A product's sizes and colours, as the store reads them: which kind each
-- option is, the shade the merchant picked, a size's own width, depth and
-- height. Only the shop's members could read product_options, so none of it
-- reached a store page: a colour's dot was guessed from its name, and the
-- drawing of a product at its real size never followed the size a shopper
-- picked. Same bar as product_variants: only products a shopper can open.
CREATE POLICY public_storefront_read_product_options ON public.product_options
    FOR SELECT TO anon, authenticated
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
