-- Money audit round 1: money in has one rule (B2, B7).
--
-- A top-up staff took back (take_back:<row>), or a Qi card test payment that
-- was reversed (qi_sandbox_reverse, 14 and 16 Nov), is not money in. Only the
-- Qi half was known, and only on the Today tab: a 50,000 top-up taken back
-- five minutes later still counted there, the Dashboard's top-up card showed
-- 79,000 of test payments as real, and the morning brief read approved
-- receipts alone, so cash added by hand and card payments were missing.
--
-- admin_money_in_facts is every customer shop's top-up with how it came, what
-- came in and whether it was undone. Today, the last top-up in Needs money,
-- the brief and the Dashboard card (20261224150300) all read it.
--
-- Service role only. No row changes.
-- Rollback: put 20261224150300 back first (the Dashboard card reads this view),
-- run the function bodies from 20261129230113 (Today), 20261129235112 (needs
-- money) and 20261216010000 (brief) again, then DROP VIEW
-- public.admin_money_in_facts.

CREATE OR REPLACE VIEW public.admin_money_in_facts
WITH (security_invoker = true) AS
SELECT w.id,
       w.tenant_id,
       w.created_at,
       w.created_by,
       w.amount_iqd AS credited_iqd,
       -- Credit above what the shop said it sent is given away, not money in.
       CASE WHEN r.id IS NULL THEN w.amount_iqd ELSE least(w.amount_iqd, r.amount_iqd) END AS amount_iqd,
       CASE
           WHEN w.reference_id LIKE 'topup_request:%' AND w.payment_method IN ('qi_card', 'zain_cash')
                THEN w.payment_method
           WHEN w.reference_id LIKE 'qi_payment:%' THEN 'qi_online'
           WHEN w.reference_id LIKE 'admin_topup:%' THEN 'by_hand'
           ELSE 'other'
       END AS source,
       CASE
           WHEN EXISTS (SELECT 1 FROM public.wallet_transactions b
                         WHERE b.type = 'adjustment'
                           AND b.tenant_id = w.tenant_id
                           AND b.reference_id = 'take_back:' || w.id::text)
                THEN 'taken_back'
           -- One reversal took back all of a shop's test payments so far that day.
           WHEN w.reference_id LIKE 'qi_payment:%'
            AND EXISTS (SELECT 1 FROM public.wallet_transactions b
                         WHERE b.type = 'charge'
                           AND b.tenant_id = w.tenant_id
                           AND b.reference_id LIKE 'qi_sandbox_reverse%'
                           AND b.created_at >= w.created_at
                           AND (b.created_at AT TIME ZONE 'Asia/Baghdad')::date
                               = (w.created_at AT TIME ZONE 'Asia/Baghdad')::date)
                THEN 'qi_test'
       END AS undone
  FROM public.wallet_transactions w
  JOIN public.tenants t ON t.id = w.tenant_id
  LEFT JOIN public.wallet_topup_requests r
         ON w.reference_id = 'topup_request:' || r.id::text
        AND r.tenant_id = w.tenant_id
 WHERE w.type = 'topup'
   AND w.amount_iqd > 0
   AND NOT t.is_demo
   AND NOT coalesce(t.is_prospect, false);

COMMENT ON VIEW public.admin_money_in_facts IS
    'Customer shops'' top-ups for the staff console: how each came, what came in, and undone = taken_back or qi_test when it was not money in after all. Service role only.';

REVOKE ALL ON public.admin_money_in_facts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_money_in_facts TO service_role;

CREATE OR REPLACE FUNCTION public.admin_money_in_day(_day date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    _d date := coalesce(_day, (now() AT TIME ZONE 'Asia/Baghdad')::date);
    _from timestamptz;
    _to timestamptz;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_in_day is service-role only' USING ERRCODE = '42501';
    END IF;
    _from := _d::timestamp AT TIME ZONE 'Asia/Baghdad';
    _to := (_d + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';

    WITH shops AS (
        SELECT t.id FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    ),
    tops AS (
        SELECT f.amount_iqd, f.created_by, f.source, f.undone
          FROM public.admin_money_in_facts f
         WHERE f.created_at >= _from AND f.created_at < _to
    ),
    money_in AS (
        SELECT amount_iqd, created_by, source FROM tops WHERE undone IS NULL
    ),
    gifts AS (
        SELECT g.created_by, g.gift_days, g.gift_worth_iqd
          FROM public.wallet_transactions g
          JOIN shops s ON s.id = g.tenant_id
         WHERE g.type = 'gift'
           AND g.created_at >= _from AND g.created_at < _to
    ),
    decided AS (
        SELECT r.decided_by, r.outcome, r.amount_iqd, r.credited_iqd
          FROM public.wallet_topup_requests r
          JOIN shops s ON s.id = r.tenant_id
         WHERE r.decided_at >= _from AND r.decided_at < _to
    ),
    staff AS (
        SELECT created_by AS admin_user_id FROM money_in WHERE source IN ('qi_card', 'zain_cash', 'by_hand') AND created_by IS NOT NULL
        UNION SELECT created_by FROM gifts WHERE created_by IS NOT NULL
        UNION SELECT decided_by FROM decided WHERE decided_by IS NOT NULL
    )
    SELECT jsonb_build_object(
        'day', _d,
        'today', _today,
        'total_iqd', (SELECT coalesce(sum(amount_iqd), 0) FROM money_in),
        'by_source', (
            SELECT coalesce(jsonb_agg(jsonb_build_object('source', x.source, 'count', x.n, 'iqd', x.iqd)
                                      ORDER BY x.iqd DESC, x.source), '[]'::jsonb)
              FROM (SELECT source, count(*)::integer AS n, sum(amount_iqd) AS iqd
                      FROM money_in GROUP BY source) x),
        'qi_test_reversed_iqd', (SELECT coalesce(sum(amount_iqd), 0) FROM tops WHERE undone = 'qi_test'),
        'taken_back_iqd', (SELECT coalesce(sum(amount_iqd), 0) FROM tops WHERE undone = 'taken_back'),
        'by_staff', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'admin_user_id', st.admin_user_id,
                       'receipts_count', (SELECT count(*) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source IN ('qi_card', 'zain_cash')),
                       'receipts_iqd', (SELECT coalesce(sum(m.amount_iqd), 0) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source IN ('qi_card', 'zain_cash')),
                       'by_hand_count', (SELECT count(*) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source = 'by_hand'),
                       'by_hand_iqd', (SELECT coalesce(sum(m.amount_iqd), 0) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source = 'by_hand'),
                       'refused_count', (SELECT count(*) FROM decided d WHERE d.decided_by = st.admin_user_id AND d.outcome = 'rejected'),
                       'gifts_count', (SELECT count(*) FROM gifts g WHERE g.created_by = st.admin_user_id),
                       'gift_days', (SELECT coalesce(sum(g.gift_days), 0) FROM gifts g WHERE g.created_by = st.admin_user_id),
                       'gift_worth_iqd', (SELECT coalesce(sum(g.gift_worth_iqd), 0) FROM gifts g WHERE g.created_by = st.admin_user_id))
                     ORDER BY st.admin_user_id), '[]'::jsonb)
              FROM staff st),
        'gifts', (SELECT jsonb_build_object('count', count(*), 'days', coalesce(sum(gift_days), 0),
                                            'worth_iqd', coalesce(sum(gift_worth_iqd), 0)) FROM gifts),
        'refused_count', (SELECT count(*) FROM decided WHERE outcome = 'rejected'),
        'above_receipt_iqd', (SELECT coalesce(sum(credited_iqd - amount_iqd), 0) FROM decided
                               WHERE outcome = 'approved' AND credited_iqd > amount_iqd),
        'waiting_now', (SELECT count(*) FROM public.wallet_topup_requests r JOIN shops s ON s.id = r.tenant_id
                         WHERE r.decided_at IS NULL))
      INTO _result;

    RETURN _result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_money_in_day(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_in_day(date) TO service_role;

-- Only admin_money_in_day read it (20261224145225); the view above holds its rule.
DROP FUNCTION IF EXISTS public.admin_money_in_rows(timestamptz, timestamptz);

CREATE OR REPLACE FUNCTION public.admin_shops_needing_money(_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _rows jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shops_needing_money is service-role only' USING ERRCODE = '42501';
    END IF;

    -- The shop's own status, not tenant_effective_status: that one sees
    -- through a pause ('limited' reads as trial or active). A paused, on-hold
    -- or cancelled shop is listed only when its wallet is below zero (fees it
    -- already owes); it is not locked, renewing or running low, as renewal
    -- skips it.
    WITH shops AS (
        SELECT t.id, t.display_id, t.business_name, t.contact_phone, t.plan, t.trial_ends_at,
               t.status
          FROM public.tenants t
         WHERE NOT t.is_demo
           AND NOT coalesce(t.is_prospect, false)
           AND t.plan IS DISTINCT FROM 'internal'
    ),
    base AS (
        SELECT s.*,
               coalesce(w.balance_iqd, 0) AS balance,
               coalesce(public.wallet_daily_spend_iqd(s.id), 0) AS daily,
               l.reason AS lock_reason, l.since AS lock_since,
               sub.status AS sub_status, sub.current_period_end, sub.auto_renew,
               coalesce(public.subscription_price_iqd(s.id, coalesce(sub.pending_plan, sub.plan, s.plan)), 0) AS price,
               CASE WHEN s.status = 'trial' THEN coalesce(s.trial_ends_at, sub.current_period_end)
                    ELSE sub.current_period_end END AS due_at
          FROM shops s
          LEFT JOIN public.wallet w ON w.tenant_id = s.id
          LEFT JOIN LATERAL (SELECT bl.reason, bl.since FROM public.tenant_billing_lock(s.id) bl LIMIT 1) l ON true
          LEFT JOIN LATERAL (SELECT x.status, x.current_period_end, x.auto_renew, x.plan, x.pending_plan
                               FROM public.subscriptions x
                              WHERE x.tenant_id = s.id
                              ORDER BY x.created_at DESC
                              LIMIT 1) sub ON true
         WHERE s.status IN ('trial', 'active') OR coalesce(w.balance_iqd, 0) < 0
    ),
    judged AS (
        SELECT b.*,
               (b.status IN ('trial', 'active') AND b.lock_reason IS NOT NULL) AS is_locked,
               b.balance < 0 AS in_debt,
               (    b.status IN ('trial', 'active')
                AND b.lock_reason IS NULL
                AND coalesce(b.auto_renew, true)
                AND (b.status = 'trial' OR b.sub_status IN ('active', 'trialing'))
                AND b.due_at <= _now + interval '3 days'
                AND b.price > 0
                AND b.balance < b.price) AS renewing_short,
               (    b.lock_reason IS NULL
                AND b.status = 'active'
                AND b.daily > 0
                AND b.balance >= 0
                AND b.balance < 2 * b.daily) AS running_low
          FROM base b
    ),
    picked AS (
        SELECT j.*,
               CASE WHEN j.is_locked THEN 0 WHEN j.in_debt THEN 1 WHEN j.renewing_short THEN 2 ELSE 3 END AS rank
          FROM judged j
         WHERE j.is_locked OR j.in_debt OR j.renewing_short OR j.running_low
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', p.id,
               'display_id', p.display_id,
               'business_name', p.business_name,
               'contact_phone', p.contact_phone,
               'status', p.status::text,
               'plan', p.plan::text,
               'price_iqd', p.price,
               'balance_iqd', p.balance,
               'owed_iqd', greatest(-p.balance, 0),
               'short_iqd', CASE WHEN p.is_locked OR p.renewing_short THEN greatest(p.price - p.balance, 0)
                                 WHEN p.in_debt THEN -p.balance END,
               'daily_spend_iqd', p.daily,
               'renews_at', p.due_at,
               'renewal_off', coalesce(NOT p.auto_renew, false),
               'on_trial', p.status = 'trial',
               'lock_reason', CASE WHEN p.is_locked THEN p.lock_reason END,
               'lock_since', CASE WHEN p.is_locked THEN p.lock_since END,
               'reasons', to_jsonb(array_remove(ARRAY[
                    CASE WHEN p.is_locked THEN 'locked' END,
                    CASE WHEN p.in_debt THEN 'debt' END,
                    CASE WHEN p.renewing_short THEN 'renewing_short' END,
                    CASE WHEN p.running_low THEN 'running_low' END], NULL)),
               -- The first row that left the wallet below zero after the last
               -- one that left it at zero or above. A gift row moves no money
               -- (amount 0), so its balance_after says nothing of the wallet.
               'debt_since', CASE WHEN p.in_debt THEN (
                    SELECT min(x.created_at) FROM public.wallet_transactions x
                     WHERE x.tenant_id = p.id
                       AND x.type <> 'gift'
                       AND x.balance_after_iqd < 0
                       AND x.created_at > coalesce((
                            SELECT max(y.created_at) FROM public.wallet_transactions y
                             WHERE y.tenant_id = p.id AND y.type <> 'gift' AND y.balance_after_iqd >= 0), '-infinity')) END,
               'pending_receipt_iqd', (
                    SELECT sum(r.amount_iqd) FROM public.wallet_topup_requests r
                     WHERE r.tenant_id = p.id AND r.decided_at IS NULL),
               'last_topup', (
                    SELECT jsonb_build_object('at', x.created_at, 'amount_iqd', x.credited_iqd)
                      FROM public.admin_money_in_facts x
                     WHERE x.tenant_id = p.id AND x.undone IS NULL
                     ORDER BY x.created_at DESC LIMIT 1),
               'last_reminder', (
                    SELECT jsonb_build_object('at', a.created_at, 'admin_user_id', a.admin_user_id,
                                              'actor_email', a.actor_email)
                      FROM public.admin_activity_logs a
                     WHERE a.tenant_id = p.id AND a.action = 'money_reminder'
                     ORDER BY a.created_at DESC LIMIT 1))
             ORDER BY p.rank,
                      CASE WHEN p.rank = 0 THEN p.lock_since END NULLS LAST,
                      CASE WHEN p.rank = 1 THEN p.balance END,
                      CASE WHEN p.rank = 2 THEN p.due_at END,
                      CASE WHEN p.rank = 3 THEN p.balance - 2 * p.daily END,
                      p.display_id), '[]'::jsonb)
      INTO _rows
      FROM picked p;

    RETURN jsonb_build_object('checked_at', _now, 'shops', _rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_shops_needing_money(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shops_needing_money(timestamptz) TO service_role;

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

    v_line := format('Yesterday: %s, %s, %s IQD sales, %s IQD added to wallets. Today: %s, %s. %s',
        v_new_shops || CASE WHEN v_new_shops = 1 THEN ' new shop' ELSE ' new shops' END,
        v_orders || CASE WHEN v_orders = 1 THEN ' order' ELSE ' orders' END,
        to_char(round(v_sales), 'FM999,999,999,990'), to_char(round(v_money_in), 'FM999,999,999,990'),
        v_ending || CASE WHEN v_ending = 1 THEN ' trial ends' ELSE ' trials end' END,
        v_receipts || CASE WHEN v_receipts = 1 THEN ' receipt waiting' ELSE ' receipts waiting' END,
        CASE WHEN v_red IS NULL THEN 'All parts running.' ELSE 'Not working: ' || v_red || '.' END);

    INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
    VALUES ('brief', 'brief', p_now, v_today, v_line);
    PERFORM public.system_status_push('Good morning', v_line, 'morning-brief');
    RETURN v_line;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_morning_brief(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_morning_brief(timestamptz) TO service_role;
