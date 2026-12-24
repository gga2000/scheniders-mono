-- Admin app round 2 (Ali, 24 Dec 2026), idea "One day the shop stops": the
-- Subscription cards, the shop window and the WhatsApp messages that ask for
-- money name one day a shop stops. "Wallet lasts" counted order fees only and
-- left out the plan charge that locks the shop.
--
-- admin_shop_stop_facts answers, for the shops asked (one call for a page of
-- shops, never one per shop), what that day is worked out from. The rules that
-- turn it into a day are one function of the admin app (lib/shop-stop.ts).
--   daily_fees_iqd   the pace the shop window shows (admin_shop_window_facts,
--                    20261224162213): order and WhatsApp fees over the last 14
--                    Baghdad days, or since the first fee. Null while it is
--                    too early to know (no fee yet, or under 3 days of fees).
--   charge_iqd       what the next renewal takes, as renew_subscription_core
--                    adds it up (20261224162337): the waiting plan, else the
--                    subscription's, with its add-ons, at the price in force
--                    on the day the new month starts.
--   status, paused   the shop's status under a staff pause
--                    (tenant_effective_status), and whether one is on: no month
--                    is charged during a pause, but a paused trial still locks
--                    on its end day (tenant_billing_lock).
--   paused_until     when the pause lifts by itself (lift_ended_pauses); null
--                    when staff must lift it.
-- Service role only. No table is written, no function is changed.
-- Rollback: DROP FUNCTION public.admin_shop_stop_facts(uuid[], timestamptz);

CREATE FUNCTION public.admin_shop_stop_facts(_tenants uuid[], _now timestamptz DEFAULT now())
RETURNS TABLE (
    tenant_id uuid,
    status text,
    paused boolean,
    paused_until timestamptz,
    billed boolean,
    locked boolean,
    trial_ends_at timestamptz,
    subscription_status text,
    period_end timestamptz,
    auto_renew boolean,
    wallet_iqd numeric,
    charge_iqd numeric,
    daily_fees_iqd numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
#variable_conflict use_column
DECLARE
    v_today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_from timestamptz := ((v_today - 13)::timestamp AT TIME ZONE 'Asia/Baghdad');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_stop_facts is service-role only' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH fees AS (
        SELECT f.tenant_id,
               min(f.created_at) FILTER (WHERE f.amount_iqd > 0) AS first_fee_at,
               coalesce(sum(f.amount_iqd) FILTER (WHERE f.created_at >= v_from AND f.created_at <= _now), 0) AS fees_14d
          FROM public.admin_income_facts f
         WHERE f.tenant_id = ANY (_tenants)
           AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time
         GROUP BY f.tenant_id
    ),
    pace AS (
        SELECT f.tenant_id, f.fees_14d,
               least(14, v_today - (f.first_fee_at AT TIME ZONE 'Asia/Baghdad')::date + 1) AS span
          FROM fees f
         WHERE f.first_fee_at IS NOT NULL
    ),
    shops AS (
        SELECT t.id, e.status::text AS status, t.status::text = 'limited' AS paused, p.until AS paused_until, t.trial_ends_at,
               (t.plan IS DISTINCT FROM 'internal' AND NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)) AS billed,
               EXISTS (SELECT 1 FROM public.tenant_billing_lock(t.id)) AS locked,
               s.status AS sub_status, s.current_period_end, s.auto_renew,
               coalesce(s.pending_plan, s.plan, t.plan) AS charged_plan,
               -- The day the next month starts: the trial's or the month's end, today when that has
               -- passed; a paying shop paused over it is charged once the pause lifts.
               greatest(CASE WHEN e.status::text = 'trial' THEN t.trial_ends_at ELSE greatest(s.current_period_end, p.until) END, _now) AS starts_at
          FROM public.tenants t
         CROSS JOIN LATERAL (SELECT public.tenant_effective_status(t.status, t.restrictions) AS status) e
         CROSS JOIN LATERAL (
                SELECT CASE WHEN t.status::text = 'limited' AND pg_input_is_valid(t.restrictions ->> 'paused_until', 'timestamptz')
                            THEN (t.restrictions ->> 'paused_until')::timestamptz END AS until
         ) p
          LEFT JOIN LATERAL (
                SELECT sub.status::text AS status, sub.current_period_end, sub.auto_renew, sub.plan, sub.pending_plan
                  FROM public.subscriptions sub
                 WHERE sub.tenant_id = t.id
                 ORDER BY sub.created_at DESC
                 LIMIT 1
          ) s ON true
         WHERE t.id = ANY (_tenants)
    )
    SELECT sh.id, sh.status, sh.paused, sh.paused_until, sh.billed, sh.locked, sh.trial_ends_at, sh.sub_status, sh.current_period_end, sh.auto_renew,
           coalesce(w.balance_iqd, 0),
           coalesce(public.subscription_price_at(sh.id, sh.charged_plan, sh.starts_at), 0),
           CASE WHEN p.span >= 3 THEN round(greatest(p.fees_14d, 0) / p.span) END
      FROM shops sh
      LEFT JOIN public.wallet w ON w.tenant_id = sh.id
      LEFT JOIN pace p ON p.tenant_id = sh.id;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_shop_stop_facts(uuid[], timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_stop_facts(uuid[], timestamptz) TO service_role;
COMMENT ON FUNCTION public.admin_shop_stop_facts(uuid[], timestamptz) IS
    'What the day each shop stops is worked out from: status, pause, renewal, wallet, the next charge and the daily fees. Admin app only.';
