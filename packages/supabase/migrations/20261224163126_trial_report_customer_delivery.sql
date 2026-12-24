-- The trial report's profit uses the delivery parts Finances gained in
-- 20261224154000: the fee customers paid, and the trips that take refunds back.
CREATE OR REPLACE FUNCTION public.trial_report_core(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _shop record;
    _from_day date;
    _to_day date;
    _starts timestamptz;
    _ends timestamptz;
    _fin jsonb;
    _plan public.plan_tier;
    _elapsed numeric;
BEGIN
    SELECT t.id, t.plan, t.created_at, t.trial_ends_at
      INTO _shop
      FROM public.tenants t
     WHERE t.id = p_tenant;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'no such shop' USING ERRCODE = 'P0002';
    END IF;

    -- The plan the first charge takes: the one picked for after the trial,
    -- as renew_subscription_core and billing_lock_snapshot read it.
    _plan := coalesce((SELECT coalesce(s.pending_plan, s.plan)
                         FROM public.subscriptions s
                        WHERE s.tenant_id = _shop.id), _shop.plan);
    -- The trial's real days so far, for its pace: from signup to now or to its
    -- end, at least one. Calendar days counted both partial end days whole.
    _elapsed := greatest(1, round(extract(epoch FROM least(now(), coalesce(_shop.trial_ends_at, now())) - _shop.created_at) / 86400, 2));
    _from_day := (_shop.created_at AT TIME ZONE 'Asia/Baghdad')::date;
    _to_day := greatest(_from_day, (least(now(), coalesce(_shop.trial_ends_at, now())) AT TIME ZONE 'Asia/Baghdad')::date);
    _starts := _from_day::timestamp AT TIME ZONE 'Asia/Baghdad';
    _ends := (_to_day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    _fin := public.finance_summary_core(_shop.id, _from_day, _to_day);

    RETURN jsonb_build_object(
        'from_day', _from_day,
        'to_day', _to_day,
        'days', ceil(_elapsed)::integer,
        'elapsed_days', _elapsed,
        'trial_ends_at', _shop.trial_ends_at,
        'ended', _shop.trial_ends_at IS NOT NULL AND _shop.trial_ends_at <= now(),
        'plan', _plan,
        -- The shop's real orders, by the same rule as admin_order_facts but
        -- without its demo-store wall: this is the shop's own report.
        'orders', (SELECT count(*)::integer FROM public.orders o
                    WHERE o.tenant_id = _shop.id
                      AND o.deleted_at IS NULL
                      AND o.status <> 'pending_checkout'
                      AND NOT coalesce(o.is_test, false)
                      AND NOT coalesce(o.guide_practice, false)
                      AND o.take_kind IS NULL
                      AND o.created_at >= _starts AND o.created_at < _ends),
        'delivered', coalesce((_fin->'sales'->>'orders')::integer, 0),
        'sales_iqd', coalesce((_fin->'sales'->>'revenue')::numeric, 0),
        'profit_iqd',
            coalesce((_fin->'sales'->>'revenue')::numeric, 0)
            - coalesce((_fin->'sales'->>'product_cost')::numeric, 0)
            - coalesce((_fin->'refunds'->>'amount')::numeric, 0)
            - coalesce((_fin->>'salaries_paid')::numeric, 0)
            - coalesce((_fin->'courier'->>'file_fee')::numeric, 0)
            - coalesce((_fin->'courier'->>'prime_fee')::numeric, 0)
            + coalesce((_fin->'courier'->>'customer_fee')::numeric, 0)
            - coalesce((_fin->'courier'->>'refund_trip_fee')::numeric, 0)
            - coalesce((_fin->'failed'->>'prime_returned_fee')::numeric, 0)
            - coalesce((SELECT sum((e->>'amount')::numeric)
                          FROM jsonb_array_elements(coalesce(_fin->'expenses', '[]'::jsonb)) e
                         WHERE e->>'category' IS DISTINCT FROM 'product_cost'), 0),
        'missing_cost_units', coalesce((_fin->'sales'->>'missing_cost_units')::integer, 0),
        'with_courier_iqd', coalesce((_fin->'cash'->'split'->>'unpaid')::numeric, 0),
        'with_courier_orders', coalesce((_fin->'cash'->'split'->>'unpaid_orders')::integer, 0),
        'shield_flagged', (SELECT count(*)::integer FROM public.orders o
                            WHERE o.tenant_id = _shop.id
                              AND o.deleted_at IS NULL
                              AND NOT coalesce(o.is_test, false)
                              AND (o.shield_snapshot->>'flagged')::boolean
                              AND (o.shield_snapshot->>'at')::timestamptz >= _starts
                              AND (o.shield_snapshot->>'at')::timestamptz < _ends),
        'whatsapp_utility', (SELECT count(*)::integer FROM public.whatsapp_message_charges c
                              WHERE c.tenant_id = _shop.id AND c.category = 'utility'
                                AND c.created_at >= _starts AND c.created_at < _ends),
        'whatsapp_marketing', (SELECT count(*)::integer FROM public.whatsapp_message_charges c
                                WHERE c.tenant_id = _shop.id AND c.category = 'marketing'
                                  AND c.created_at >= _starts AND c.created_at < _ends),
        'prices', (SELECT jsonb_build_object(
                              'plan_month_iqd', coalesce(public.subscription_price_iqd(_shop.id, _plan), 0),
                              'per_delivered_iqd', coalesce(pl.order_price_iqd, 0),
                              'whatsapp_utility_iqd', coalesce(pl.whatsapp_message_price_iqd, 0),
                              'whatsapp_marketing_iqd', coalesce(pl.whatsapp_marketing_price_iqd, 0))
                     FROM public.plan_limits pl
                    WHERE pl.plan = _plan)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.trial_report_core(uuid) FROM PUBLIC, anon, authenticated;
