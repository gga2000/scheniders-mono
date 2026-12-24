-- System status: a stop in orders is over when an order comes, and the page
-- shows what the numbers-gated ideas wait for (24 Dec 2026).
--
-- 1. system_record_checks: 18 to 20 Dec the phone said "Orders coming in is
--    working again" five times with no order in between: the part turned from
--    red as soon as the usual orders for the hour fell under 2. The check now
--    keeps it amber (lib/system-status.ts, orders_quiet), and "working again"
--    goes out only once an order newer than the alert came in. The other
--    parts and the once-an-hour rule are as before.
-- 2. system_morning_brief: said "All parts running" with no order for days.
--    It now says "No order since Thu 17 Dec" instead.
-- 3. admin_build_gates: the counts the build plan's package 7 waits for
--    (30 paying shops, 100 shops, a second courier, a first full month with
--    a paying shop). Demo, lead and our own (Internal) shops never count.
--
-- Service role only, as before: CREATE OR REPLACE keeps the grants of the
-- two old functions; the new one is revoked from PUBLIC, anon and
-- authenticated below.

CREATE OR REPLACE FUNCTION public.system_record_checks(p_checks jsonb, p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_check  jsonb;
    v_part   text;
    v_state  text;
    v_fact   text;
    v_prev   text;
    v_name   text;
    v_off    boolean;
    v_back   boolean;
    v_sent   jsonb := '[]'::jsonb;
    v_names  constant jsonb := jsonb_build_object(
        'orders', 'Orders coming in', 'store', 'Store pages', 'prime', 'Prime courier link',
        'hourly_jobs', 'Hourly jobs', 'admin_lists', 'Admin lists', 'receipts', 'Receipts queue',
        'phone_alerts', 'Phone alerts', 'whatsapp', 'WhatsApp sender');
BEGIN
    IF jsonb_typeof(p_checks) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'system_record_checks needs an array of checks' USING ERRCODE = '22023';
    END IF;

    FOR v_check IN SELECT * FROM jsonb_array_elements(p_checks) LOOP
        v_part  := v_check->>'part';
        v_state := v_check->>'state';
        v_fact  := left(COALESCE(v_check->>'fact', ''), 200);
        v_name  := COALESCE(v_names->>v_part, v_part);
        v_off   := EXISTS (SELECT 1 FROM public.system_parts_off o WHERE o.part = v_part);
        IF v_off THEN v_state := 'off'; END IF;

        SELECT c.state INTO v_prev
        FROM public.system_checks c
        WHERE c.part = v_part
        ORDER BY c.checked_at DESC
        LIMIT 1;

        INSERT INTO public.system_checks (part, checked_at, state, fact, detail)
        VALUES (v_part, p_now, v_state, v_fact, COALESCE(v_check->'detail', '{}'::jsonb));

        IF v_part = 'orders' THEN
            -- An orders stop is over when an order comes, not when its busy
            -- hour is: the newest alert is a "down", and the last order is
            -- newer than it (a minute's slack, the check rounds to minutes).
            SELECT a.kind = 'down' AND p_now - make_interval(mins => (v_check #>> '{detail,minutes}')::integer) >= a.sent_at - interval '1 minute'
              INTO v_back
              FROM public.system_alerts a
             WHERE a.part = v_part
             ORDER BY a.sent_at DESC
             LIMIT 1;
        ELSE
            v_back := v_prev = 'down' AND EXISTS (
                SELECT 1 FROM public.system_alerts a
                WHERE a.part = v_part AND a.kind = 'down'
                  AND a.sent_at > COALESCE((
                      SELECT max(c.checked_at) FROM public.system_checks c
                      WHERE c.part = v_part AND c.state <> 'down' AND c.checked_at < p_now), '-infinity'::timestamptz));
        END IF;

        IF v_state = 'down' AND NOT EXISTS (
            SELECT 1 FROM public.system_alerts a
            WHERE a.part = v_part AND a.kind = 'down' AND a.sent_at > p_now - interval '1 hour'
        ) THEN
            INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
            VALUES (v_part, 'down', p_now, (p_now AT TIME ZONE 'Asia/Baghdad')::date, v_fact);
            PERFORM public.system_status_push(v_name || ' is not working', v_fact, 'status-' || v_part);
            v_sent := v_sent || jsonb_build_object('part', v_part, 'kind', 'down');
        ELSIF v_back AND v_state IN ('ok', 'warn') THEN
            INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
            VALUES (v_part, 'back', p_now, (p_now AT TIME ZONE 'Asia/Baghdad')::date, v_fact);
            PERFORM public.system_status_push(v_name || ' is working again', v_fact, 'status-' || v_part);
            v_sent := v_sent || jsonb_build_object('part', v_part, 'kind', 'back');
        END IF;
    END LOOP;

    DELETE FROM public.system_checks WHERE checked_at < p_now - interval '35 days';
    DELETE FROM public.system_alerts WHERE sent_at < p_now - interval '120 days';
    RETURN v_sent;
END;
$function$;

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

    SELECT count(*), COALESCE(sum(o.price), 0) INTO v_orders, v_sales
    FROM public.orders o JOIN public.tenants t ON t.id = o.tenant_id
    WHERE o.created_at >= v_from AND o.created_at < v_to
      AND o.deleted_at IS NULL AND o.status <> 'pending_checkout'
      AND NOT COALESCE(o.is_test, false) AND NOT COALESCE(o.guide_practice, false) AND o.take_kind IS NULL
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false);

    -- The Today tab's rule (admin_money_in_day): receipts, card payments and cash added by staff.
    SELECT COALESCE(sum(f.amount_iqd), 0) INTO v_money_in
    FROM public.admin_money_in_facts f
    WHERE f.undone IS NULL AND f.created_at >= v_from AND f.created_at < v_to;

    SELECT count(*) INTO v_ending
    FROM public.tenants t
    WHERE t.trial_ends_at >= v_to AND t.trial_ends_at < v_to + interval '1 day'
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false) AND t.plan IS DISTINCT FROM 'internal';

    SELECT count(*) INTO v_receipts FROM public.wallet_topup_requests w WHERE w.decided_at IS NULL;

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

CREATE FUNCTION public.admin_build_gates(p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
    WITH shops AS (
        SELECT s.state, s.paid_now, s.paying_since
        FROM public.admin_subscription_states(p_now) s
        WHERE s.state <> 'internal'
    )
    SELECT jsonb_build_object(
        'paying', (SELECT count(*) FROM shops WHERE paid_now),
        'shops', (SELECT count(*) FROM shops WHERE state <> 'left'),
        'first_paid_at', (SELECT min(paying_since) FROM shops),
        -- Prime is the only courier a shop can link today; a second one adds its own link table here.
        'couriers', (SELECT count(*) FROM (SELECT 1 FROM public.prime_connections c WHERE c.is_active LIMIT 1) prime)
    );
$function$;

REVOKE ALL ON FUNCTION public.admin_build_gates(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_build_gates(timestamptz) TO service_role;
