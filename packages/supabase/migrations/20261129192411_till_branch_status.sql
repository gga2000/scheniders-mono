-- Till › Shops: what the plan gives in POS branches, and what one more costs,
-- shown before the add-shop form (new-merchant test C4, 29 Nov).
--
-- Team includes no POS branch, so a new merchant filled the whole add-shop
-- form and only then heard from shop_branch_guard that the plan has no room.
-- The page now reads this first and, when no branch is left, explains the
-- cost and sends the owner to billing instead of opening a form that fails.
--
-- One read of the numbers the database itself enforces and charges, so the
-- page and the guard cannot disagree:
--   used      active shops (a POS branch is an active shop)
--   limit     tenant_branch_limit: the plan's branches plus bought ones, and
--             while a smaller plan waits for the renewal, that one's too
--             (NULL = no limit), exactly what shop_branch_guard checks
--   branch_price_iqd
--             the monthly price of one more branch, on the plan
--             set_addon_quantity prices it on (the one paid for now, or before
--             a payment the one the next payment buys); NULL when buying one
--             would not lift the limit (the plan, or the plan waiting for the
--             renewal, sells no branch)
--   paid_month  whether more branches are charged now for the rest of the
--               month (false in the trial or a lock: paid with the plan)
--   can_buy   the caller is the store's admin, who buys on the billing page
--   till_plans  the self-serve plans that run a till, with their prices, for a
--               plan that has none (Start)
--
-- Read only. Any active member of the store may read it (the shops page is
-- open to staff); a store the caller is not a member of is refused.
-- Rollback: DROP FUNCTION public.till_branch_status(uuid);

CREATE OR REPLACE FUNCTION public.till_branch_status(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    _tenant public.tenants%ROWTYPE;
    _sub public.subscriptions%ROWTYPE;
    _paid_month boolean;
    _price_plan public.plan_tier;
    _price integer;
    _lifts boolean;
    _used integer;
    _till_plans jsonb;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    -- NOT EXISTS, not NOT IN: a NULL among the ids would make NOT IN unknown
    -- and let any store through.
    IF p_tenant_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids() AS m(tenant_id) WHERE m.tenant_id = p_tenant_id) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO _tenant FROM public.tenants WHERE id = p_tenant_id;
    SELECT * INTO _sub FROM public.subscriptions
     WHERE tenant_id = p_tenant_id ORDER BY created_at DESC LIMIT 1;

    SELECT count(*) INTO _used FROM public.shops s WHERE s.tenant_id = p_tenant_id AND s.is_active;

    -- As set_addon_quantity: priced on the plan paid for now, or, before a
    -- payment, on the one the next payment buys.
    _paid_month := coalesce(_tenant.status = 'active'
                            AND _sub.status = 'active'
                            AND _sub.current_period_end > now()
                            AND NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(p_tenant_id)), false);
    _price_plan := CASE WHEN _paid_month THEN _sub.plan
                        ELSE coalesce(_sub.pending_plan, _sub.plan, _tenant.plan) END;
    SELECT pl.pos_branch_price_iqd INTO _price FROM public.plan_limits pl WHERE pl.plan = _price_plan;

    -- tenant_branch_limit takes the smaller of the plan and a plan waiting for
    -- the renewal: one more bought branch lifts it only when every plan that
    -- caps the shop sells branches (or has no cap).
    SELECT coalesce(bool_and(pl.pos_branch_price_iqd IS NOT NULL OR pl.pos_branches_included < 0), false)
      INTO _lifts
      FROM public.plan_limits pl
     WHERE pl.plan IN (_tenant.plan, _sub.pending_plan);

    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'plan', pl.plan,
               'base_price_iqd', pl.base_price_iqd,
               'pos_branches_included', pl.pos_branches_included,
               'pos_branch_price_iqd', pl.pos_branch_price_iqd)
             ORDER BY pl.sort_order), '[]'::jsonb)
      INTO _till_plans
      FROM public.plan_limits pl
     WHERE pl.self_serve
       AND (pl.pos_branch_price_iqd IS NOT NULL OR pl.pos_branches_included <> 0);

    RETURN jsonb_build_object(
        'used', _used,
        'limit', public.tenant_branch_limit(p_tenant_id),
        'branch_price_iqd', CASE WHEN _lifts THEN _price END,
        'paid_month', _paid_month,
        'can_buy', coalesce(public.is_tenant_admin(p_tenant_id), false),
        'till_plans', _till_plans
    );
END;
$function$;

COMMENT ON FUNCTION public.till_branch_status(uuid) IS
    'POS branches for Till › Shops: used, limit (tenant_branch_limit, NULL = none), the monthly price of one more branch (NULL when buying one would not lift the limit), whether it is charged now, whether the caller may buy, and the plans that run a till. Members of the store only.';

REVOKE ALL ON FUNCTION public.till_branch_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.till_branch_status(uuid) TO authenticated;
