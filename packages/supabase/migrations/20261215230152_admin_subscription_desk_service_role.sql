-- Staff console, Merchants > Subscriptions: the list loads again.
--
-- 20261214195339 made admin_subscription_desk read auth.users for "last signed
-- in". The console calls it as the service role, which may not read auth.users,
-- so every read failed with "permission denied for table users" and the screen
-- said it could not load (Ali, 16 Dec). It passed its checks only because they
-- ran as the database owner.
--
-- The sign-in time now comes from one small definer function that returns a
-- single timestamp per shop and nothing else of auth.users. The desk itself
-- stays an invoker function and keeps its answer, arguments and grants.
-- Service role only. Read only.
-- Rollback: DROP FUNCTION public.admin_shop_last_seen(uuid) after running the
-- desk body from 20261213193249_admin_subscription_desk.sql again.

CREATE OR REPLACE FUNCTION public.admin_shop_last_seen(_tenant_id uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT max(u.last_sign_in_at)
      FROM public.tenant_members m
      JOIN auth.users u ON u.id = m.user_id
     WHERE m.tenant_id = _tenant_id
       AND m.status = 'active'
$function$;

COMMENT ON FUNCTION public.admin_shop_last_seen(uuid) IS
    'When any active member of the shop last signed in (auth.users.last_sign_in_at). Staff console only: service role.';

REVOKE ALL ON FUNCTION public.admin_shop_last_seen(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_last_seen(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_subscription_desk(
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