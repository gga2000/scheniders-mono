-- Security round 4 (30 Nov), TI-R3-01 / staff N3: a support look gives its
-- money and settings reads only to the token of the look's own sign-in.
--
-- member_has_permission's look branch asked only whether the viewer had a
-- look running in the shop. support_view_start and support_view_end end every
-- sign-in the viewer held (F-02, 20261129211707), and support_view_tenant()
-- reads no look for a token whose sign-in is gone, so get_user_tenant_ids()
-- gives such a token nothing. This branch did not ask: a viewer token from an
-- earlier look, its sign-in ended but the token not yet expired, still had
-- system.financials.view and system.settings.access in the shop the same
-- staff member was looking at now. The definer functions gated only by
-- can_see_product_cost (finance_order_costs, product_costs,
-- purchase_order_costs, product_batch_costs, supplier_unit_costs,
-- open_po_summary) then read order-line and purchase costs for it.
--
-- Now the branch is the token asking about itself, through
-- support_view_tenant(), so the sign-in check lives in one place:
--     p_user_id = auth.uid() AND support_view_tenant() = p_tenant_id
-- Callers checked (live, 30 Nov): has_tenant_permission passes auth.uid();
-- dispatch_notification asks for tenant_members only, never a viewer; the
-- platform's memberHasPermission (service role, auth.uid() null) asks for
-- members acting through the MCP connector, the Telegram bot and server
-- actions, never a viewer. A member's answer is unchanged. The branch is
-- wrapped in coalesce so a call with no token (auth.uid() null) answers
-- false, never null, as before.
--
-- Body: the live definition (pg_get_functiondef, 30 Nov) with only the look
-- branch changed. Grants as live: service role only.

CREATE OR REPLACE FUNCTION public.member_has_permission(p_tenant_id uuid, p_user_id uuid, p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT COALESCE((
        SELECT CASE
            WHEN tm.role = 'admin' THEN true
            ELSE COALESCE(
                (SELECT o.is_granted
                   FROM public.user_permissions o
                  WHERE o.tenant_id = tm.tenant_id
                    AND o.user_id = tm.user_id
                    AND o.permission = p_permission),
                EXISTS (
                    SELECT 1
                      FROM public.role_permissions rp
                     WHERE rp.role = tm.role
                       AND rp.permission = p_permission
                )
            )
        END
          FROM public.tenant_members tm
          JOIN public.user_profiles up ON up.id = tm.user_id
         WHERE tm.tenant_id = p_tenant_id
           AND tm.user_id = p_user_id
           AND tm.status = 'active'
           AND COALESCE(up.is_active, true)
    ), false)
    -- A support look reads money and settings, for the token of the look's
    -- own sign-in only (support_view_tenant checks that sign-in).
    OR COALESCE(
        p_permission IN ('system.financials.view', 'system.settings.access')
        AND p_user_id = auth.uid()
        AND public.support_view_tenant() = p_tenant_id,
        false);
$function$;

REVOKE ALL ON FUNCTION public.member_has_permission(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_has_permission(uuid, uuid, text) TO service_role;
