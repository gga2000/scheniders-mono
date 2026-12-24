-- The staff console's wrong numbers, found by recounting every page from raw
-- rows on a copy of the live database with 505 shops (24 Dec 2026).
--
-- 1. Merchants, "Paying shops": left out shops on hold or cancelled whose paid
--    month still runs, so it said fewer than the Paying page, the goal line and
--    staff pay. One rule now, paid_plan_months (admin_subscription_desk). "Plan
--    prices a month" still leaves them out: their next month is not charged.
-- 2. Payments, Today: a top-up staff took back was still counted as money in.
--    The rule lives in admin_money_in_rows (admin_money_in_day); the top-up
--    counts by day follow it (admin_income_stats).
-- 3. Trials, month numbers: a shop staff gave a free month was counted as lost,
--    and asked "why did it leave?", once its trial date passed (admin_trial_numbers).
-- 4. Grow, orders per sign-up door: counted practice and stock-take orders
--    (admin_grow_board).
-- 5. admin_mask_phone: two migrations of 16 Dec define it and the older one is
--    live. Restated as it is live, so the files and the database agree.
--
-- Reads only: no table, wallet or plan changes.

CREATE OR REPLACE FUNCTION public.admin_subscription_desk(_state text DEFAULT NULL::text, _search text DEFAULT NULL::text, _plan text DEFAULT NULL::text, _limit integer DEFAULT 50, _offset integer DEFAULT 0, _now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
    WITH states AS MATERIALIZED (
        SELECT * FROM public.admin_subscription_states(_now)
    ),
    q AS (
        SELECT nullif(lower(btrim(coalesce(_search, ''))), '') AS text
    ),
    -- The shops the search and the plan filter keep, whatever their state.
    kept AS (
        SELECT st.*, t.business_name, t.slug, t.plan::text AS plan, t.city, t.contact_phone, t.contact_email,
               t.trial_ends_at, t.created_at, public.merchant_code(t) AS code,
               t.branding ->> 'logo_url' AS logo_url, t.lock_orders_left
          FROM states st
          JOIN public.tenants t ON t.id = st.tenant_id
         CROSS JOIN q
         WHERE (_plan IS NULL OR t.plan::text = _plan)
           AND (q.text IS NULL
                OR position(q.text IN lower(coalesce(t.business_name, ''))) > 0
                OR position(q.text IN lower(coalesce(t.slug, ''))) > 0
                OR position(q.text IN lower(coalesce(t.contact_email, ''))) > 0
                OR position(replace(q.text, ' ', '') IN replace(coalesce(t.contact_phone, ''), ' ', '')) > 0
                OR position(q.text IN public.merchant_code(t)) > 0)
    ),
    page AS (
        SELECT k.*
          FROM kept k
         WHERE _state IS NULL OR k.state = _state
         ORDER BY k.urgency, k.due_at NULLS LAST, k.tenant_id
         LIMIT least(greatest(coalesce(_limit, 50), 1), 200)
        OFFSET greatest(coalesce(_offset, 0), 0)
    ),
    numbers AS (
        SELECT * FROM public.admin_merchant_list_stats(ARRAY(SELECT p.tenant_id FROM page p), _now)
    ),
    shops AS (
        SELECT p.urgency, p.due_at, p.tenant_id,
               jsonb_build_object(
                   'id', p.tenant_id,
                   'code', p.code,
                   'name', p.business_name,
                   'slug', p.slug,
                   'plan', p.plan,
                   'city', p.city,
                   'phone', p.contact_phone,
                   'email', p.contact_email,
                   'logo_url', p.logo_url,
                   'state', p.state,
                   'due_at', p.due_at,
                   'trial_ends_at', p.trial_ends_at,
                   'renews_at', p.renews_at,
                   'auto_renew', p.auto_renew,
                   'pending_plan', p.pending_plan,
                   'plan_price_iqd', p.plan_price_iqd,
                   'wallet_iqd', p.wallet_iqd,
                   'short_iqd', p.short_iqd,
                   'lock_since', p.lock_since,
                   'paying_since', p.paying_since,
                   'paid_now', p.paid_now,
                   'created_at', p.created_at,
                   'orders_30d', n.orders_30d,
                   'fees_30d', n.fees_30d,
                   'order_sparkline', n.order_sparkline,
                   'last_order_at', n.last_order_at,
                   'orders_total', (SELECT count(*) FROM public.admin_order_facts f WHERE f.tenant_id = p.tenant_id),
                   'products', (SELECT count(*) FROM public.products pr WHERE pr.tenant_id = p.tenant_id AND pr.is_archived IS NOT TRUE),
                   'team_members', coalesce(n.team_members, 0),
                   'prime_linked', EXISTS (SELECT 1 FROM public.prime_connections pc WHERE pc.tenant_id = p.tenant_id AND pc.is_active),
                   -- Orders the locked shop's store may still take (the plan's allowance until the first one); null when not locked.
                   'lock_orders_left', CASE WHEN p.state IN ('unpaid_locked', 'trial_unpaid')
                                            THEN coalesce(p.lock_orders_left, (SELECT pl.lock_order_allowance FROM public.plan_limits pl WHERE pl.plan::text = p.plan))
                                       END,
                   'last_seen_at', public.admin_shop_last_seen(p.tenant_id),
                   'owner_admin_id', o.admin_id,
                   'last_call', (
                       SELECT jsonb_build_object('at', c.created_at, 'by', c.admin_name, 'outcome', c.outcome)
                         FROM public.support_calls c
                        WHERE c.tenant_id = p.tenant_id
                        ORDER BY c.created_at DESC
                        LIMIT 1)
               ) AS shop
          FROM page p
          LEFT JOIN numbers n ON n.tenant_id = p.tenant_id
          LEFT JOIN public.support_shop_owners o ON o.tenant_id = p.tenant_id
    )
    SELECT jsonb_build_object(
        'total', (SELECT count(*) FROM kept k WHERE _state IS NULL OR k.state = _state),
        'counts', (SELECT coalesce(jsonb_object_agg(c.state, c.n), '{}'::jsonb)
                     FROM (SELECT k.state, count(*) AS n FROM kept k GROUP BY k.state) c),
        'all', (SELECT count(*) FROM kept),
        'bar', (SELECT jsonb_build_object(
                    'shops', count(*),
                    'paying', count(*) FILTER (WHERE st.paid_now),
                    'new_paying_30d', count(*) FILTER (WHERE st.paying_since > _now - interval '30 days'),
                    'plan_prices_iqd', coalesce(sum(st.plan_price_iqd) FILTER (WHERE st.paid_now AND st.state IN ('paying', 'renew_short', 'renewal_off')), 0),
                    'fees_30d_iqd', public.admin_fees_30d(ARRAY(SELECT s2.tenant_id FROM states s2), _now),
                    'renews_7d', count(*) FILTER (WHERE st.state IN ('paying', 'renew_short', 'free') AND st.renews_at <= _now + interval '7 days'),
                    'renews_7d_short', count(*) FILTER (WHERE st.state = 'renew_short'),
                    'locked', count(*) FILTER (WHERE st.state IN ('unpaid_locked', 'trial_unpaid')),
                    'trials', count(*) FILTER (WHERE st.state IN ('trial', 'trial_ending')),
                    'trials_ending', count(*) FILTER (WHERE st.state = 'trial_ending'))
                  FROM states st),
        'shops', (SELECT coalesce(jsonb_agg(s.shop ORDER BY s.urgency, s.due_at NULLS LAST, s.tenant_id), '[]'::jsonb) FROM shops s)
    )
$function$;

CREATE FUNCTION public.admin_money_in_rows(_from timestamptz, _to timestamptz)
RETURNS TABLE (amount_iqd numeric, created_by uuid, taken_back boolean, source text)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH shops AS (
        SELECT t.id FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    )
    SELECT CASE WHEN r.id IS NULL THEN w.amount_iqd ELSE least(w.amount_iqd, r.amount_iqd) END AS amount_iqd,
           w.created_by, false AS taken_back,
           CASE
               WHEN w.reference_id LIKE 'topup_request:%' AND w.payment_method IN ('qi_card', 'zain_cash')
                    THEN w.payment_method
               WHEN w.reference_id LIKE 'qi_payment:%' THEN 'qi_online'
               WHEN w.reference_id LIKE 'admin_topup:%' THEN 'by_hand'
               ELSE 'other'
           END AS source
      FROM public.wallet_transactions w
      JOIN shops s ON s.id = w.tenant_id
      LEFT JOIN public.wallet_topup_requests r
             ON w.reference_id = 'topup_request:' || r.id::text
            AND r.tenant_id = w.tenant_id
     WHERE w.type = 'topup'
       AND w.amount_iqd > 0
       -- A top-up staff took back within its 30 minutes never came in.
       AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions b WHERE b.reference_id = 'take_back:' || w.id)
       AND w.created_at >= _from AND w.created_at < _to
    UNION ALL
    SELECT w.amount_iqd, w.created_by, true, 'qi_online'
      FROM public.wallet_transactions w
      JOIN shops s ON s.id = w.tenant_id
     WHERE w.type = 'charge'
       AND w.reference_id LIKE 'qi_sandbox_reverse%'
       AND w.created_at >= _from AND w.created_at < _to
$function$;

REVOKE ALL ON FUNCTION public.admin_money_in_rows(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_in_rows(timestamptz, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_money_in_day(_day date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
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
    money_in AS (
        SELECT * FROM public.admin_money_in_rows(_from, _to)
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
              FROM (SELECT source, (count(*) FILTER (WHERE NOT taken_back))::integer AS n, sum(amount_iqd) AS iqd
                      FROM money_in GROUP BY source) x),
        'qi_test_reversed_iqd', (SELECT coalesce(sum(-amount_iqd), 0) FROM money_in WHERE taken_back),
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
    SELECT (wt.created_at AT TIME ZONE 'Asia/Baghdad') AS created_local, wt.amount_iqd
    FROM public.wallet_transactions wt
    CROSS JOIN clock c
    WHERE wt.type = 'topup'
      -- Money staff took back was never added.
      AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions b WHERE b.reference_id = 'take_back:' || wt.id)
      AND wt.created_at >= ((c.today - interval '89 days') AT TIME ZONE 'Asia/Baghdad')
      AND NOT EXISTS (SELECT 1 FROM public.tenants dt WHERE dt.id = wt.tenant_id AND dt.is_demo)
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

CREATE OR REPLACE FUNCTION public.admin_trial_numbers(_month date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    _from date;
    _to date;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_numbers is service-role only' USING ERRCODE = '42501';
    END IF;
    _from := date_trunc('month', coalesce(_month, _today))::date;
    _to := (_from + interval '1 month')::date;

    WITH shops AS (
        -- Every real shop, with where its trial stands. A shop counts as paid
        -- once it has one paid plan month (paid_plan_months, the rule the
        -- paying count uses). Lost: not paid, and its trial has ended or
        -- staff wrote why it left.
        SELECT t.id,
               t.display_id,
               t.business_name,
               (t.created_at AT TIME ZONE 'Asia/Baghdad')::date AS started_on,
               t.trial_ends_at,
               pm.paid_at,
               x.reason,
               coalesce(o.orders, 0) AS orders,
               fr.is_open,
               pm.paid_at IS NULL AND (x.tenant_id IS NOT NULL
                                       OR t.status::text = 'cancelled'
                                       OR (coalesce(t.trial_ends_at <= now(), false) AND NOT fr.is_open)) AS lost
          FROM public.tenants t
          LEFT JOIN LATERAL (
                SELECT min(p.paid_at) AS paid_at FROM public.paid_plan_months() p WHERE p.tenant_id = t.id
          ) pm ON true
          LEFT JOIN public.shop_exit_reasons x ON x.tenant_id = t.id
          -- A shop staff gave a free month (converted, or opened for free) has
          -- not left when its trial date passes: it works until those days end.
         CROSS JOIN LATERAL (
                SELECT t.status::text = 'active'
                       AND NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(t.id)) AS is_open
          ) fr
          LEFT JOIN LATERAL (
                SELECT count(*)::integer AS orders FROM public.admin_order_facts f WHERE f.tenant_id = t.id
          ) o ON true
         WHERE NOT t.is_demo
           AND NOT t.is_prospect
           AND t.plan IS DISTINCT FROM 'internal'
    ),
    month AS (
        SELECT * FROM shops WHERE started_on >= _from AND started_on < _to
    ),
    weeks AS (
        -- The last 8 weeks, Saturday to Friday as the Iraqi week runs.
        SELECT w.week_start
          FROM generate_series(0, 7) g(n)
         CROSS JOIN LATERAL (
                SELECT (_today - ((extract(dow FROM _today)::integer + 1) % 7) - 7 * (7 - g.n))::date AS week_start
         ) w
    )
    SELECT jsonb_build_object(
        'month', to_char(_from, 'YYYY-MM'),
        'started', (SELECT count(*) FROM month),
        'paid', (SELECT count(*) FROM month WHERE paid_at IS NOT NULL),
        'lost', (SELECT count(*) FROM month WHERE lost),
        'lost_no_order', (SELECT count(*) FROM month WHERE lost AND orders = 0),
        'running', (SELECT count(*) FROM month WHERE paid_at IS NULL AND NOT lost),
        'ending_in_3_days', (SELECT count(*) FROM month
                              WHERE paid_at IS NULL AND NOT lost AND trial_ends_at > now()
                                AND trial_ends_at < now() + interval '3 days'),
        'weeks', (SELECT jsonb_agg(jsonb_build_object(
                         'week_start', wk.week_start,
                         'started', (SELECT count(*) FROM shops s
                                      WHERE s.started_on >= wk.week_start AND s.started_on < wk.week_start + 7),
                         'paid', (SELECT count(*) FROM shops s
                                   WHERE s.started_on >= wk.week_start AND s.started_on < wk.week_start + 7
                                     AND s.paid_at IS NOT NULL)
                     ) ORDER BY wk.week_start) FROM weeks wk),
        -- Reasons written this month, whatever month the shop started in.
        'reasons', coalesce((SELECT jsonb_object_agg(r.reason, r.n) FROM (
                         SELECT x.reason, count(*) AS n
                           FROM public.shop_exit_reasons x
                           JOIN shops s ON s.id = x.tenant_id
                          WHERE (x.updated_at AT TIME ZONE 'Asia/Baghdad')::date >= _from
                            AND (x.updated_at AT TIME ZONE 'Asia/Baghdad')::date < _to
                          GROUP BY x.reason) r), '{}'::jsonb),
        -- Shops whose trial ended unpaid 7 days ago or more with no reason
        -- yet: the form asks staff for one (last 60 days only).
        'needs_reason', coalesce((SELECT jsonb_agg(jsonb_build_object(
                         'tenant_id', s.id, 'display_id', s.display_id, 'name', s.business_name,
                         'trial_ended_at', s.trial_ends_at, 'orders', s.orders) ORDER BY s.trial_ends_at DESC)
                           FROM shops s
                          WHERE s.paid_at IS NULL AND s.reason IS NULL AND NOT s.is_open
                            AND s.trial_ends_at <= now() - interval '7 days'
                            AND s.trial_ends_at > now() - interval '60 days'), '[]'::jsonb)
    ) INTO _result;
    RETURN _result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_grow_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _now constant timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_grow_board is service-role only' USING ERRCODE = '42501';
    END IF;

    RETURN (
        WITH paid AS (
            SELECT p.tenant_id, p.paid_at, p.paid_until FROM public.paid_plan_months() p
        ),
        open_shops AS (
            SELECT s.tenant_id, s.status, s.plan FROM public.plan_control_shops() s
        ),
        every_shop AS (
            SELECT t.id, t.created_at, t.signup_source, t.signup_detail,
                   CASE WHEN EXISTS (SELECT 1 FROM public.leads l WHERE l.converted_tenant_id = t.id) THEN 'staff'
                        ELSE coalesce(t.signup_source, 'unknown') END AS door,
                   EXISTS (SELECT 1 FROM paid p WHERE p.tenant_id = t.id) AS ever_paid,
                   (SELECT count(*) FROM public.orders o
                     WHERE o.tenant_id = t.id
                       AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)) AS orders
              FROM public.tenants t
             WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
        )
        SELECT jsonb_build_object(
            'read_at', _now,
            'next_send_at', public.shop_message_next_at(_now),
            'paying_now', (SELECT count(DISTINCT p.tenant_id) FROM paid p WHERE p.paid_at <= _now AND p.paid_until > _now),
            'paying_4w_ago', (SELECT count(DISTINCT p.tenant_id) FROM paid p
                               WHERE p.paid_at <= _now - interval '28 days' AND p.paid_until > _now - interval '28 days'),
            'shops', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'tenant_id', t.id,
                           'display_id', t.display_id,
                           'name', t.business_name,
                           'status', o.status,
                           'plan', o.plan,
                           'trial_ends_at', t.trial_ends_at,
                           'created_at', t.created_at,
                           'paying', EXISTS (SELECT 1 FROM paid p WHERE p.tenant_id = t.id
                                               AND p.paid_at <= _now AND p.paid_until > _now),
                           'has_owner', public.shop_message_owner(t.id) IS NOT NULL,
                           'orders', coalesce(e.orders, 0),
                           'published', coalesce(t.store_config_rev, 0) > 0
                       ) ORDER BY t.created_at DESC, t.id)
                  FROM open_shops o JOIN public.tenants t ON t.id = o.tenant_id
                  LEFT JOIN every_shop e ON e.id = t.id
            ), '[]'::jsonb),
            'doors', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'door', d.door, 'shops', d.shops, 'paid', d.paid, 'orders', d.orders,
                           'details', d.details) ORDER BY d.shops DESC, d.door)
                  FROM (
                        SELECT e.door, count(*)::integer AS shops,
                               count(*) FILTER (WHERE e.ever_paid)::integer AS paid,
                               coalesce(sum(e.orders), 0)::integer AS orders,
                               coalesce((SELECT jsonb_agg(jsonb_build_object('detail', x.signup_detail, 'shops', x.n)
                                                          ORDER BY x.n DESC, x.signup_detail)
                                           FROM (SELECT e2.signup_detail, count(*)::integer AS n
                                                   FROM every_shop e2
                                                  WHERE e2.door = e.door AND e2.signup_detail IS NOT NULL
                                                  GROUP BY e2.signup_detail
                                                  ORDER BY count(*) DESC, e2.signup_detail
                                                  LIMIT 5) x), '[]'::jsonb) AS details
                          FROM every_shop e
                         GROUP BY e.door
                  ) d
            ), '[]'::jsonb),
            'messages', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'id', m.id, 'body', m.body, 'group_label', m.group_label,
                           'shops', cardinality(m.tenant_ids),
                           'tested_at', m.tested_at, 'sent_at', m.sent_at,
                           'by', coalesce(a.display_name, a.email),
                           'reached', m.shops_reached,
                           'opened', (SELECT count(*) FROM public.shop_message_recipients r
                                        JOIN public.notifications n ON n.id = r.notification_id
                                       WHERE r.message_id = m.id
                                         AND (EXISTS (SELECT 1 FROM public.notification_user_state us
                                                       WHERE us.notification_id = r.notification_id
                                                         AND us.user_id = r.user_id AND us.read_at IS NOT NULL)
                                              OR EXISTS (SELECT 1 FROM public.notification_feed_state fs
                                                          WHERE fs.user_id = r.user_id
                                                            AND fs.read_before >= n.created_at)))
                       ) ORDER BY m.id DESC)
                  FROM (SELECT * FROM public.shop_messages ORDER BY id DESC LIMIT 20) m
                  LEFT JOIN public.admin_users a ON a.user_id = m.created_by
            ), '[]'::jsonb)
        )
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_mask_phone(_phone text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN _phone IS NULL OR btrim(_phone) = '' THEN NULL
        WHEN length(public.search_fold_phone(_phone)) < 8 THEN '•••'
        ELSE '0' || left(public.search_fold_phone(_phone), 3) || ' ••• ' || right(public.search_fold_phone(_phone), 4)
    END
$function$;
