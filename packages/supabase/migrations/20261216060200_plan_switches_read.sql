-- Admin app package 6, part 2: the apps read the tool switches from here.
--
-- Since 20261216060100_plan_control the database owns which plan opens each
-- tool (Ali changes it on the plans page) and which shops are trying a tool.
-- The merchant app, its jobs and the store stop reading the copy in
-- packages/shared/src/plan-features.ts and ask the database:
--   * my_plan_switches() also says, per tool, the lowest plan that opens it
--     ("needs"), for the upgrade panel and the lock cards;
--   * tenants_with_feature() answers "which of these shops may run this
--     tool" for a job in one call.

CREATE OR REPLACE FUNCTION public.my_plan_switches(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _plan public.plan_tier;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    _plan := public.tenant_effective_plan(p_tenant_id);
    RETURN jsonb_build_object(
        'plan', _plan,
        'switches', coalesce((
            SELECT jsonb_object_agg(f.feature_key,
                       coalesce(o.is_on, _plan IS NOT NULL AND public.plan_rank(_plan) >= public.plan_rank(f.min_plan)))
              FROM public.plan_features f
              LEFT JOIN public.shop_feature_overrides o
                     ON o.tenant_id = p_tenant_id AND o.feature_key = f.feature_key
                    AND o.closed_at IS NULL AND o.starts_at <= now() AND o.ends_at > now()), '{}'::jsonb),
        'needs', coalesce((SELECT jsonb_object_agg(f.feature_key, f.min_plan) FROM public.plan_features f), '{}'::jsonb),
        'trying', coalesce((
            SELECT jsonb_agg(jsonb_build_object('key', o.feature_key, 'on', o.is_on, 'until', o.ends_at) ORDER BY o.ends_at)
              FROM public.shop_feature_overrides o
             WHERE o.tenant_id = p_tenant_id
               AND o.closed_at IS NULL AND o.starts_at <= now() AND o.ends_at > now()), '[]'::jsonb));
END;
$function$;
REVOKE ALL ON FUNCTION public.my_plan_switches(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_plan_switches(uuid) TO authenticated, service_role;

-- Of p_tenant_ids, the shops that may run p_key now (plan or a try).
CREATE OR REPLACE FUNCTION public.tenants_with_feature(p_tenant_ids uuid[], p_key text)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT DISTINCT t.id
      FROM public.tenants t
     WHERE t.id = ANY (p_tenant_ids)
       AND public.tenant_has_feature(t.id, p_key);
$function$;
REVOKE ALL ON FUNCTION public.tenants_with_feature(uuid[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenants_with_feature(uuid[], text) TO service_role;
