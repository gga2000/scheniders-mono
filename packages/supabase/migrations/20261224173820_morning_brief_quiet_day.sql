-- The 9 AM brief names a day with no order again (24 Dec 2026).
--
-- 20261224172500 made the brief say "No order since ..." instead of "All parts
-- running"; 20261224173157 corrected its numbers from an older body and lost
-- that line. This body keeps both: the corrected numbers and the quiet day.
--
-- Nothing is sent by this change; the job stays at 9:00 in Baghdad.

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

    v_line := format('Yesterday: %s, %s, %s IQD sales, %s IQD added to wallets. Today: %s, %s. %s',
        v_new_shops || CASE WHEN v_new_shops = 1 THEN ' new shop' ELSE ' new shops' END,
        v_orders || CASE WHEN v_orders = 1 THEN ' order' ELSE ' orders' END,
        to_char(round(v_sales), 'FM999,999,999,990'), to_char(round(v_money_in), 'FM999,999,999,990'),
        v_ending || CASE WHEN v_ending = 1 THEN ' trial ends' ELSE ' trials end' END,
        v_receipts || CASE WHEN v_receipts = 1 THEN ' receipt waiting' ELSE ' receipts waiting' END,
        CASE WHEN v_red IS NOT NULL THEN 'Not working: ' || v_red || '.'
             WHEN v_quiet IS NOT NULL THEN v_quiet || '.'
             ELSE 'All parts running.' END);

    INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
    VALUES ('brief', 'brief', p_now, v_today, v_line);
    PERFORM public.system_status_push('Good morning', v_line, 'morning-brief');
    RETURN v_line;
END;
$function$;
