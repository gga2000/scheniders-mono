-- 20261216030500 widened support_tasks_one_kind to skip both call kinds
-- (call_back and staff_call_back). The onboarding job still named the old
-- index predicate in its ON CONFLICT, so Postgres found no arbiter and the
-- job failed every run. Name the new predicate, and let neither kind of
-- promised call stop a new shop from getting its first week.
CREATE OR REPLACE FUNCTION public.support_onboard_shops(p_now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_shop record;
    v_admin uuid;
    v_assigned integer := 0;
    v_planned integer := 0;
    v_rows integer;
BEGIN
    -- One shop at a time, so each pick sees the shops given out before it.
    FOR v_shop IN
        SELECT t.id
        FROM public.tenants t
        LEFT JOIN public.support_shop_owners o ON o.tenant_id = t.id
        LEFT JOIN public.admin_users a ON a.user_id = o.admin_id
        WHERE t.is_demo IS NOT TRUE
          AND coalesce(t.is_prospect, false) = false
          AND t.status::text <> 'cancelled'
          AND (o.tenant_id IS NULL OR a.is_active IS NOT TRUE)
        ORDER BY t.created_at, t.id
    LOOP
        -- Support staff first; super admins only when there is no support staff.
        SELECT a.user_id INTO v_admin
        FROM public.admin_users a
        WHERE a.is_active AND a.admin_role IN ('support_staff', 'super_admin')
        ORDER BY (a.admin_role = 'support_staff') DESC,
                 (SELECT count(*) FROM public.support_shop_owners o WHERE o.admin_id = a.user_id),
                 a.created_at, a.user_id
        LIMIT 1;
        EXIT WHEN v_admin IS NULL;

        INSERT INTO public.support_shop_owners (tenant_id, admin_id, assigned_at, assigned_by)
        VALUES (v_shop.id, v_admin, p_now, NULL)
        ON CONFLICT (tenant_id) DO UPDATE
            SET admin_id = excluded.admin_id, assigned_at = excluded.assigned_at, assigned_by = NULL;
        v_assigned := v_assigned + 1;
    END LOOP;

    -- A promised call (asked for by the merchant or logged by staff) is not
    -- part of the plan, so it does not stop a new shop from getting its first week.
    INSERT INTO public.support_tasks (tenant_id, kind, due_at)
    SELECT t.id, k.kind, k.due_at
    FROM public.tenants t
    CROSS JOIN LATERAL (VALUES
        ('welcome_call', t.created_at),
        ('store_check', t.created_at + interval '1 day'),
        ('first_order', t.created_at + interval '3 days'),
        ('trial_end', coalesce(t.trial_ends_at - interval '1 day', t.created_at + interval '6 days'))
    ) AS k(kind, due_at)
    WHERE t.is_demo IS NOT TRUE
      AND coalesce(t.is_prospect, false) = false
      AND t.status::text <> 'cancelled'
      AND t.created_at > p_now - interval '7 days'
      AND t.created_at <= p_now
      AND NOT EXISTS (
          SELECT 1 FROM public.support_tasks s
          WHERE s.tenant_id = t.id AND s.kind <> ALL (ARRAY['call_back', 'staff_call_back'])
      )
    ON CONFLICT (tenant_id, kind) WHERE kind <> ALL (ARRAY['call_back', 'staff_call_back']) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_planned := v_rows;

    RETURN jsonb_build_object('assigned', v_assigned, 'tasks', v_planned);
END;
$function$;
