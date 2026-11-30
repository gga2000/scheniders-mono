-- Fee audit round 1, F-01 (P0): a per-order or message fee that would take a
-- wallet past -10,000 IQD was dropped. charge_delivered_order raised a
-- warning and wrote nothing; charge_whatsapp_delivered marked the message
-- 'unpaid' and nothing ever collected it. A shop topped up by hand that ran
-- dry worked for free with no trace. Handoff B1 asked for the opposite:
-- "wallet negative (fee still recorded, never blocks a delivery)".
--
-- charge_usage_fee writes a fee for something that already happened (a
-- delivered order, a delivered message) whatever the balance. The debt sits
-- in the balance, so the next top-up pays it first, and the month renews only
-- when the balance covers the price (renew_subscription_core), which locks a
-- shop in debt at its renewal. charge_wallet_core keeps the -10,000 line for
-- every other charge and now posts through charge_usage_fee, so the ledger
-- write lives in one place.

CREATE FUNCTION public.charge_usage_fee(_tenant_id uuid, _amount numeric, _description text, _reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _current_balance numeric;
    _new_balance numeric;
    _wallet_id uuid;
BEGIN
    IF _amount IS NULL OR _amount <= 0 THEN
        RAISE EXCEPTION 'charge amount must be positive (got %)', _amount USING ERRCODE = '22023';
    END IF;

    IF public.tenant_is_demo(_tenant_id) THEN
        SELECT balance_iqd INTO _current_balance FROM public.wallet WHERE tenant_id = _tenant_id;
        RETURN jsonb_build_object('success', true, 'demo', true, 'previous_balance', _current_balance,
                                  'charged', 0, 'new_balance', _current_balance);
    END IF;

    SELECT id, balance_iqd INTO _wallet_id, _current_balance
      FROM public.wallet
     WHERE tenant_id = _tenant_id
       FOR UPDATE;
    IF _wallet_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No wallet found');
    END IF;

    UPDATE public.wallet
       SET balance_iqd = balance_iqd - _amount,
           total_charged_iqd = total_charged_iqd + _amount,
           updated_at = now()
     WHERE id = _wallet_id
    RETURNING balance_iqd INTO _new_balance;

    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, description, reference_id)
    VALUES (_tenant_id, 'charge', -_amount, _new_balance, _description, _reference);

    RETURN jsonb_build_object('success', true, 'previous_balance', _current_balance,
                              'charged', _amount, 'new_balance', _new_balance);
END;
$function$;

REVOKE ALL ON FUNCTION public.charge_usage_fee(uuid, numeric, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_usage_fee(uuid, numeric, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.charge_wallet_core(_tenant_id uuid, _amount numeric, _description text, _reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _current_balance numeric;
    _wallet_id uuid;
BEGIN
    IF _amount IS NULL OR _amount <= 0 THEN
        RAISE EXCEPTION 'charge amount must be positive (got %)', _amount USING ERRCODE = '22023';
    END IF;

    IF NOT public.tenant_is_demo(_tenant_id) THEN
        SELECT id, balance_iqd INTO _wallet_id, _current_balance
          FROM public.wallet
         WHERE tenant_id = _tenant_id
           FOR UPDATE;
        IF _wallet_id IS NULL THEN
            RETURN jsonb_build_object('success', false, 'error', 'No wallet found');
        END IF;
        -- Spending the shop chooses stops at the -10,000 line; fees for what
        -- already happened never do (charge_usage_fee).
        IF _current_balance - _amount < -10000 THEN
            RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance', 'balance', _current_balance);
        END IF;
    END IF;

    RETURN public.charge_usage_fee(_tenant_id, _amount, _description, _reference);
END;
$function$;

CREATE OR REPLACE FUNCTION public.charge_delivered_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
        IF _charged > _given_back THEN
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

    IF coalesce(NEW.is_return, false)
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

    SELECT order_price_iqd INTO _price FROM public.plan_limits WHERE plan = _plan::public.plan_tier;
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

CREATE OR REPLACE FUNCTION public.charge_whatsapp_delivered()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _message jsonb := NEW.payload #> '{data,message}';
    _template text;
    _marketing boolean;
    _plan text;
    _status text;
    _paid_by text;
    _price integer;
    _res jsonb;
BEGIN
    -- Free-form replies inside a customer's 24-hour window are not templates
    -- and Meta does not bill them.
    IF coalesce((_message ->> 'is_template_message')::boolean, false) IS NOT TRUE THEN
        RETURN NULL;
    END IF;
    -- Only messages we sent for this shop: one sent from the Interakt
    -- dashboard has no outbound row and never reaches a shop's wallet.
    SELECT o.template_name INTO _template
      FROM public.whatsapp_logs o
     WHERE o.direction = 'outbound'
       AND o.interakt_message_id = NEW.interakt_message_id
       AND o.tenant_id = NEW.tenant_id
     ORDER BY o.created_at DESC
     LIMIT 1;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    _marketing := upper(coalesce((_message ->> 'raw_template')::jsonb ->> 'category', '')) = 'MARKETING';
    SELECT t.plan::text, public.tenant_effective_status(t.status, t.restrictions)::text INTO _plan, _status
      FROM public.tenants t WHERE t.id = NEW.tenant_id;
    _paid_by := CASE WHEN _plan = 'internal' THEN 'internal'
                     WHEN _status = 'trial' THEN 'trial'
                     ELSE 'shop' END;

    INSERT INTO public.whatsapp_message_charges
        (interakt_message_id, tenant_id, order_id, template_name, category, paid_by)
    VALUES
        (NEW.interakt_message_id, NEW.tenant_id, NEW.order_id, _template,
         CASE WHEN _marketing THEN 'marketing' ELSE 'utility' END, _paid_by)
    ON CONFLICT (interakt_message_id) DO NOTHING;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    IF _paid_by <> 'shop' THEN
        RETURN NULL;
    END IF;

    _price := coalesce(public.whatsapp_message_price(NEW.tenant_id, _marketing), 0);
    IF _price <= 0 THEN
        RETURN NULL;
    END IF;
    -- A delivered message is a cost we already paid Meta for: its fee is
    -- always written, past zero too (charge_usage_fee), and the next credit
    -- pays that debt first. Only a shop with no wallet row cannot be charged.
    _res := public.charge_usage_fee(
        NEW.tenant_id, _price,
        CASE WHEN _marketing THEN 'WhatsApp offer ' ELSE 'WhatsApp confirmation ' END
            || coalesce(NEW.order_id, ''),
        'whatsapp:' || NEW.interakt_message_id);
    IF coalesce((_res ->> 'success')::boolean, false) THEN
        UPDATE public.whatsapp_message_charges
           SET charged_iqd = _price
         WHERE interakt_message_id = NEW.interakt_message_id;
    ELSE
        UPDATE public.whatsapp_message_charges
           SET paid_by = 'unpaid'
         WHERE interakt_message_id = NEW.interakt_message_id;
        RAISE WARNING 'whatsapp charge not written: tenant %, message %, %',
            NEW.tenant_id, NEW.interakt_message_id, _res ->> 'error';
    END IF;
    RETURN NULL;
END;
$function$;