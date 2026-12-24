-- Money audit round 1 (B3): a shop's own WhatsApp message (15,000 once,
-- custom_wa:) is our income, less its refund (custom_wa_refund:). Both fell to
-- 'other', which Revenue calls corrections and test reversals, so no fee total
-- counted them.
--
-- one_time marks such a charge: the shop window's "fees a day" is the pace
-- the wallet empties at, and a single 15,000 would say the money ends tomorrow.
--
-- The Dashboard's income numbers (admin_income_stats) also take the top-up
-- card's money from admin_money_in_facts (20261224150200), so apply that first.
--
-- Rollback: the view and function bodies from 20261116093612, 20261117063706
-- (income) and 20261216030000 (DROP VIEW first: a view cannot lose a column in place).

CREATE OR REPLACE VIEW public.admin_income_facts
WITH (security_invoker = true) AS
SELECT
    wt.id,
    wt.tenant_id,
    wt.created_at,
    (wt.created_at AT TIME ZONE 'Asia/Baghdad') AS created_local,
    -- The ledger stores a charge as a negative amount and a refund as a
    -- positive one: a fee counts plus, the refund of it counts minus.
    -wt.amount_iqd AS amount_iqd,
    CASE
        WHEN wt.reference_id LIKE 'subscription:%'
          OR wt.reference_id LIKE 'plan_change:%'
          OR wt.reference_id LIKE 'addon:%' THEN 'subscription'
        WHEN wt.reference_id LIKE 'delivered:%' THEN 'orders'
        WHEN wt.reference_id LIKE 'whatsapp:%'
          OR wt.reference_id LIKE 'custom_wa:%'
          OR wt.reference_id LIKE 'custom_wa_refund:%' THEN 'whatsapp'
        ELSE 'other'
    END AS kind,
    coalesce(wt.reference_id LIKE 'custom_wa:%' OR wt.reference_id LIKE 'custom_wa_refund:%', false) AS one_time
FROM public.wallet_transactions wt
WHERE wt.type IN ('charge', 'refund');

COMMENT ON VIEW public.admin_income_facts IS
    'Our fees for the staff console: wallet charges less their refunds, sorted into subscription (plan, upgrade, add-on), orders, whatsapp (messages and a shop''s own message, which is one_time) and other. Service role only.';

REVOKE ALL ON public.admin_income_facts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_income_facts TO service_role;

CREATE OR REPLACE FUNCTION public.admin_shop_window_facts(_tenant_id uuid, _now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_from timestamptz;
    v_balance numeric;
    v_first_fee timestamptz;
    v_fees numeric;
    v_fee_days integer;
    v_span integer;
    v_daily numeric;
    v_wallet jsonb;
    v_owner uuid;
    v_owner_email text;
    v_seen timestamptz;
    v_members uuid[];
    v_days jsonb;
    v_receipt jsonb;
    v_chat jsonb;
    v_call_back jsonb;
    v_other jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_window_facts is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _tenant_id) THEN
        RETURN NULL;
    END IF;

    -- ── Wallet: days left at the shop's own pace ──
    v_from := ((v_today - 13)::timestamp AT TIME ZONE 'Asia/Baghdad');
    SELECT w.balance_iqd INTO v_balance FROM public.wallet w WHERE w.tenant_id = _tenant_id;

    SELECT min(f.created_at) INTO v_first_fee
      FROM public.admin_income_facts f
     WHERE f.tenant_id = _tenant_id AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time AND f.amount_iqd > 0;

    SELECT coalesce(sum(f.amount_iqd), 0), count(DISTINCT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date)
      INTO v_fees, v_fee_days
      FROM public.admin_income_facts f
     WHERE f.tenant_id = _tenant_id
       AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time
       AND f.created_at >= v_from
       AND f.created_at <= _now;

    -- The days the average is over: 14, or fewer when the first fee is newer.
    v_span := CASE WHEN v_first_fee IS NULL THEN 0
                   ELSE least(14, v_today - (v_first_fee AT TIME ZONE 'Asia/Baghdad')::date + 1) END;
    v_daily := CASE WHEN v_span > 0 AND v_fees > 0 THEN round(v_fees / v_span) END;

    v_wallet := jsonb_build_object(
        'balance_iqd', coalesce(v_balance, 0),
        'fees_14d_iqd', v_fees,
        'fee_days', v_fee_days,
        'first_fee_at', v_first_fee,
        'daily_iqd', v_daily,
        'state', CASE
                     WHEN v_balance IS NULL THEN 'no_wallet'
                     WHEN v_first_fee IS NULL OR v_span < 3 THEN 'too_early'
                     WHEN v_fees <= 0 THEN 'no_fees'
                     ELSE 'ok'
                 END,
        'days_left', CASE
                         WHEN v_balance IS NULL OR v_first_fee IS NULL OR v_span < 3 OR v_fees <= 0 THEN NULL
                         ELSE greatest(0, floor(v_balance / greatest(v_daily, 1)))::integer
                     END,
        -- Fees per Baghdad day, oldest first: the tile's small bars.
        'by_day', (SELECT jsonb_agg(coalesce(d.fees, 0) ORDER BY g.day)
                     FROM generate_series(v_today - 13, v_today, interval '1 day') AS g(day)
                     LEFT JOIN (SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, sum(f.amount_iqd) AS fees
                                  FROM public.admin_income_facts f
                                 WHERE f.tenant_id = _tenant_id AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time
                                   AND f.created_at >= v_from AND f.created_at <= _now
                                 GROUP BY 1) d ON d.day = g.day::date)
    );

    -- ── Owner: the person who signed the shop up ──
    -- Members are 'admin' or 'employee'; the first admin to join, as the
    -- shop delete record names it (20261203215451). Staff and support-viewer
    -- logins added to a shop are never its owner.
    SELECT tm.user_id, u.email INTO v_owner, v_owner_email
      FROM public.tenant_members tm
      JOIN auth.users u ON u.id = tm.user_id
     WHERE tm.tenant_id = _tenant_id
       AND tm.role = 'admin'
       AND tm.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id)
     ORDER BY tm.joined_at NULLS LAST, tm.invited_at NULLS LAST, tm.user_id
     LIMIT 1;

    SELECT array_agg(tm.user_id) INTO v_members
      FROM public.tenant_members tm
     WHERE tm.tenant_id = _tenant_id
       AND tm.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id);

    SELECT max(u.last_sign_in_at) INTO v_seen
      FROM auth.users u WHERE u.id = ANY (coalesce(v_members, '{}'));

    -- Seven Baghdad days, oldest first: did anyone in the shop do anything?
    SELECT jsonb_agg(
               EXISTS (SELECT 1 FROM auth.users u
                        WHERE u.id = ANY (coalesce(v_members, '{}'))
                          AND (u.last_sign_in_at AT TIME ZONE 'Asia/Baghdad')::date = g.day::date)
            OR EXISTS (SELECT 1 FROM public.activity_logs l
                        WHERE l.tenant_id = _tenant_id
                          AND l.user_id = ANY (coalesce(v_members, '{}'))
                          AND l.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND l.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
            OR EXISTS (SELECT 1 FROM public.order_events e
                        WHERE e.tenant_id = _tenant_id
                          AND e.actor_id = ANY (coalesce(v_members, '{}'))
                          AND e.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND e.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
            OR EXISTS (SELECT 1 FROM public.support_messages m
                        WHERE m.tenant_id = _tenant_id
                          AND m.sender_kind = 'merchant'
                          AND m.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND m.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
             ORDER BY g.day)
      INTO v_days
      FROM generate_series(v_today - 6, v_today, interval '1 day') AS g(day);

    -- The other shops the owner's login opens: changing its email moves them too.
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', public.merchant_code(t), 'name', t.business_name)
                              ORDER BY t.created_at), '[]'::jsonb)
      INTO v_other
      FROM public.tenant_members tm
      JOIN public.tenants t ON t.id = tm.tenant_id
     WHERE tm.user_id = v_owner
       AND tm.status = 'active'
       AND tm.tenant_id <> _tenant_id;

    -- ── A receipt nobody decided yet: the oldest first ──
    SELECT jsonb_build_object(
               'waiting', count(*) OVER (),
               'id', r.id,
               'amount_iqd', r.amount_iqd,
               'sent_at', r.created_at)
      INTO v_receipt
      FROM public.wallet_topup_requests r
     WHERE r.tenant_id = _tenant_id AND r.decided_at IS NULL
     ORDER BY r.created_at
     LIMIT 1;

    -- ── Support questions not solved: the one waiting longest first ──
    SELECT jsonb_build_object(
               'open', count(*) OVER (),
               'id', c.id,
               'waiting_since', c.waiting_since,
               'last_from', c.last_sender_kind,
               'preview', left(c.last_message_preview, 140))
      INTO v_chat
      FROM public.support_cases c
     WHERE c.tenant_id = _tenant_id AND c.status <> 'solved'
     ORDER BY c.waiting_since NULLS LAST, c.last_message_at DESC NULLS LAST
     LIMIT 1;

    -- ── The call a staff member promised, if one waits ──
    SELECT jsonb_build_object('task_id', s.id, 'due_at', s.due_at)
      INTO v_call_back
      FROM public.support_tasks s
     WHERE s.tenant_id = _tenant_id AND s.kind = 'staff_call_back' AND s.done_at IS NULL
     ORDER BY s.due_at
     LIMIT 1;

    RETURN jsonb_build_object(
        'wallet', v_wallet,
        'owner', jsonb_build_object(
            'user_id', v_owner,
            'email', v_owner_email,
            'last_seen_at', v_seen,
            'active_days', coalesce(v_days, '[]'::jsonb),
            'other_shops', coalesce(v_other, '[]'::jsonb)),
        'receipt', v_receipt,
        'chat', v_chat,
        'call_back', v_call_back
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_income_stats(_now timestamp with time zone DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
WITH clock AS (
    SELECT date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad') AS today,
           date_trunc('month', _now AT TIME ZONE 'Asia/Baghdad') AS month_start
),
i AS (
    SELECT v.tenant_id, v.kind, v.amount_iqd, v.created_local, v.kind <> 'other' AS is_fee
    FROM public.admin_income_facts v
),
months AS (
    SELECT g.i, c.month_start - make_interval(months => 11 - g.i) AS m
    FROM clock c
    CROSS JOIN generate_series(0, 11) AS g(i)
),
days7 AS (
    SELECT g.i, (c.today - make_interval(days => 6 - g.i))::date AS d
    FROM clock c
    CROSS JOIN generate_series(0, 6) AS g(i)
),
monthly AS (
    SELECT jsonb_agg(jsonb_build_object(
               'month', to_char(m.m, 'YYYY-MM'),
               'subscription', coalesce(x.subscription, 0),
               'orders', coalesce(x.orders, 0),
               'whatsapp', coalesce(x.whatsapp, 0),
               'other', coalesce(x.other, 0)
           ) ORDER BY m.i) AS arr
    FROM months m
    LEFT JOIN (
        SELECT date_trunc('month', i.created_local) AS m,
               sum(i.amount_iqd) FILTER (WHERE i.kind = 'subscription') AS subscription,
               sum(i.amount_iqd) FILTER (WHERE i.kind = 'orders') AS orders,
               sum(i.amount_iqd) FILTER (WHERE i.kind = 'whatsapp') AS whatsapp,
               sum(i.amount_iqd) FILTER (WHERE i.kind = 'other') AS other
        FROM i
        GROUP BY 1
    ) x ON x.m = m.m
),
by_plan AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('month', to_char(x.m, 'YYYY-MM'), 'plan', x.plan, 'amount', x.amount)
                              ORDER BY x.m, x.plan), '[]'::jsonb) AS arr
    FROM (
        SELECT date_trunc('month', i.created_local) AS m,
               coalesce(t.plan::text, 'unknown') AS plan,
               sum(i.amount_iqd) AS amount
        FROM i
        LEFT JOIN public.tenants t ON t.id = i.tenant_id
        CROSS JOIN clock c
        WHERE i.is_fee AND i.created_local >= c.month_start - interval '11 months'
        GROUP BY 1, 2
    ) x
),
by_plan90 AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('plan', x.plan, 'amount', x.amount)
                              ORDER BY x.amount DESC, x.plan), '[]'::jsonb) AS arr
    FROM (
        SELECT coalesce(t.plan::text, 'unknown') AS plan, sum(i.amount_iqd) AS amount
        FROM i
        LEFT JOIN public.tenants t ON t.id = i.tenant_id
        CROSS JOIN clock c
        WHERE i.is_fee AND i.created_local >= c.today - interval '89 days'
        GROUP BY 1
    ) x
),
-- Customer shops grouped by the Baghdad month they signed up; fees in month
-- 0 to 5 of their life. The six newest cohorts. The demo store and prospect
-- stores (built by staff for a lead, not signed up) are not customers.
cohort_shops AS (
    SELECT t.id, date_trunc('month', t.created_at AT TIME ZONE 'Asia/Baghdad') AS cohort
    FROM public.tenants t
    WHERE NOT t.is_demo AND NOT t.is_prospect
),
cohort_sizes AS (
    SELECT cs.cohort, count(*) AS tenants
    FROM cohort_shops cs
    GROUP BY 1
    ORDER BY 1 DESC
    LIMIT 6
),
cohort_income AS (
    SELECT s.cohort,
           ((extract(year FROM date_trunc('month', i.created_local)) - extract(year FROM s.cohort)) * 12
            + extract(month FROM date_trunc('month', i.created_local)) - extract(month FROM s.cohort))::int AS age_months,
           sum(i.amount_iqd) AS amount
    FROM i
    JOIN cohort_shops cs ON cs.id = i.tenant_id
    JOIN cohort_sizes s ON s.cohort = cs.cohort
    WHERE i.is_fee
    GROUP BY 1, 2
),
cohorts AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'cohort', to_char(s.cohort, 'YYYY-MM'),
               'tenants', s.tenants,
               'months', (SELECT jsonb_agg(coalesce(ci.amount, 0) ORDER BY g.o)
                          FROM generate_series(0, 5) AS g(o)
                          LEFT JOIN cohort_income ci ON ci.cohort = s.cohort AND ci.age_months = g.o)
           ) ORDER BY s.cohort), '[]'::jsonb) AS arr
    FROM cohort_sizes s
),
by_tenant AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('tenantId', x.tenant_id, 'amount', x.amount)
                              ORDER BY x.amount DESC, x.tenant_id), '[]'::jsonb) AS arr
    FROM (SELECT i.tenant_id, sum(i.amount_iqd) AS amount FROM i WHERE i.is_fee GROUP BY 1) x
),
fees_daily AS (
    SELECT jsonb_agg(coalesce(x.iqd, 0) ORDER BY d.i) AS arr
    FROM days7 d
    LEFT JOIN (
        SELECT i.created_local::date AS d, sum(i.amount_iqd) AS iqd
        FROM i
        CROSS JOIN clock c
        WHERE i.is_fee AND i.created_local >= c.today - interval '6 days'
        GROUP BY 1
    ) x ON x.d = d.d
),
topups AS (
    SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad') AS created_local, f.amount_iqd
    FROM public.admin_money_in_facts f
    CROSS JOIN clock c
    WHERE f.undone IS NULL
      AND f.created_at >= ((c.today - interval '89 days') AT TIME ZONE 'Asia/Baghdad')
),
topups_daily AS (
    SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY d.i) AS arr
    FROM days7 d
    LEFT JOIN (SELECT tu.created_local::date AS d, count(*) AS n FROM topups tu GROUP BY 1) x ON x.d = d.d
),
topups_dow AS (
    SELECT jsonb_agg(jsonb_build_object('dow', g.dow, 'count', coalesce(x.n, 0), 'total', coalesce(x.total, 0))
                     ORDER BY g.dow) AS arr
    FROM generate_series(0, 6) AS g(dow)
    LEFT JOIN (
        SELECT extract(dow FROM tu.created_local)::int AS dow, count(*) AS n, sum(tu.amount_iqd) AS total
        FROM topups tu
        GROUP BY 1
    ) x ON x.dow = g.dow
)
SELECT jsonb_build_object(
    'today', (SELECT to_char(c.today, 'YYYY-MM-DD') FROM clock c),
    'monthly', (SELECT arr FROM monthly),
    'byPlan', (SELECT arr FROM by_plan),
    'byPlan90', (SELECT arr FROM by_plan90),
    'cohorts', (SELECT arr FROM cohorts),
    'byTenant', (SELECT arr FROM by_tenant),
    'feesDaily7', (SELECT arr FROM fees_daily),
    'topups', jsonb_build_object('daily7', (SELECT arr FROM topups_daily), 'byDow', (SELECT arr FROM topups_dow))
);
$function$;

REVOKE ALL ON FUNCTION public.admin_income_stats(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_income_stats(timestamptz) TO service_role;
