-- The trial report opens with what the shop got (Ali's vote, 24 Dec 2026):
-- its orders day by day, the customers who are now its own and what Fermi
-- caught, and for a shop with no order yet, what is ready and who came to look.
--
-- trial_value_core reads those facts for the report's own days. The two doors
-- to the report (my_trial_report, admin_trial_report) add them to what
-- trial_report_core says, which stays as it is. Their access does not change.
-- Reads only.
--
-- Rollback: put my_trial_report and admin_trial_report back from
-- 20261119001240_trial_report.sql; DROP FUNCTION public.trial_value_core(uuid, date, date);

CREATE FUNCTION public.trial_value_core(p_tenant uuid, p_from date, p_to date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH span AS (
        SELECT p_from::timestamp AT TIME ZONE 'Asia/Baghdad' AS starts,
               (p_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad' AS ends
    ), real_orders AS (
        -- The same orders trial_report_core counts.
        SELECT (o.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, o.phone
          FROM public.orders o, span s
         WHERE o.tenant_id = p_tenant
           AND o.created_at >= s.starts AND o.created_at < s.ends
           AND o.deleted_at IS NULL
           AND o.status <> 'pending_checkout'
           AND NOT coalesce(o.is_test, false)
           AND NOT coalesce(o.guide_practice, false)
           AND o.take_kind IS NULL
    )
    SELECT jsonb_build_object(
        'by_day', (SELECT jsonb_agg(jsonb_build_object('day', d.day::date, 'orders', coalesce(c.orders, 0)) ORDER BY d.day)
                     FROM generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') AS d(day)
                     LEFT JOIN (SELECT r.day, count(*)::integer AS orders FROM real_orders r GROUP BY r.day) c
                            ON c.day = d.day::date),
        'customers', (SELECT count(DISTINCT nullif(public.normalize_phone(r.phone), ''))::integer FROM real_orders r),
        'repeats_stopped', (SELECT count(*)::integer
                              FROM public.order_events e, span s
                             WHERE e.tenant_id = p_tenant AND e.kind = 'repeat_stopped'
                               AND e.created_at >= s.starts AND e.created_at < s.ends),
        'visitors', (SELECT count(DISTINCT v.visitor_key)::integer
                       FROM public.storefront_events v, span s
                      WHERE v.tenant_id = p_tenant AND v.event_type = 'page_view'
                        AND v.created_at >= s.starts AND v.created_at < s.ends),
        -- On sale in a store that is open: before that nobody can see them.
        'products', (SELECT count(*)::integer
                       FROM public.products p
                       JOIN public.tenants t ON t.id = p.tenant_id AND t.store_config_v2 -> 'schema_version' IS NOT NULL
                      WHERE p.tenant_id = p_tenant
                        AND p.status = 'active'
                        AND p.is_visible
                        AND NOT coalesce(p.is_archived, false)
                        AND NOT coalesce(p.is_supply, false)),
        'extra_days', (SELECT g.days FROM public.trial_first_order_days g WHERE g.tenant_id = p_tenant)
    );
$function$;
REVOKE ALL ON FUNCTION public.trial_value_core(uuid, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trial_value_core(uuid, date, date) TO service_role;

COMMENT ON FUNCTION public.trial_value_core(uuid, date, date) IS
    'What a shop got from its trial, for the report''s days: orders by day, customers, repeats the checkout stopped, store visitors, products on sale, and the days it got by itself. Read by my_trial_report and admin_trial_report.';

CREATE OR REPLACE FUNCTION public.my_trial_report()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_report jsonb;
BEGIN
    -- IS NOT TRUE: an unknown answer is a refusal too.
    IF (public.is_tenant_admin(v_tenant) OR public.has_tenant_permission(v_tenant, 'system.financials.view')) IS NOT TRUE THEN
        RAISE EXCEPTION 'not allowed to read this shop''s finances' USING ERRCODE = '42501';
    END IF;
    v_report := public.trial_report_core(v_tenant);
    RETURN v_report || public.trial_value_core(v_tenant, (v_report->>'from_day')::date, (v_report->>'to_day')::date);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_trial_report(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_report jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_report is service-role only' USING ERRCODE = '42501';
    END IF;
    v_report := public.trial_report_core(p_tenant);
    RETURN v_report || public.trial_value_core(p_tenant, (v_report->>'from_day')::date, (v_report->>'to_day')::date);
END;
$function$;
