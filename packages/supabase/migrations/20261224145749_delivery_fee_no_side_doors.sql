-- The 55 IQD fee per delivered order cannot be skipped or taken back through
-- the API (security audit, 24 Dec 2026: S-4, C-03, E-07). Staff could write
-- orders.is_return, original_order_id and tenant_id directly, send stock taken
-- in person out as an order, or set an order back after the courier delivered
-- it. Now only the server sets those columns on an existing order, a take can
-- only be cancelled, a return is free only when it comes from an order and
-- collects nothing, and a fee stays while Prime says the parcel was delivered.
-- Live on 24 Dec 2026: every return still on its way has its order and a price
-- of zero or less, so none starts to pay.

CREATE OR REPLACE FUNCTION public.orders_guard_client_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_name   text;
    v_avatar text;
BEGIN
    IF current_user <> 'authenticated' THEN
        RETURN NEW;
    END IF;
    -- product_cost / item_unit_costs are already rebuilt server-side by
    -- orders_snapshot_item_costs; net_profit had no such owner.
    IF NEW.net_profit IS DISTINCT FROM OLD.net_profit THEN
        RAISE EXCEPTION 'Order profit is set by the server'
            USING ERRCODE = '42501';
    END IF;
    IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       AND NOT public.has_tenant_permission(NEW.tenant_id, 'orders.delete') THEN
        RAISE EXCEPTION 'Your role cannot do this (needs orders.delete)'
            USING ERRCODE = '42501';
    END IF;
    IF NEW.is_test IS DISTINCT FROM OLD.is_test THEN
        RAISE EXCEPTION 'An order can only be marked as a test when it is created'
            USING ERRCODE = '42501';
    END IF;
    -- A return pays no delivery fee: which orders are one is the server's to
    -- say (create_after_sale_order), or a sale marked as a return would skip it.
    IF coalesce(NEW.is_return, false) <> coalesce(OLD.is_return, false)
       OR NEW.original_order_id IS DISTINCT FROM OLD.original_order_id THEN
        RAISE EXCEPTION 'An order becomes a return only through the return window'
            USING ERRCODE = '42501';
    END IF;
    -- An order stays in its shop: moved to a shop still in trial, delivered
    -- there and moved back, it would pay no fee.
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
        RAISE EXCEPTION 'An order cannot move to another shop'
            USING ERRCODE = '42501';
    END IF;
    -- Stock taken in person is born done and is not a sale. Sent out through a
    -- courier it would be one that pays no fee, so it can only be cancelled.
    IF OLD.take_kind IS NOT NULL AND NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status NOT IN ('completed', 'cancelled') THEN
        RAISE EXCEPTION 'Stock taken in person cannot be sent as an order'
            USING ERRCODE = '42501';
    END IF;
    IF (NEW.risk_metadata -> 'is_blacklisted') IS DISTINCT FROM (OLD.risk_metadata -> 'is_blacklisted') THEN
        IF OLD.risk_metadata ? 'is_blacklisted' THEN
            NEW.risk_metadata := jsonb_set(coalesce(NEW.risk_metadata, '{}'::jsonb), '{is_blacklisted}', OLD.risk_metadata -> 'is_blacklisted');
        ELSE
            NEW.risk_metadata := NEW.risk_metadata - 'is_blacklisted';
        END IF;
    END IF;

    IF (NEW.last_status_changed_by_name IS NOT NULL
            AND (NEW.last_status_changed_by_name IS DISTINCT FROM OLD.last_status_changed_by_name
                 OR NEW.last_status_changed_by_avatar IS DISTINCT FROM OLD.last_status_changed_by_avatar))
       OR (NEW.last_followup_by_name IS NOT NULL
            AND (NEW.last_followup_by_name IS DISTINCT FROM OLD.last_followup_by_name
                 OR NEW.last_followup_by_avatar IS DISTINCT FROM OLD.last_followup_by_avatar)) THEN
        SELECT nullif(btrim(p.display_name), ''), p.avatar_url
          INTO v_name, v_avatar
          FROM public.user_profiles p
         WHERE p.id = auth.uid();
        v_name := coalesce(v_name, nullif(btrim(auth.jwt() ->> 'email'), ''), 'System');

        IF NEW.last_status_changed_by_name IS NOT NULL
           AND (NEW.last_status_changed_by_name IS DISTINCT FROM OLD.last_status_changed_by_name
                OR NEW.last_status_changed_by_avatar IS DISTINCT FROM OLD.last_status_changed_by_avatar) THEN
            NEW.last_status_changed_by_name := v_name;
            NEW.last_status_changed_by_avatar := v_avatar;
        END IF;
        IF NEW.last_followup_by_name IS NOT NULL
           AND (NEW.last_followup_by_name IS DISTINCT FROM OLD.last_followup_by_name
                OR NEW.last_followup_by_avatar IS DISTINCT FROM OLD.last_followup_by_avatar) THEN
            NEW.last_followup_by_name := v_name;
            NEW.last_followup_by_avatar := v_avatar;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.charge_delivered_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _plan text;
    _status text;
    _price integer;
    _delivered boolean := NEW.status IN ('delivered', 'completed');
    _prefix text := 'delivered:' || NEW.id::text;
    _charged integer;
    _given_back integer;
    _last numeric;
    _res jsonb;
BEGIN
    IF TG_OP = 'INSERT' AND NOT _delivered THEN
        RETURN NULL;
    END IF;
    -- delivered -> completed, or a change that never crosses the delivered line.
    IF TG_OP = 'UPDATE' AND (OLD.status IN ('delivered', 'completed')) = _delivered THEN
        RETURN NULL;
    END IF;

    SELECT count(*) FILTER (WHERE wt.type = 'charge'), count(*) FILTER (WHERE wt.type = 'refund')
      INTO _charged, _given_back
      FROM public.wallet_transactions wt
     WHERE wt.reference_id LIKE _prefix || '%'
       AND wt.tenant_id = NEW.tenant_id
       AND wt.type IN ('charge', 'refund');

    IF NOT _delivered THEN
        -- The delivery was undone: give back the fee it paid, if it paid one.
        -- Not while the courier's own record says it reached the customer: that
        -- delivery happened, whatever the order is set to afterwards.
        IF _charged > _given_back AND NOT EXISTS (
            SELECT 1 FROM public.prime_shipments ps
             WHERE ps.order_id = NEW.id
               AND ps.shipment_status IN ('DELIVERED', 'DELIVERED_CHANGE_PRICE')
        ) THEN
            SELECT -wt.amount_iqd INTO _last
              FROM public.wallet_transactions wt
             WHERE wt.type = 'charge'
               AND wt.reference_id = CASE WHEN _charged = 1 THEN _prefix ELSE _prefix || '#' || _charged END;
            IF coalesce(_last, 0) > 0 THEN
                PERFORM public.refund_wallet_charge_core(NEW.tenant_id, _last,
                    'Delivered order ' || coalesce(NEW.order_id::text, NEW.id::text) || ' undone',
                    _prefix || '#' || (_given_back + 1));
            END IF;
        END IF;
        RETURN NULL;
    END IF;

    -- A return is free. One that collects money, or comes from no order, is a
    -- sale with the return mark on it, and pays like any other.
    IF (coalesce(NEW.is_return, false) AND NEW.original_order_id IS NOT NULL AND coalesce(NEW.price, 0) <= 0)
       OR NEW.billing_phase IN ('trial', 'trial_locked')
       OR NOT public.order_is_billable(NEW)
       OR _charged > _given_back THEN
        RETURN NULL;
    END IF;

    SELECT t.plan::text, public.tenant_effective_status(t.status, t.restrictions)::text INTO _plan, _status
      FROM public.tenants t WHERE t.id = NEW.tenant_id;
    IF _plan IS NULL OR _plan = 'internal' OR _status = 'trial' THEN
        RETURN NULL;
    END IF;

    -- The fee in force when the shop's running month started: a fee change
    -- reaches each shop at its next renewal, never mid-month.
    _price := public.plan_order_fee(NEW.tenant_id, _plan::public.plan_tier);
    IF coalesce(_price, 0) <= 0 THEN
        RETURN NULL;
    END IF;

    -- A delivery is a fact on the road: billing never blocks it, and its fee
    -- is always written (handoff B1: "wallet negative: fee still recorded,
    -- never blocks a delivery"). Past zero the shop owes it; the next credit
    -- pays that debt first, and the month renews only from money the shop
    -- has (renew_subscription_core), so a shop in debt locks at renewal.
    _res := public.charge_usage_fee(NEW.tenant_id, _price,
        'Delivered order ' || coalesce(NEW.order_id::text, NEW.id::text),
        CASE WHEN _charged = 0 THEN _prefix ELSE _prefix || '#' || (_charged + 1) END);
    IF coalesce((_res->>'success')::boolean, false) IS NOT TRUE THEN
        -- Only a shop with no wallet row: admin_money_check reports the order.
        RAISE WARNING 'delivered-order charge not written: tenant %, order %, %', NEW.tenant_id, NEW.id, _res->>'error';
    END IF;
    RETURN NULL;
END;
$function$;
