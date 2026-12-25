-- Security audit round 4 (H-08): a saved filter is changed or deleted by the
-- person who saved it, or by a member who may edit orders (customers). A
-- view-only member could delete the whole team's. Everyone still sees and uses
-- them all, and may save their own.
SET lock_timeout = '3s';

-- Who saved it is the signed-in user, whatever the browser sent.
CREATE OR REPLACE FUNCTION public.filter_preset_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    IF TG_TABLE_NAME = 'filter_presets' THEN
        NEW.created_by := CASE WHEN TG_OP = 'INSERT' THEN auth.uid()::text ELSE OLD.created_by END;
    ELSE
        NEW.user_id := CASE WHEN TG_OP = 'INSERT' THEN auth.uid()::text ELSE OLD.user_id END;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.filter_preset_owner() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS filter_preset_owner ON public.filter_presets;
CREATE TRIGGER filter_preset_owner BEFORE INSERT OR UPDATE ON public.filter_presets
    FOR EACH ROW EXECUTE FUNCTION public.filter_preset_owner();
DROP TRIGGER IF EXISTS filter_preset_owner ON public.customer_filter_presets;
CREATE TRIGGER filter_preset_owner BEFORE INSERT OR UPDATE ON public.customer_filter_presets
    FOR EACH ROW EXECUTE FUNCTION public.filter_preset_owner();

DROP POLICY "tenant_isolation_update" ON public.filter_presets;
CREATE POLICY "tenant_isolation_update" ON public.filter_presets FOR UPDATE
    USING (tenant_id IN (SELECT public.get_user_tenant_ids())
           AND (created_by = (SELECT auth.uid())::text OR public.has_tenant_permission(tenant_id, 'orders.edit')))
    WITH CHECK (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY "tenant_isolation_delete" ON public.filter_presets;
CREATE POLICY "tenant_isolation_delete" ON public.filter_presets FOR DELETE
    USING (tenant_id IN (SELECT public.get_user_tenant_ids())
           AND (created_by = (SELECT auth.uid())::text OR public.has_tenant_permission(tenant_id, 'orders.edit')));

DROP POLICY "tenant_isolation_update" ON public.customer_filter_presets;
CREATE POLICY "tenant_isolation_update" ON public.customer_filter_presets FOR UPDATE
    USING (tenant_id IN (SELECT public.get_user_tenant_ids())
           AND (user_id = (SELECT auth.uid())::text OR public.has_tenant_permission(tenant_id, 'customers.edit')))
    WITH CHECK (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY "tenant_isolation_delete" ON public.customer_filter_presets;
CREATE POLICY "tenant_isolation_delete" ON public.customer_filter_presets FOR DELETE
    USING (tenant_id IN (SELECT public.get_user_tenant_ids())
           AND (user_id = (SELECT auth.uid())::text OR public.has_tenant_permission(tenant_id, 'customers.edit')));

RESET lock_timeout;
