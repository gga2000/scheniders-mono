-- The money check follows the delivery fee's rules of 24 Dec 2026
-- (delivery_fee_no_side_doors): only a return that comes from an order and
-- collects nothing is free, and a fee kept because Prime says the parcel was
-- delivered is no mistake.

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
    wallet_issues AS (
        SELECT 'wallet_sum' AS kind, w.tenant_id, w.id::text AS ref,
               coalesce(l.total, 0) AS expected_iqd, w.balance_iqd AS found_iqd, w.updated_at AS at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
          LEFT JOIN LATERAL (SELECT sum(x.amount_iqd) AS total FROM public.wallet_transactions x
                              WHERE x.tenant_id = w.tenant_id) l ON true
         WHERE w.balance_iqd IS DISTINCT FROM coalesce(l.total, 0)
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
