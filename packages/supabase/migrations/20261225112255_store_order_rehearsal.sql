-- A dead checkout is noticed in minutes, day or night (order path audit, F1, F5).
--
--   system_rehearse_order   places one order at the demo store through the
--                           function every store order goes through, then takes
--                           all of it back: no order, stock, number or alert is
--                           left. The status check calls it every 5 minutes.
--   system_morning_brief    said "All parts running." when nothing had been
--                           checked for hours. It now says since when.

CREATE FUNCTION public.system_rehearse_order()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    _shop    uuid;
    _product record;
    _answer  jsonb;
BEGIN
    SELECT t.id INTO _shop FROM public.tenants t WHERE t.is_demo LIMIT 1;
    SELECT p.id, p.name, p.price INTO _product
      FROM public.products p
     WHERE p.tenant_id = _shop
       AND p.is_visible AND NOT coalesce(p.is_archived, false) AND NOT coalesce(p.is_supply, false)
       AND NOT EXISTS (SELECT 1 FROM public.product_variants v WHERE v.product_id = p.id)
     ORDER BY p.id
     LIMIT 1;
    -- Nothing to rehearse with is not a broken checkout.
    IF _product.id IS NULL THEN RETURN NULL; END IF;

    -- A stuck lock counts as broken too: a shopper would wait the same.
    SET LOCAL lock_timeout = '4s';
    BEGIN
        _answer := public.create_storefront_order(
            jsonb_build_object(
                'customer_name', 'Fermi check', 'phone', '07700000000',
                'governorate_code', 'BGD', 'city', 'Baghdad', 'address_details', 'Fermi check',
                'items', jsonb_build_array(jsonb_build_object(
                    'product_id', _product.id, 'name', _product.name, 'price', _product.price, 'quantity', 1)),
                'price', _product.price, 'delivery_fee', 0, 'discount_amount', 0,
                'status', 'new', 'payment_status', 'pending', 'source', 'storefront', 'is_shop_order', true),
            _shop, ARRAY[_product.id], 1);
        IF _answer->>'id' IS NULL THEN
            RAISE EXCEPTION 'no order came back';
        END IF;
        -- Leaving this block by an error is what takes everything back.
        RAISE EXCEPTION 'rehearsed' USING ERRCODE = 'RH001';
    EXCEPTION
        WHEN SQLSTATE 'RH001' THEN
            RETURN jsonb_build_object('ok', true);
        WHEN OTHERS THEN
            RETURN jsonb_build_object('ok', false, 'error', left(SQLSTATE || ' ' || SQLERRM, 200));
    END;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_rehearse_order() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_rehearse_order() TO service_role;

CREATE OR REPLACE FUNCTION public.system_morning_brief(p_now timestamptz DEFAULT now())
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today     date := (p_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_from      timestamptz := (v_today - 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_to        timestamptz := v_today::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_new_shops bigint;
    v_orders    bigint;
    v_sales     numeric;
    v_money_in  numeric;
    v_ending    bigint;
    v_receipts  bigint;
    v_red       text;
    v_quiet     text;
    v_checked   timestamptz;
    v_line      text;
    v_names     constant jsonb := jsonb_build_object(
        'orders', 'Orders coming in', 'store', 'Store pages', 'prime', 'Prime courier link',
        'hourly_jobs', 'Hourly jobs', 'admin_lists', 'Admin lists', 'receipts', 'Receipts queue',
        'phone_alerts', 'Phone alerts', 'whatsapp', 'WhatsApp sender');
BEGIN
    IF EXISTS (SELECT 1 FROM public.system_alerts a WHERE a.kind = 'brief' AND a.day = v_today) THEN
        RETURN NULL;
    END IF;

    SELECT count(*) INTO v_new_shops
    FROM public.tenants t
    WHERE t.created_at >= v_from AND t.created_at < v_to
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false) AND t.plan IS DISTINCT FROM 'internal';

    -- Orders: made yesterday. Sales: delivered yesterday, whenever they were
    -- made, and never a return: the Dashboard's rule (admin_order_facts).
    SELECT count(*) INTO v_orders
    FROM public.admin_order_facts f JOIN public.tenants t ON t.id = f.tenant_id
    WHERE f.created_at >= v_from AND f.created_at < v_to AND NOT COALESCE(t.is_prospect, false);

    SELECT COALESCE(sum(f.price), 0) INTO v_sales
    FROM public.admin_order_facts f JOIN public.tenants t ON t.id = f.tenant_id
    WHERE f.is_earned AND NOT COALESCE(t.is_prospect, false)
      AND f.earned_local >= v_today - 1 AND f.earned_local < v_today;

    -- The Today tab's rule (admin_money_in_day): receipts, card payments and cash added by staff.
    SELECT COALESCE(sum(f.amount_iqd), 0) INTO v_money_in
    FROM public.admin_money_in_facts f
    WHERE f.undone IS NULL AND f.created_at >= v_from AND f.created_at < v_to;

    -- A shop that already pays, left or is on hold has no trial to end.
    SELECT count(*) INTO v_ending
    FROM public.tenants t
    WHERE t.trial_ends_at >= v_to AND t.trial_ends_at < v_to + interval '1 day'
      AND public.tenant_effective_status(t.status, t.restrictions) = 'trial'
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false) AND t.plan IS DISTINCT FROM 'internal';

    SELECT count(*) INTO v_receipts
    FROM public.wallet_topup_requests w JOIN public.tenants t ON t.id = w.tenant_id
    WHERE w.decided_at IS NULL AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false);

    SELECT string_agg(COALESCE(v_names ->> n.part, n.part), ', ' ORDER BY n.part) INTO v_red
    FROM (SELECT DISTINCT ON (c.part) c.part, c.state FROM public.system_checks c
          WHERE c.checked_at > p_now - interval '30 minutes'
          ORDER BY c.part, c.checked_at DESC) n
    WHERE n.state = 'down';

    -- A whole day with no order is amber, not red: said here, so the brief
    -- never calls that "all parts running".
    SELECT upper(left(n.fact, 1)) || substr(n.fact, 2) INTO v_quiet
    FROM (SELECT c.state, c.fact FROM public.system_checks c
          WHERE c.part = 'orders' AND c.checked_at > p_now - interval '30 minutes'
          ORDER BY c.checked_at DESC LIMIT 1) n
    WHERE n.state = 'warn' AND n.fact <> '';

    SELECT max(c.checked_at) INTO v_checked FROM public.system_checks c;

    v_line := format('Yesterday: %s, %s, %s IQD sales, %s IQD added to wallets. Today: %s, %s. %s',
        v_new_shops || CASE WHEN v_new_shops = 1 THEN ' new shop' ELSE ' new shops' END,
        v_orders || CASE WHEN v_orders = 1 THEN ' order' ELSE ' orders' END,
        to_char(round(v_sales), 'FM999,999,999,990'), to_char(round(v_money_in), 'FM999,999,999,990'),
        v_ending || CASE WHEN v_ending = 1 THEN ' trial ends' ELSE ' trials end' END,
        v_receipts || CASE WHEN v_receipts = 1 THEN ' receipt waiting' ELSE ' receipts waiting' END,
        CASE WHEN v_checked IS NULL OR v_checked < p_now - interval '30 minutes'
             THEN 'The checks have stopped' || coalesce(' since ' || to_char(v_checked AT TIME ZONE 'Asia/Baghdad', 'FMDD Mon HH24:MI'), '') || '.'
             WHEN v_red IS NOT NULL THEN 'Not working: ' || v_red || '.'
             WHEN v_quiet IS NOT NULL THEN v_quiet || '.'
             ELSE 'All parts running.' END);

    INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
    VALUES ('brief', 'brief', p_now, v_today, v_line);
    PERFORM public.system_status_push('Good morning', v_line, 'morning-brief');
    RETURN v_line;
END;
$function$;
