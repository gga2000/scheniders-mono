-- Staff console, Merchants > Subscriptions view: where each customer shop
-- stands with its money, one state per shop, worked out in the database so
-- the chips, the numbers bar and the list cannot disagree and no count stops
-- at 1,000 rows.
--
-- The Merchants status chips read tenants.status, which stays 'trial' or
-- 'active' on a locked shop, so staff could not list "who owes us" or "whose
-- month renews with an empty wallet". These two functions are that list.
--
-- 1. admin_subscription_states(_now): one row per customer shop (never the
--    demo store or a prospect store). The first rule that fits names the state:
--      left           cancelled
--      on_hold        on hold (suspended)
--      internal       our own shops, never billed
--      unpaid_locked  tenant_billing_lock says 'unpaid'
--      trial_unpaid   tenant_billing_lock says 'trial_ended'
--      trial_ending   on trial, ends within 3 Baghdad days (the console's rule)
--      trial          on trial
--      renewal_off    renewal switched off: the month will not be charged
--      renew_short    renews within 7 days and the wallet is under the plan price
--      paying         a paid month covers now (paid_plan_months, the Paying page's rule)
--      free           active on days nobody paid for (free days, a gift, staff-converted)
--    A paused shop is what it was before the pause (tenant_effective_status).
-- 2. admin_subscription_desk(...): the view's one read: the bar's numbers over
--    every customer shop, a count per state for the shops the search and plan
--    filter keep, and one page of shops in a state, most urgent first.
--
-- Read only. Service role only.
-- Rollback: DROP FUNCTION public.admin_subscription_desk(text, text, text, integer, integer, timestamptz);
--           DROP FUNCTION public.admin_subscription_states(timestamptz);

CREATE FUNCTION public.admin_subscription_states(_now timestamptz DEFAULT now())
RETURNS TABLE (
    tenant_id uuid,
    state text,
    urgency integer,
    due_at timestamptz,
    plan_price_iqd integer,
    wallet_iqd numeric,
    short_iqd numeric,
    renews_at timestamptz,
    auto_renew boolean,
    pending_plan text,
    lock_since timestamptz,
    paying_since timestamptz,
    paid_now boolean
)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH paid AS (
        SELECT p.tenant_id, min(p.paid_at) AS first_paid_at, max(p.paid_until) AS paid_until
          FROM public.paid_plan_months() p
         GROUP BY p.tenant_id
    ),
    facts AS (
        SELECT t.id,
               t.plan,
               t.trial_ends_at,
               public.tenant_effective_status(t.status, t.restrictions) AS status,
               l.reason AS lock_reason,
               l.since AS lock_since,
               s.current_period_end,
               s.auto_renew,
               s.pending_plan::text AS pending_plan,
               coalesce(w.balance_iqd, 0) AS wallet_iqd,
               coalesce(pl.base_price_iqd, 0) AS plan_price_iqd,
               paid.first_paid_at,
               paid.paid_until
          FROM public.tenants t
          LEFT JOIN LATERAL public.tenant_billing_lock(t.id) l ON true
          LEFT JOIN LATERAL (
                SELECT sub.current_period_end, sub.auto_renew, sub.pending_plan
                  FROM public.subscriptions sub
                 WHERE sub.tenant_id = t.id
                 ORDER BY sub.created_at DESC
                 LIMIT 1
          ) s ON true
          LEFT JOIN public.wallet w ON w.tenant_id = t.id
          -- The next month is charged at the plan the shop moves to, when one waits.
          LEFT JOIN public.plan_limits pl ON pl.plan = coalesce(s.pending_plan, t.plan)
          LEFT JOIN paid ON paid.tenant_id = t.id
         WHERE NOT t.is_demo
           AND NOT t.is_prospect
    ),
    named AS (
        SELECT f.*,
               CASE
                   WHEN f.status = 'cancelled' THEN 'left'
                   WHEN f.status = 'suspended' THEN 'on_hold'
                   WHEN f.plan = 'internal' THEN 'internal'
                   WHEN f.lock_reason = 'unpaid' THEN 'unpaid_locked'
                   WHEN f.lock_reason = 'trial_ended' THEN 'trial_unpaid'
                   WHEN f.status = 'trial'
                        AND f.trial_ends_at IS NOT NULL
                        AND (f.trial_ends_at AT TIME ZONE 'Asia/Baghdad')::date <= (_now AT TIME ZONE 'Asia/Baghdad')::date + 3
                        THEN 'trial_ending'
                   WHEN f.status = 'trial' THEN 'trial'
                   WHEN f.auto_renew IS FALSE THEN 'renewal_off'
                   WHEN f.current_period_end <= _now + interval '7 days' AND f.wallet_iqd < f.plan_price_iqd THEN 'renew_short'
                   WHEN f.paid_until > _now THEN 'paying'
                   ELSE 'free'
               END AS state
          FROM facts f
    )
    SELECT n.id,
           n.state,
           CASE n.state
               WHEN 'unpaid_locked' THEN 1
               WHEN 'trial_unpaid' THEN 2
               WHEN 'renew_short' THEN 3
               WHEN 'trial_ending' THEN 4
               WHEN 'renewal_off' THEN 5
               WHEN 'trial' THEN 6
               WHEN 'free' THEN 7
               WHEN 'paying' THEN 8
               WHEN 'on_hold' THEN 9
               WHEN 'internal' THEN 10
               ELSE 11
           END,
           -- The day the state's clock points at: when the lock began, the trial ends, the month renews.
           CASE
               WHEN n.state IN ('unpaid_locked', 'trial_unpaid') THEN n.lock_since
               WHEN n.state IN ('trial_ending', 'trial') THEN n.trial_ends_at
               ELSE n.current_period_end
           END,
           n.plan_price_iqd,
           n.wallet_iqd,
           greatest(n.plan_price_iqd - n.wallet_iqd, 0),
           CASE WHEN n.status = 'active' THEN n.current_period_end END,
           n.auto_renew,
           n.pending_plan,
           n.lock_since,
           n.first_paid_at,
           coalesce(n.paid_until > _now, false)
      FROM named n
$function$;

REVOKE ALL ON FUNCTION public.admin_subscription_states(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_subscription_states(timestamptz) TO service_role;

COMMENT ON FUNCTION public.admin_subscription_states(timestamptz) IS
    'Staff console: one money state per customer shop (demo and prospect stores left out), with what the Subscriptions view shows of it.';

CREATE FUNCTION public.admin_subscription_desk(
    _state text DEFAULT NULL,
    _search text DEFAULT NULL,
    _plan text DEFAULT NULL,
    _limit integer DEFAULT 50,
    _offset integer DEFAULT 0,
    _now timestamptz DEFAULT now()
)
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
               t.trial_ends_at, t.created_at, public.merchant_code(t) AS code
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
                    'paying', count(*) FILTER (WHERE st.paid_now AND st.state IN ('paying', 'renew_short', 'renewal_off')),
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

REVOKE ALL ON FUNCTION public.admin_subscription_desk(text, text, text, integer, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_subscription_desk(text, text, text, integer, integer, timestamptz) TO service_role;

COMMENT ON FUNCTION public.admin_subscription_desk(text, text, text, integer, integer, timestamptz) IS
    'Staff console, Merchants > Subscriptions: the numbers bar, a count per money state and one page of shops, most urgent first.';