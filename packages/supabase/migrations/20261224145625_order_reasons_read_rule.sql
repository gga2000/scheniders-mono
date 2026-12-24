-- The admin rule was written FOR ALL, so every read also asked is_tenant_admin()
-- for each shop's reasons, one call per row across the whole table. Members
-- already read through order_reasons_select, and an admin is a member.
DROP POLICY IF EXISTS order_reasons_write ON public.order_reasons;
CREATE POLICY order_reasons_insert ON public.order_reasons FOR INSERT WITH CHECK (public.is_tenant_admin(tenant_id));
CREATE POLICY order_reasons_update ON public.order_reasons FOR UPDATE USING (public.is_tenant_admin(tenant_id)) WITH CHECK (public.is_tenant_admin(tenant_id));
CREATE POLICY order_reasons_delete ON public.order_reasons FOR DELETE USING (public.is_tenant_admin(tenant_id));
