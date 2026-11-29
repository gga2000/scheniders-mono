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
--             while a smaller plan waits for the next payment, that one's too
--             (NULL = no limit), exactly what shop_branch_guard checks
--   branch_price_iqd
--             the monthly price of one more branch, on the plan
--             set_addon_quantity prices it on (the one paid for now, or before
--             a payment the one the next payment buys); NULL when buying one
--             would not lift the limit (a plan that sets it sells no branch)
--   paid_month  whether more branches are charged now for the rest of the
--               month (false in the trial or a lock: paid with the plan)
--   can_buy   the caller is the store's admin, who buys on the billing page
--   plan      the plan the store is on now (tenants.plan, as the guard reads)
--   pending_plan
--             the plan waiting for the next payment (a downgrade at the
--             renewal, or the trial or lock pick), named only when it is what
--             holds the store back now: it gives fewer branches than the plan
--             the store is on, or sells none where that plan sells them.
--             NULL otherwise. The page then says so and how to stay on the
--             plan, instead of "your plan has no POS" (C4 review).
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
    _limit integer;
    _own_limit integer;
    _pending_limit integer;
    _own_sells boolean;
    _pending_sells boolean;
    _lifts boolean;
    _holding public.plan_tier;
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

    -- tenant_branch_limit is the smaller of the plan's branches and, while a
    -- plan waits for the next payment, that one's. A bought branch raises a
    -- plan's branches only where the plan sells them, so one more lifts the
    -- limit when every plan at the limit sells branches.
    _limit := public.tenant_branch_limit(p_tenant_id);
    _own_limit := public.plan_branch_limit(p_tenant_id, _tenant.plan);
    SELECT pl.pos_branch_price_iqd IS NOT NULL INTO _own_sells FROM public.plan_limits pl WHERE pl.plan = _tenant.plan;
    IF _sub.pending_plan IS NOT NULL THEN
        _pending_limit := public.plan_branch_limit(p_tenant_id, _sub.pending_plan);
        SELECT pl.pos_branch_price_iqd IS NOT NULL INTO _pending_sells FROM public.plan_limits pl WHERE pl.plan = _sub.pending_plan;
    END IF;
    _lifts := _limit IS NOT NULL
              AND (_own_limit IS DISTINCT FROM _limit OR coalesce(_own_sells, false))
              AND (_sub.pending_plan IS NULL OR _pending_limit IS DISTINCT FROM _limit OR coalesce(_pending_sells, false));

    -- The plan waiting for the next payment holds the store back when it sets
    -- the limit below the plan's own, or sets it level and sells no branch
    -- where the plan does (so a bought branch would not lift it).
    IF _sub.pending_plan IS DISTINCT FROM _tenant.plan
       AND _pending_limit IS NOT NULL
       AND _pending_limit = _limit
       AND (_own_limit IS NULL
            OR _own_limit > _limit
            OR (coalesce(_own_sells, false) AND NOT coalesce(_pending_sells, false))) THEN
        _holding := _sub.pending_plan;
    END IF;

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
        'limit', _limit,
        'branch_price_iqd', CASE WHEN _lifts THEN _price END,
        'paid_month', _paid_month,
        'can_buy', coalesce(public.is_tenant_admin(p_tenant_id), false),
        'plan', _tenant.plan,
        'pending_plan', _holding,
        'till_plans', _till_plans
    );
END;
$function$;

COMMENT ON FUNCTION public.till_branch_status(uuid) IS
    'POS branches for Till › Shops: used, limit (tenant_branch_limit, NULL = none), the monthly price of one more branch (NULL when buying one would not lift the limit), whether it is charged now, whether the caller may buy, the plan the store is on, the plan waiting for the next payment when it is what holds the store back, and the plans that run a till. Members of the store only.';

REVOKE ALL ON FUNCTION public.till_branch_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.till_branch_status(uuid) TO authenticated;
