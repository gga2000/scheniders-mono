-- Money audit round 1: the money check sees months and totals (B12), and the
-- plans page counts who really pays (B15).
--
-- 1. admin_money_check looked only for a charge on an open month. New kinds:
--      month_wrong_amount  a month charged at another price than the plan's on
--                          the day it started, plus add-ons. Add-ons keep no
--                          history, so where they may have changed since, only
--                          a charge under the plan's own price is reported.
--      month_twice         a month charged while an earlier paid one still ran.
--      wallet_totals       a wallet whose "charged" or "topped up" total is not
--                          the sum of its ledger.
--    The console names every kind (apps/admin/lib/money-check.ts), so that
--    code must be live before this file is applied.
-- 2. "Paying" on the plans page and in a price change's dry run is a shop with
--    a paid month running (paid_plan_months, as Grow and Subscriptions count
--    it), not any shop with an open period: free days are not paid.
--
-- Read only. Rollback: the three bodies from 20261216060100_plan_control.sql.

CREATE OR REPLACE FUNCTION public.admin_money_check(_since timestamptz DEFAULT NULL::timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET statement_timeout = '60s'
AS $function$
DECLARE
    _rules_from constant timestamptz := '2026-11-16 05:00:00+00';
    _from timestamptz := greatest(coalesce(_since, now() - interval '45 days'), '2026-11-16 05:00:00+00'::timestamptz);
    _issues jsonb;
    _shops integer;
    _orders integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_check is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT count(*) INTO _shops FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false);

    WITH shops AS (
        SELECT t.id, t.display_id, t.business_name, t.plan,
               public.tenant_effective_status(t.status, t.restrictions)::text AS status,
               public.plan_order_fee(t.id, t.plan) AS order_price, pl.trial_whatsapp_cap AS trial_cap
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    ),
    recent_orders AS (
        SELECT s.id AS tenant_id, s.plan, s.status AS shop_status, s.order_price,
               x.o AS orow, (x.o).id AS id, (x.o).order_id AS order_no, (x.o).status AS status,
               (x.o).updated_at AS updated_at
          FROM shops s
         CROSS JOIN LATERAL (
                SELECT o FROM public.orders o
                 WHERE o.tenant_id = s.id
                   AND o.updated_at >= _from
                   AND o.created_at >= _rules_from
         ) x
    ),
    fee_rows AS (
        SELECT w.tenant_id,
               split_part(substring(w.reference_id FROM 11), '#', 1) AS order_ref,
               count(*) FILTER (WHERE w.type = 'charge') AS charged,
               count(*) FILTER (WHERE w.type = 'refund') AS given_back,
               (array_agg(-w.amount_iqd ORDER BY w.created_at DESC) FILTER (WHERE w.type = 'charge'))[1] AS last_fee,
               max(w.created_at) FILTER (WHERE w.type = 'charge') AS last_fee_at
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
         WHERE w.reference_id LIKE 'delivered:%'
           AND w.type IN ('charge', 'refund')
           AND w.created_at >= _rules_from
         GROUP BY 1, 2
    ),
    fees AS (
        SELECT r.*, coalesce(f.charged, 0) - coalesce(f.given_back, 0) AS held, f.last_fee, f.last_fee_at,
               r.status IN ('delivered', 'completed') AS delivered,
               (    r.status IN ('delivered', 'completed')
                -- The free return of charge_delivered_order.
                AND NOT (coalesce((r.orow).is_return, false) AND (r.orow).original_order_id IS NOT NULL
                         AND coalesce((r.orow).price, 0) <= 0)
                AND coalesce((r.orow).billing_phase, '') NOT IN ('trial', 'trial_locked')
                AND public.order_is_billable(r.orow)
                AND r.plan IS DISTINCT FROM 'internal'
                AND r.shop_status IS DISTINCT FROM 'trial'
                AND coalesce(r.order_price, 0) > 0) AS due
          FROM recent_orders r
          LEFT JOIN fee_rows f ON f.tenant_id = r.tenant_id AND f.order_ref = r.id::text
    ),
    fee_issues AS (
        SELECT CASE
                   WHEN f.due AND f.held <= 0 THEN 'fee_missing'
                   WHEN f.held > 1 THEN 'fee_twice'
                   -- Kept on purpose while Prime says the parcel was delivered.
                   WHEN NOT f.delivered AND f.held > 0 AND NOT EXISTS (
                            SELECT 1 FROM public.prime_shipments ps
                             WHERE ps.order_id = f.id
                               AND ps.shipment_status IN ('DELIVERED', 'DELIVERED_CHANGE_PRICE'))
                        THEN 'fee_not_returned'
                   WHEN f.delivered AND NOT f.due AND f.held > 0 THEN 'fee_on_free_order'
                   WHEN f.due AND f.held = 1 AND f.last_fee IS DISTINCT FROM f.order_price
                        AND NOT EXISTS (SELECT 1 FROM public.subscription_plan_changes c
                                         WHERE c.tenant_id = f.tenant_id AND c.changed_at >= f.last_fee_at)
                        AND NOT public.plan_order_fee_was(f.plan, f.last_fee, f.last_fee_at)
                        THEN 'fee_wrong_amount'
               END AS kind,
               f.tenant_id, coalesce(f.order_no, f.id::text) AS ref,
               CASE WHEN f.due THEN f.order_price ELSE 0 END AS expected_iqd,
               coalesce(f.last_fee, 0) * greatest(f.held, 0) AS found_iqd,
               f.updated_at AS at
          FROM fees f
    ),
    month_issues AS (
        SELECT CASE WHEN EXISTS (SELECT 1 FROM public.leads l
                                  WHERE l.converted_tenant_id = s.id
                                    AND l.converted_at BETWEEN sub.current_period_start - interval '1 minute'
                                                           AND sub.current_period_start + interval '1 minute')
                    THEN 'month_from_lead' ELSE 'month_unexplained' END AS kind,
               s.id AS tenant_id, sub.id::text AS ref,
               public.subscription_price_iqd(s.id, sub.plan) AS expected_iqd,
               0::numeric AS found_iqd,
               sub.current_period_start AS at
          FROM shops s
          JOIN public.subscriptions sub ON sub.tenant_id = s.id
         WHERE s.status = 'active'
           AND s.plan IS DISTINCT FROM 'internal'
           AND sub.plan IS DISTINCT FROM 'internal'
           AND sub.status = 'active'
           AND sub.current_period_end > now()
           AND sub.current_period_start >= _rules_from
           AND coalesce(public.subscription_price_iqd(s.id, sub.plan), 0) > 0
           -- Paid: the renewal charges the month it opens, at most a day
           -- after its start (once-a-day job) or at its start (paid late).
           AND NOT EXISTS (
                SELECT 1 FROM public.wallet_transactions w
                 WHERE w.tenant_id = s.id
                   AND w.type = 'charge'
                   AND w.reference_id LIKE 'subscription:' || sub.id::text || ':%'
                   AND w.created_at BETWEEN sub.current_period_start - interval '1 minute'
                                        AND sub.current_period_start + interval '1 day 1 hour')
           -- Given: a logged staff step that set this very end.
           AND NOT EXISTS (
                SELECT 1 FROM public.admin_activity_logs a
                 WHERE a.tenant_id = s.id
                   AND a.action IN ('convert_trial', 'extend_subscription', 'force_unlock')
                   AND coalesce(a.details ->> 'current_period_end', a.details ->> 'period_end')::timestamptz
                       = sub.current_period_end)
    ),
    -- Every charged month with the days it bought (paid_plan_months' rule).
    paid_months AS (
        SELECT DISTINCT ON (w.id)
               w.id, w.tenant_id, w.created_at, -w.amount_iqd AS paid_iqd,
               pl.plan, m.month_end - interval '30 days' AS month_start, m.month_end
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
          JOIN public.paid_plan_months() m ON m.tenant_id = w.tenant_id AND m.paid_at = w.created_at
          LEFT JOIN public.plan_limits pl
                 ON pl.plan::text = substring(w.description FROM '^Monthly subscription - ([a-z]+) plan$')
         WHERE w.type = 'charge'
           AND w.reference_id LIKE 'subscription:%'
           AND w.created_at >= _rules_from
         ORDER BY w.id
    ),
    month_prices AS (
        SELECT p.id, p.tenant_id, p.created_at, p.paid_iqd,
               public.plan_base_price_at(p.plan, p.month_start) AS base_iqd,
               public.subscription_price_at(p.tenant_id, p.plan, p.month_start) AS full_iqd,
               -- The add-ons of that month are still known: the shop's latest
               -- month, and none changed since it was charged.
               NOT EXISTS (SELECT 1 FROM paid_months later
                            WHERE later.tenant_id = p.tenant_id AND later.created_at > p.created_at)
               AND NOT EXISTS (SELECT 1 FROM public.tenant_addons a
                                WHERE a.tenant_id = p.tenant_id AND a.updated_at > p.created_at) AS addons_known,
               p.month_start < lag(p.month_end) OVER (PARTITION BY p.tenant_id ORDER BY p.month_start, p.created_at, p.id)
                               - interval '1 day' AS overlaps
          FROM paid_months p
    ),
    paid_month_issues AS (
        SELECT 'month_twice' AS kind, p.tenant_id, p.id::text AS ref,
               0::numeric AS expected_iqd, p.paid_iqd AS found_iqd, p.created_at AS at
          FROM month_prices p
         WHERE p.overlaps AND p.created_at >= _from
        UNION ALL
        SELECT 'month_wrong_amount', p.tenant_id, p.id::text,
               CASE WHEN p.addons_known THEN p.full_iqd ELSE p.base_iqd END, p.paid_iqd, p.created_at
          FROM month_prices p
         WHERE p.created_at >= _from
           AND CASE WHEN p.addons_known THEN p.paid_iqd <> p.full_iqd ELSE p.paid_iqd < p.base_iqd END
    ),
    wallet_issues AS (
        SELECT 'wallet_sum' AS kind, w.tenant_id, w.id::text AS ref,
               coalesce(l.total, 0) AS expected_iqd, w.balance_iqd AS found_iqd, w.updated_at AS at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
          LEFT JOIN LATERAL (SELECT sum(x.amount_iqd) AS total FROM public.wallet_transactions x
                              WHERE x.tenant_id = w.tenant_id) l ON true
         WHERE w.balance_iqd IS DISTINCT FROM coalesce(l.total, 0)
        UNION ALL
        -- Charges less refunds, and top-ups less what staff took back.
        SELECT 'wallet_totals', w.tenant_id, w.id::text, x.expected, x.found, w.updated_at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
         CROSS JOIN LATERAL (
                SELECT coalesce(sum(-r.amount_iqd) FILTER (WHERE r.type IN ('charge', 'refund')), 0) AS charged,
                       coalesce(sum(r.amount_iqd) FILTER (WHERE r.type = 'topup' OR r.reference_id LIKE 'take_back:%'), 0) AS topped_up
                  FROM public.wallet_transactions r
                 WHERE r.tenant_id = w.tenant_id) l
         CROSS JOIN LATERAL (VALUES (l.charged, w.total_charged_iqd), (l.topped_up, w.total_topped_up_iqd)) AS x (expected, found)
         WHERE x.found IS DISTINCT FROM x.expected
    ),
    message_issues AS (
        SELECT 'message_unpaid' AS kind, c.tenant_id, c.interakt_message_id AS ref,
               coalesce(public.whatsapp_message_price(c.tenant_id, c.category = 'marketing'), 0)::numeric AS expected_iqd,
               coalesce(c.charged_iqd, 0)::numeric AS found_iqd, c.created_at AS at
          FROM public.whatsapp_message_charges c
          JOIN shops s ON s.id = c.tenant_id
         WHERE c.created_at >= _from
           AND (   c.paid_by = 'unpaid'
                OR (c.paid_by = 'shop' AND NOT EXISTS (
                        SELECT 1 FROM public.wallet_transactions w
                         WHERE w.type = 'charge'
                           AND w.reference_id LIKE 'whatsapp:%'
                           AND w.reference_id = 'whatsapp:' || c.interakt_message_id)))
        UNION ALL
        SELECT 'trial_over_cap', s.id, 'trial messages', s.trial_cap::numeric, count(*)::numeric, max(c.created_at)
          FROM shops s
          JOIN public.whatsapp_message_charges c ON c.tenant_id = s.id AND c.paid_by = 'trial'
         GROUP BY s.id, s.trial_cap
        HAVING count(*) > coalesce(s.trial_cap, 0)
    ),
    transfer_issues AS (
        SELECT CASE WHEN r.outcome = 'approved' THEN 'transfer_not_credited' ELSE 'transfer_rejected_credited' END AS kind,
               r.tenant_id, r.id::text AS ref,
               CASE WHEN r.outcome = 'approved' THEN r.credited_iqd ELSE 0 END::numeric AS expected_iqd,
               coalesce(x.total, 0) AS found_iqd, r.decided_at AS at
          FROM public.wallet_topup_requests r
          JOIN shops s ON s.id = r.tenant_id
          LEFT JOIN LATERAL (SELECT sum(w.amount_iqd) AS total FROM public.wallet_transactions w
                              WHERE w.tenant_id = r.tenant_id AND w.type = 'topup'
                                AND w.reference_id = 'topup_request:' || r.id::text) x ON true
         WHERE r.decided_at >= _from
           AND (   (r.outcome = 'approved' AND coalesce(x.total, 0) IS DISTINCT FROM r.credited_iqd::numeric)
                OR (r.outcome = 'rejected' AND coalesce(x.total, 0) <> 0))
    ),
    card_issues AS (
        SELECT CASE WHEN q.status = 'success' THEN 'card_not_credited' ELSE 'card_credited_unpaid' END AS kind,
               q.tenant_id, q.id::text AS ref,
               CASE WHEN q.status = 'success' THEN q.amount_iqd ELSE 0 END::numeric AS expected_iqd,
               coalesce(x.total, 0) AS found_iqd, coalesce(q.settled_at, q.created_at) AS at
          FROM public.qi_payments q
          JOIN shops s ON s.id = q.tenant_id
          LEFT JOIN LATERAL (SELECT sum(w.amount_iqd) AS total FROM public.wallet_transactions w
                              WHERE w.tenant_id = q.tenant_id AND w.type = 'topup'
                                AND w.reference_id = 'qi_payment:' || q.id::text) x ON true
         WHERE q.created_at >= _from
           AND (   (q.status = 'success' AND coalesce(x.total, 0) <= 0)
                OR (q.status <> 'success' AND coalesce(x.total, 0) <> 0))
    ),
    gift_rows AS (
        SELECT g.id, g.tenant_id, g.gift_kind, g.gift_days, g.gift_worth_iqd, g.created_at,
               a.id AS log_id, a.tenant_id AS log_tenant, step.kind AS log_kind,
               a.details ->> 'days' AS log_days
          FROM public.wallet_transactions g
          JOIN shops s ON s.id = g.tenant_id
          LEFT JOIN public.admin_activity_logs a
                 ON a.id = CASE WHEN substring(g.reference_id FROM 6) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                THEN substring(g.reference_id FROM 6)::uuid END
          -- The gift each free-days step writes. A join, not a CASE, so the
          -- only words this function picks are the kinds it reports
          -- (apps/admin/lib/money-check.test.ts reads them from here).
          LEFT JOIN (VALUES ('extend_trial', 'trial_days'), ('extend_subscription', 'month_days'),
                            ('force_unlock', 'free_unlock'), ('convert_trial', 'paid_month')) AS step (action, kind)
                 ON step.action = a.action
         WHERE g.type = 'gift'
           AND g.created_at >= _from
    ),
    gift_issues AS (
        SELECT CASE
                   WHEN r.log_id IS NULL
                     OR r.log_tenant IS DISTINCT FROM r.tenant_id
                     OR r.gift_kind IS DISTINCT FROM r.log_kind
                        THEN 'gift_without_step'
                   WHEN CASE WHEN r.log_days ~ '^[0-9]{1,4}$' THEN r.gift_days <> r.log_days::integer ELSE true END
                        THEN 'gift_wrong_days'
               END AS kind,
               r.tenant_id, r.id::text AS ref,
               r.gift_worth_iqd::numeric AS expected_iqd, 0::numeric AS found_iqd, r.created_at AS at
          FROM gift_rows r
        UNION ALL
        -- A staff step that gave free time and left no gift row.
        SELECT 'step_without_gift', a.tenant_id, a.id::text, 0::numeric, 0::numeric, a.created_at
          FROM public.admin_activity_logs a
          JOIN shops s ON s.id = a.tenant_id
         WHERE a.action IN ('extend_trial', 'extend_subscription', 'force_unlock', 'convert_trial')
           AND a.created_at >= _from
           AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions g
                            WHERE g.type = 'gift' AND g.reference_id = 'gift:' || a.id::text)
    ),
    everything AS (
        SELECT * FROM fee_issues WHERE kind IS NOT NULL
        UNION ALL SELECT * FROM month_issues
        UNION ALL SELECT * FROM paid_month_issues
        UNION ALL SELECT * FROM wallet_issues
        UNION ALL SELECT * FROM message_issues
        UNION ALL SELECT * FROM transfer_issues
        UNION ALL SELECT * FROM card_issues
        UNION ALL SELECT * FROM gift_issues WHERE kind IS NOT NULL
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'kind', e.kind,
               'tenant_id', e.tenant_id,
               'display_id', t.display_id,
               'business_name', t.business_name,
               'ref', e.ref,
               'expected_iqd', e.expected_iqd,
               'found_iqd', e.found_iqd,
               'at', e.at)
             ORDER BY e.at DESC NULLS LAST, e.kind, e.ref), '[]'::jsonb)
      INTO _issues
      FROM everything e
      JOIN public.tenants t ON t.id = e.tenant_id;

    SELECT count(*) INTO _orders
      FROM public.tenants t
     CROSS JOIN LATERAL (SELECT 1 FROM public.orders o
                          WHERE o.tenant_id = t.id AND o.updated_at >= _from AND o.created_at >= _rules_from) x
     WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false);

    RETURN jsonb_build_object(
        'checked_at', now(),
        'since', _from,
        'shops', _shops,
        'orders', _orders,
        'issues', _issues);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_money_check(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_check(timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.plan_control_effect(p_change jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _kind text := p_change ->> 'kind';
    _plan public.plan_tier;
    _field text := p_change ->> 'field';
    _value jsonb := p_change -> 'value';
    _row jsonb;
    _old jsonb;
    _key text := p_change ->> 'key';
    _old_min public.plan_tier;
    _new_min public.plan_tier;
BEGIN
    IF _kind = 'limit' THEN
        IF p_change ->> 'plan' IS NULL OR (p_change ->> 'plan') NOT IN ('starter', 'growth', 'professional') THEN
            RAISE EXCEPTION 'plan_not_editable' USING ERRCODE = '22023';
        END IF;
        _plan := (p_change ->> 'plan')::public.plan_tier;
        IF NOT public.plan_control_field_ok(_field, _value) THEN
            RAISE EXCEPTION 'value_out_of_range' USING ERRCODE = '22023', DETAIL = _field;
        END IF;
        SELECT to_jsonb(pl) INTO _row FROM public.plan_limits pl WHERE pl.plan = _plan;
        _old := _row -> _field;
        IF _field IN ('base_price_iqd', 'order_price_iqd') THEN
            RETURN jsonb_build_object('kind', 'limit', 'plan', _plan, 'field', _field, 'old', _old, 'new', _value,
                'from', 'next_renewal',
                'shops', (SELECT count(*) FROM public.plan_control_shops() s
                           WHERE s.plan = _plan OR s.pending_plan = _plan),
                'paying', (SELECT count(*) FROM public.plan_control_shops() s
                            WHERE (s.plan = _plan OR s.pending_plan = _plan)
                              AND EXISTS (SELECT 1 FROM public.paid_plan_months() m WHERE m.tenant_id = s.tenant_id AND m.paid_until > now())),
                'first_renewal', (SELECT min(s.next_renewal) FROM public.plan_control_shops() s
                                   WHERE (s.plan = _plan OR s.pending_plan = _plan) AND s.next_renewal > now()));
        END IF;
        RETURN jsonb_build_object('kind', 'limit', 'plan', _plan, 'field', _field, 'old', _old, 'new', _value,
            'from', 'now',
            'shops', (SELECT count(*) FROM public.plan_control_shops() s WHERE s.effective_plan = _plan),
            'over', CASE
                WHEN jsonb_typeof(_value) <> 'number' OR (_value #>> '{}')::integer < 0 THEN 0
                WHEN _field = 'max_team_members' THEN (
                    SELECT count(*) FROM public.plan_control_shops() s
                     WHERE s.effective_plan = _plan
                       AND public.team_seats_used(s.tenant_id, NULL) > (_value #>> '{}')::integer)
                WHEN _field = 'max_products' THEN (
                    SELECT count(*) FROM public.plan_control_shops() s
                     WHERE s.effective_plan = _plan
                       AND (SELECT count(*) FROM public.products p
                             WHERE p.tenant_id = s.tenant_id AND NOT coalesce(p.is_archived, false) AND NOT p.is_supply)
                           > (_value #>> '{}')::integer)
                ELSE 0 END);
    ELSIF _kind = 'feature' THEN
        SELECT f.min_plan INTO _old_min FROM public.plan_features f WHERE f.feature_key = _key;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'unknown_feature' USING ERRCODE = '22023', DETAIL = coalesce(_key, '');
        END IF;
        IF p_change ->> 'min_plan' IS NULL OR (p_change ->> 'min_plan') NOT IN ('starter', 'growth', 'professional') THEN
            RAISE EXCEPTION 'plan_not_editable' USING ERRCODE = '22023';
        END IF;
        _new_min := (p_change ->> 'min_plan')::public.plan_tier;
        RETURN jsonb_build_object('kind', 'feature', 'key', _key, 'old', _old_min, 'new', _new_min, 'from', 'now',
            'gain', (SELECT count(*) FROM public.plan_control_shops() s
                      WHERE public.plan_rank(s.effective_plan) >= public.plan_rank(_new_min)
                        AND public.plan_rank(s.effective_plan) < public.plan_rank(_old_min)
                        AND public.shop_feature_override(s.tenant_id, _key) IS NULL),
            'lose', (SELECT count(*) FROM public.plan_control_shops() s
                      WHERE public.plan_rank(s.effective_plan) >= public.plan_rank(_old_min)
                        AND public.plan_rank(s.effective_plan) < public.plan_rank(_new_min)
                        AND public.shop_feature_override(s.tenant_id, _key) IS NULL));
    END IF;
    RAISE EXCEPTION 'unknown_change' USING ERRCODE = '22023';
END;
$function$;

REVOKE ALL ON FUNCTION public.plan_control_effect(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_control_effect(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_plan_board()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _shops jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_plan_board is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object('tenant_id', s.tenant_id, 'plan', s.plan, 'pending_plan', s.pending_plan,
                                                 'effective_plan', s.effective_plan, 'status', s.status)), '[]'::jsonb)
      INTO _shops FROM public.plan_control_shops() s;

    RETURN jsonb_build_object(
        'version', coalesce((SELECT max(c.id) FROM public.plan_change_log c), 0),
        'read_at', now(),
        'plans', (
            SELECT jsonb_agg(jsonb_build_object(
                       'plan', pl.plan,
                       'base_price_iqd', pl.base_price_iqd,
                       'order_price_iqd', pl.order_price_iqd,
                       'max_team_members', pl.max_team_members,
                       'max_products', pl.max_products,
                       'monthly_screenshot_reads', pl.monthly_screenshot_reads,
                       'monthly_prime_statements', pl.monthly_prime_statements,
                       'extra_member_price_iqd', pl.extra_member_price_iqd,
                       'recommended', pl.recommended,
                       -- Shops on the plan now and how many of them pay.
                       'shops', (SELECT count(*) FROM public.plan_control_shops() s WHERE s.plan = pl.plan),
                       'paying', (SELECT count(*) FROM public.plan_control_shops() s
                                   WHERE s.plan = pl.plan AND s.status = 'active'
                                      AND EXISTS (SELECT 1 FROM public.paid_plan_months() m WHERE m.tenant_id = s.tenant_id AND m.paid_until > now())),
                       'trial', (SELECT count(*) FROM public.plan_control_shops() s
                                  WHERE s.plan = pl.plan AND s.status = 'trial'),
                       -- Shops whose tools follow this plan (a trial follows Team).
                       'tools_for', (SELECT count(*) FROM public.plan_control_shops() s WHERE s.effective_plan = pl.plan),
                       -- A shop still paying the fee that was in force when its month started.
                       'fee_until_renewal', (SELECT count(*) FROM public.plan_control_shops() s
                                              WHERE s.plan = pl.plan AND s.paid_until IS NOT NULL
                                                AND public.plan_order_fee(s.tenant_id, s.plan) IS DISTINCT FROM pl.order_price_iqd::integer))
                     ORDER BY pl.sort_order)
              FROM public.plan_limits pl
             WHERE pl.plan IN ('starter', 'growth', 'professional')),
        'features', (
            SELECT jsonb_agg(jsonb_build_object(
                       'key', f.feature_key,
                       'min_plan', f.min_plan,
                       'overrides', coalesce((
                           SELECT jsonb_agg(jsonb_build_object(
                                      'id', o.id, 'tenant_id', o.tenant_id, 'display_id', t.display_id,
                                      'business_name', t.business_name, 'plan', t.plan, 'on', o.is_on,
                                      'starts_at', o.starts_at, 'ends_at', o.ends_at, 'note', o.note,
                                      'created_at', o.created_at) ORDER BY o.created_at)
                             FROM public.shop_feature_overrides o
                             JOIN public.tenants t ON t.id = o.tenant_id
                            WHERE o.feature_key = f.feature_key
                              AND o.closed_at IS NULL AND o.ends_at > now()), '[]'::jsonb))
                     ORDER BY f.feature_key)
              FROM public.plan_features f),
        'history', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                       'id', c.id, 'actor_id', c.actor_id,
                       'actor_name', coalesce(a.display_name, a.email), 'reason', c.reason,
                       'changes', c.changes, 'touched', c.touched, 'undo_of', c.undo_of,
                       'undone_by', c.undone_by, 'created_at', c.created_at) ORDER BY c.id DESC)
              FROM (SELECT * FROM public.plan_change_log ORDER BY id DESC LIMIT 30) c
              LEFT JOIN public.admin_users a ON a.user_id = c.actor_id), '[]'::jsonb),
        'shops', _shops);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_plan_board() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_plan_board() TO service_role;
