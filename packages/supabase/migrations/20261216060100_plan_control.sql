-- Admin app package 6 (Ali, 2026-12-16): the plans and prices page.
--
-- Until now plan prices, limits and the 44 tool switches were changed by a
-- developer. This gives the admin app one way to read them as a matrix and
-- one way to change them, for super admins only (only Ali), with:
--   * every change saved together in one batch, with the reason, in
--     plan_change_log, and an undo for the newest batch;
--   * a dry run first that says, per change, how many shops it touches;
--   * a price change that never lands in the middle of a paid month.
--
-- 1. Prices from the next renewal
--    The monthly price is charged only at renewal (renew reads
--    subscription_price_iqd at that moment), so a new monthly price already
--    starts at each shop's next renewal. The fee per delivered order was read
--    live by charge_delivered_order, so a fee change would have hit shops in
--    the middle of a month they already paid. plan_price_history keeps every
--    price a plan ever had; plan_order_fee() charges a shop the fee that was in
--    force when its running month started. admin_money_check follows the
--    same rule.
--
-- 2. Try a tool on a few shops (idea 28)
--    shop_feature_overrides switches one tool on (or off) for one shop until
--    an end date, 30 days at most; then the plan decides again.
--    tenant_has_feature() reads the override first, and my_plan_switches()
--    gives the merchant app the shop's whole switch list, so the database is
--    the one place that answers "may this shop use this tool".
--
-- The demo store never gets an override (it opens everything already) and is
-- left out of every count here.

-- 1. Price history -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plan_price_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan public.plan_tier NOT NULL,
    base_price_iqd integer NOT NULL CHECK (base_price_iqd >= 0),
    order_price_iqd integer NOT NULL CHECK (order_price_iqd >= 0),
    valid_from timestamptz NOT NULL,
    change_id bigint,
    created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.plan_price_history IS
    'Every monthly price and delivered-order fee a plan had, from valid_from until the next row. A shop pays the fee in force when its running month started (plan_order_fee).';
CREATE INDEX IF NOT EXISTS plan_price_history_plan_from ON public.plan_price_history (plan, valid_from DESC);

ALTER TABLE public.plan_price_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_price_history FROM anon, authenticated;
GRANT ALL ON public.plan_price_history TO service_role;

-- Today's prices have always been in force as far as the history knows.
INSERT INTO public.plan_price_history (plan, base_price_iqd, order_price_iqd, valid_from)
SELECT pl.plan, pl.base_price_iqd::integer, pl.order_price_iqd::integer, '-infinity'::timestamptz
  FROM public.plan_limits pl
 WHERE NOT EXISTS (SELECT 1 FROM public.plan_price_history h WHERE h.plan = pl.plan);

-- The delivered-order fee a shop pays now: the one in force when its running
-- paid month started. With no running paid month (trial, lock, no
-- subscription) it is today's fee.
CREATE OR REPLACE FUNCTION public.plan_order_fee(p_tenant_id uuid, p_plan public.plan_tier)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    WITH running AS (
        SELECT s.current_period_start AS started
          FROM public.subscriptions s
         WHERE s.tenant_id = p_tenant_id
           AND s.status = 'active'
           AND s.current_period_start IS NOT NULL
           AND s.current_period_end > now()
         ORDER BY s.created_at DESC
         LIMIT 1
    )
    SELECT coalesce(
        (SELECT h.order_price_iqd
           FROM public.plan_price_history h
          WHERE h.plan = p_plan
            AND h.valid_from <= coalesce((SELECT r.started FROM running r), now())
          ORDER BY h.valid_from DESC, h.id DESC
          LIMIT 1),
        (SELECT pl.order_price_iqd::integer FROM public.plan_limits pl WHERE pl.plan = p_plan));
$function$;
REVOKE ALL ON FUNCTION public.plan_order_fee(uuid, public.plan_tier) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_order_fee(uuid, public.plan_tier) TO service_role;

-- True when `p_fee` was the plan's fee at some moment in the 32 days up to
-- `p_at`: the longest a paid month runs. The money check accepts such a fee.
CREATE OR REPLACE FUNCTION public.plan_order_fee_was(p_plan public.plan_tier, p_fee numeric, p_at timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT EXISTS (
        SELECT 1
          FROM (SELECT h.order_price_iqd, h.valid_from,
                       lead(h.valid_from) OVER (ORDER BY h.valid_from, h.id) AS valid_to
                  FROM public.plan_price_history h
                 WHERE h.plan = p_plan) x
         WHERE x.order_price_iqd = p_fee
           AND x.valid_from <= p_at
           AND (x.valid_to IS NULL OR x.valid_to > p_at - interval '32 days'));
$function$;
REVOKE ALL ON FUNCTION public.plan_order_fee_was(public.plan_tier, numeric, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_order_fee_was(public.plan_tier, numeric, timestamptz) TO service_role;

-- The delivered-order fee: same function as live, one line changed (the fee
-- now comes from plan_order_fee instead of today's plan_limits row).
CREATE OR REPLACE FUNCTION public.charge_delivered_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _plan text;
    _status text;
    _price integer;
    _delivered boolean := NEW.status IN ('delivered', 'completed');
    _prefix text := 'delivered:' || NEW.id::text;
    _charged integer;
    _given_back integer;
    _last numeric;
    _res jsonb;
BEGIN
    IF TG_OP = 'INSERT' AND NOT _delivered THEN
        RETURN NULL;
    END IF;
    -- delivered -> completed, or a change that never crosses the delivered line.
    IF TG_OP = 'UPDATE' AND (OLD.status IN ('delivered', 'completed')) = _delivered THEN
        RETURN NULL;
    END IF;

    SELECT count(*) FILTER (WHERE wt.type = 'charge'), count(*) FILTER (WHERE wt.type = 'refund')
      INTO _charged, _given_back
      FROM public.wallet_transactions wt
     WHERE wt.reference_id LIKE _prefix || '%'
       AND wt.tenant_id = NEW.tenant_id
       AND wt.type IN ('charge', 'refund');

    IF NOT _delivered THEN
        -- The delivery was undone: give back the fee it paid, if it paid one.
        IF _charged > _given_back THEN
            SELECT -wt.amount_iqd INTO _last
              FROM public.wallet_transactions wt
             WHERE wt.type = 'charge'
               AND wt.reference_id = CASE WHEN _charged = 1 THEN _prefix ELSE _prefix || '#' || _charged END;
            IF coalesce(_last, 0) > 0 THEN
                PERFORM public.refund_wallet_charge_core(NEW.tenant_id, _last,
                    'Delivered order ' || coalesce(NEW.order_id::text, NEW.id::text) || ' undone',
                    _prefix || '#' || (_given_back + 1));
            END IF;
        END IF;
        RETURN NULL;
    END IF;

    IF coalesce(NEW.is_return, false)
       OR NEW.billing_phase IN ('trial', 'trial_locked')
       OR NOT public.order_is_billable(NEW)
       OR _charged > _given_back THEN
        RETURN NULL;
    END IF;

    SELECT t.plan::text, public.tenant_effective_status(t.status, t.restrictions)::text INTO _plan, _status
      FROM public.tenants t WHERE t.id = NEW.tenant_id;
    IF _plan IS NULL OR _plan = 'internal' OR _status = 'trial' THEN
        RETURN NULL;
    END IF;

    -- The fee in force when the shop's running month started: a fee change
    -- reaches each shop at its next renewal, never mid-month.
    _price := public.plan_order_fee(NEW.tenant_id, _plan::public.plan_tier);
    IF coalesce(_price, 0) <= 0 THEN
        RETURN NULL;
    END IF;

    -- A delivery is a fact on the road: billing never blocks it, and its fee
    -- is always written (handoff B1: "wallet negative: fee still recorded,
    -- never blocks a delivery"). Past zero the shop owes it; the next credit
    -- pays that debt first, and the month renews only from money the shop
    -- has (renew_subscription_core), so a shop in debt locks at renewal.
    _res := public.charge_usage_fee(NEW.tenant_id, _price,
        'Delivered order ' || coalesce(NEW.order_id::text, NEW.id::text),
        CASE WHEN _charged = 0 THEN _prefix ELSE _prefix || '#' || (_charged + 1) END);
    IF coalesce((_res->>'success')::boolean, false) IS NOT TRUE THEN
        -- Only a shop with no wallet row: admin_money_check reports the order.
        RAISE WARNING 'delivered-order charge not written: tenant %, order %, %', NEW.tenant_id, NEW.id, _res->>'error';
    END IF;
    RETURN NULL;
END;
$function$;

-- 2. The money check follows the same fee rule -------------------------------
-- Same function as live (20261130 family); two changes: a shop's expected fee
-- is plan_order_fee(), and a fee that was the plan's fee within the 32 days
-- before it was charged is not "wrong amount" (it was charged before the
-- shop's renewal reached a new fee).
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
                AND NOT coalesce((r.orow).is_return, false)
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
                   WHEN NOT f.delivered AND f.held > 0 THEN 'fee_not_returned'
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
REVOKE ALL ON FUNCTION public.admin_money_check(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_check(timestamptz) TO service_role;

-- 3. Try a tool on a few shops ----------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_feature_overrides (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    feature_key text NOT NULL REFERENCES public.plan_features(feature_key) ON DELETE CASCADE,
    is_on boolean NOT NULL DEFAULT true,
    starts_at timestamptz NOT NULL DEFAULT now(),
    ends_at timestamptz NOT NULL,
    note text CHECK (note IS NULL OR char_length(note) <= 300),
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Set when staff end it early or a newer override replaces it.
    closed_at timestamptz,
    closed_by uuid,
    CONSTRAINT shop_feature_overrides_30_days CHECK (ends_at > starts_at AND ends_at <= starts_at + interval '30 days 1 minute')
);
COMMENT ON TABLE public.shop_feature_overrides IS
    'One tool switched on (or off) for one shop until ends_at (30 days at most); then the plan decides again. Read by tenant_has_feature and my_plan_switches.';
-- One open row per shop and tool; an expired row stays open until replaced.
CREATE UNIQUE INDEX IF NOT EXISTS shop_feature_overrides_one_open
    ON public.shop_feature_overrides (tenant_id, feature_key) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS shop_feature_overrides_key ON public.shop_feature_overrides (feature_key) WHERE closed_at IS NULL;

ALTER TABLE public.shop_feature_overrides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_feature_overrides FROM anon, authenticated;
GRANT ALL ON public.shop_feature_overrides TO service_role;

-- The override in force for one shop and tool, or NULL.
CREATE OR REPLACE FUNCTION public.shop_feature_override(p_tenant_id uuid, p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT o.is_on
      FROM public.shop_feature_overrides o
     WHERE o.tenant_id = p_tenant_id
       AND o.feature_key = p_key
       AND o.closed_at IS NULL
       AND o.starts_at <= now()
       AND o.ends_at > now();
$function$;
REVOKE ALL ON FUNCTION public.shop_feature_override(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_feature_override(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT COALESCE(
        public.shop_feature_override(p_tenant_id, p_key),
        (SELECT public.plan_rank(public.tenant_effective_plan(p_tenant_id)) >= public.plan_rank(f.min_plan)
           FROM public.plan_features f
          WHERE f.feature_key = p_key),
        false);
$function$;
REVOKE ALL ON FUNCTION public.tenant_has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) TO service_role;

-- Every switch for one shop, as the merchant app reads it:
--   { plan, switches: { key: true|false }, trying: [{ key, on, until }] }
-- Members of the shop (and the support view) may read their own shop.
CREATE OR REPLACE FUNCTION public.my_plan_switches(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _plan public.plan_tier;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    _plan := public.tenant_effective_plan(p_tenant_id);
    RETURN jsonb_build_object(
        'plan', _plan,
        'switches', coalesce((
            SELECT jsonb_object_agg(f.feature_key,
                       coalesce(o.is_on, _plan IS NOT NULL AND public.plan_rank(_plan) >= public.plan_rank(f.min_plan)))
              FROM public.plan_features f
              LEFT JOIN public.shop_feature_overrides o
                     ON o.tenant_id = p_tenant_id AND o.feature_key = f.feature_key
                    AND o.closed_at IS NULL AND o.starts_at <= now() AND o.ends_at > now()), '{}'::jsonb),
        'trying', coalesce((
            SELECT jsonb_agg(jsonb_build_object('key', o.feature_key, 'on', o.is_on, 'until', o.ends_at) ORDER BY o.ends_at)
              FROM public.shop_feature_overrides o
             WHERE o.tenant_id = p_tenant_id
               AND o.closed_at IS NULL AND o.starts_at <= now() AND o.ends_at > now()), '[]'::jsonb));
END;
$function$;
REVOKE ALL ON FUNCTION public.my_plan_switches(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_plan_switches(uuid) TO authenticated, service_role;

-- 4. The change log --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plan_change_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id uuid NOT NULL,
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 300),
    -- [{ kind: 'limit', plan, field, old, new } | { kind: 'feature', key, old, new }]
    changes jsonb NOT NULL CHECK (jsonb_typeof(changes) = 'array' AND jsonb_array_length(changes) > 0),
    -- What the dry run said each change touched, as shown in the confirm.
    touched jsonb NOT NULL DEFAULT '[]'::jsonb,
    undo_of bigint REFERENCES public.plan_change_log(id),
    undone_by bigint REFERENCES public.plan_change_log(id),
    created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.plan_change_log IS
    'Each saved batch of plan price/limit/tool changes from the admin app (super admins only), with its reason; an undo is a batch of its own.';
CREATE INDEX IF NOT EXISTS plan_change_log_newest ON public.plan_change_log (id DESC);

ALTER TABLE public.plan_change_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_change_log FROM anon, authenticated;
GRANT ALL ON public.plan_change_log TO service_role;

ALTER TABLE public.plan_price_history
    DROP CONSTRAINT IF EXISTS plan_price_history_change_fk;
ALTER TABLE public.plan_price_history
    ADD CONSTRAINT plan_price_history_change_fk FOREIGN KEY (change_id) REFERENCES public.plan_change_log(id);

-- The super admin behind a write; anyone else is refused here as well as in
-- the admin app's route.
CREATE OR REPLACE FUNCTION public.plan_control_actor_ok(p_actor uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT EXISTS (SELECT 1 FROM public.admin_users a
                    WHERE a.user_id = p_actor AND a.is_active AND a.admin_role = 'super_admin');
$function$;
REVOKE ALL ON FUNCTION public.plan_control_actor_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_control_actor_ok(uuid) TO service_role;

-- The fields the page may change, the plans it may change them on, and the
-- range each value must sit in. NULL max means "no limit" is allowed as -1
-- (people, products) or as NULL (monthly allowances).
CREATE OR REPLACE FUNCTION public.plan_control_field_ok(p_field text, p_value jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
    SELECT CASE p_field
        WHEN 'base_price_iqd' THEN jsonb_typeof(p_value) = 'number'
             AND (p_value #>> '{}')::numeric BETWEEN 0 AND 5000000 AND (p_value #>> '{}')::numeric % 250 = 0
        WHEN 'order_price_iqd' THEN jsonb_typeof(p_value) = 'number'
             AND (p_value #>> '{}')::numeric BETWEEN 0 AND 10000 AND (p_value #>> '{}')::numeric % 5 = 0
        WHEN 'max_team_members' THEN jsonb_typeof(p_value) = 'number'
             AND ((p_value #>> '{}')::numeric = -1 OR (p_value #>> '{}')::numeric BETWEEN 1 AND 500)
             AND (p_value #>> '{}')::numeric % 1 = 0
        WHEN 'max_products' THEN jsonb_typeof(p_value) = 'number'
             AND ((p_value #>> '{}')::numeric = -1 OR (p_value #>> '{}')::numeric BETWEEN 1 AND 1000000)
             AND (p_value #>> '{}')::numeric % 1 = 0
        WHEN 'monthly_screenshot_reads' THEN jsonb_typeof(p_value) = 'null'
             OR (jsonb_typeof(p_value) = 'number' AND (p_value #>> '{}')::numeric BETWEEN 0 AND 100000
                 AND (p_value #>> '{}')::numeric % 1 = 0)
        WHEN 'monthly_prime_statements' THEN jsonb_typeof(p_value) = 'null'
             OR (jsonb_typeof(p_value) = 'number' AND (p_value #>> '{}')::numeric BETWEEN 0 AND 1000
                 AND (p_value #>> '{}')::numeric % 1 = 0)
        ELSE false
    END;
$function$;
REVOKE ALL ON FUNCTION public.plan_control_field_ok(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_control_field_ok(text, jsonb) TO service_role;

-- The shops a plan page change can reach: not the demo store, not a staff
-- prospect, not closed. A shop counts on a plan by its own plan, or by the
-- plan it has picked for its next renewal.
CREATE OR REPLACE FUNCTION public.plan_control_shops()
RETURNS TABLE (tenant_id uuid, plan public.plan_tier, pending_plan public.plan_tier, effective_plan public.plan_tier,
               status text, paid_until timestamptz, next_renewal timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT t.id, t.plan, s.pending_plan, public.tenant_effective_plan(t.id),
           t.status::text,
           CASE WHEN s.status = 'active' AND s.current_period_end > now() THEN s.current_period_end END,
           CASE WHEN t.status::text = 'trial' THEN coalesce(t.trial_ends_at, s.current_period_end)
                ELSE s.current_period_end END
      FROM public.tenants t
      LEFT JOIN LATERAL (SELECT s.* FROM public.subscriptions s WHERE s.tenant_id = t.id
                          ORDER BY s.created_at DESC LIMIT 1) s ON true
     WHERE NOT t.is_demo
       AND NOT coalesce(t.is_prospect, false)
       AND t.status::text IN ('trial', 'active');
$function$;
REVOKE ALL ON FUNCTION public.plan_control_shops() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_control_shops() TO service_role;

-- 5. Read: the whole page in one call -----------------------------------------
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
                                   WHERE s.plan = pl.plan AND s.status = 'active' AND s.paid_until IS NOT NULL),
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

-- 6. What one change touches --------------------------------------------------
-- p_change: { kind: 'limit', plan, field, value } | { kind: 'feature', key, min_plan }
-- Returns the change with old/new and:
--   limit, price fields: shops (on the plan or picked it), from = next_renewal,
--                        first_renewal (earliest date it reaches a shop);
--   limit, people/products/allowances: shops whose tools follow the plan,
--                        over (shops already past a lower limit: they keep what
--                        they have, they cannot add more);
--   feature:             gain (shops that get the tool now), lose (shops that
--                        lose it now; a shop trying it keeps it until its end).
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
                            WHERE (s.plan = _plan OR s.pending_plan = _plan) AND s.paid_until IS NOT NULL),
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

-- Writes one change (already checked by plan_control_effect).
CREATE OR REPLACE FUNCTION public.plan_control_write(p_effect jsonb, p_change_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _plan public.plan_tier;
    _field text := p_effect ->> 'field';
    _value jsonb := p_effect -> 'new';
BEGIN
    IF p_effect ->> 'kind' = 'feature' THEN
        UPDATE public.plan_features SET min_plan = (p_effect ->> 'new')::public.plan_tier
         WHERE feature_key = p_effect ->> 'key';
        RETURN;
    END IF;

    _plan := (p_effect ->> 'plan')::public.plan_tier;
    -- The field name comes from plan_control_field_ok's fixed list only.
    EXECUTE format('UPDATE public.plan_limits SET %I = $1, updated_at = now() WHERE plan = $2', _field)
      USING CASE WHEN jsonb_typeof(_value) = 'null' THEN NULL ELSE (_value #>> '{}')::integer END, _plan;
    IF _field IN ('base_price_iqd', 'order_price_iqd') THEN
        INSERT INTO public.plan_price_history (plan, base_price_iqd, order_price_iqd, valid_from, change_id)
        SELECT pl.plan, pl.base_price_iqd::integer, pl.order_price_iqd::integer, clock_timestamp(), p_change_id
          FROM public.plan_limits pl WHERE pl.plan = _plan;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.plan_control_write(jsonb, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_control_write(jsonb, bigint) TO service_role;

-- 7. Save a batch ------------------------------------------------------------
-- p_apply false: the dry run the confirm shows. p_apply true: writes every
-- change, or none. p_version is the board version the page was showing; a
-- newer save in between is refused ('stale'), so two tabs never overwrite.
CREATE OR REPLACE FUNCTION public.admin_plan_apply(
    p_actor uuid, p_changes jsonb, p_reason text, p_version bigint, p_apply boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _effects jsonb := '[]'::jsonb;
    _change jsonb;
    _effect jsonb;
    _seen text[] := '{}';
    _slot text;
    _version bigint;
    _id bigint;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_plan_apply is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT public.plan_control_actor_ok(p_actor) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_super_admin');
    END IF;
    IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_changes) = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_changes');
    END IF;
    IF jsonb_array_length(p_changes) > 60 THEN
        RETURN jsonb_build_object('success', false, 'error', 'too_many_changes');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('plan_control'));
    SELECT coalesce(max(c.id), 0) INTO _version FROM public.plan_change_log c;
    IF p_version IS DISTINCT FROM _version THEN
        RETURN jsonb_build_object('success', false, 'error', 'stale', 'version', _version);
    END IF;

    FOR _change IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
        _slot := CASE WHEN _change ->> 'kind' = 'feature' THEN 'feature:' || coalesce(_change ->> 'key', '')
                      ELSE 'limit:' || coalesce(_change ->> 'plan', '') || ':' || coalesce(_change ->> 'field', '') END;
        IF _slot = ANY (_seen) THEN
            RETURN jsonb_build_object('success', false, 'error', 'same_cell_twice', 'cell', _slot);
        END IF;
        _seen := _seen || _slot;
        BEGIN
            _effect := public.plan_control_effect(_change);
        EXCEPTION WHEN invalid_parameter_value THEN
            RETURN jsonb_build_object('success', false, 'error', SQLERRM, 'cell', _slot);
        END;
        -- A cell set back to what it already holds is not a change.
        IF _effect -> 'old' IS DISTINCT FROM _effect -> 'new' THEN
            _effects := _effects || jsonb_build_array(_effect);
        END IF;
    END LOOP;

    IF jsonb_array_length(_effects) = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_changes');
    END IF;
    IF NOT p_apply THEN
        RETURN jsonb_build_object('success', true, 'applied', false, 'version', _version, 'changes', _effects);
    END IF;
    IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 3 AND 300 THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_required');
    END IF;

    INSERT INTO public.plan_change_log (actor_id, reason, changes, touched)
    VALUES (p_actor, btrim(p_reason),
            (SELECT jsonb_agg(e - 'shops' - 'paying' - 'first_renewal' - 'over' - 'gain' - 'lose' - 'from')
               FROM jsonb_array_elements(_effects) e),
            _effects)
    RETURNING id INTO _id;

    FOR _effect IN SELECT value FROM jsonb_array_elements(_effects) LOOP
        PERFORM public.plan_control_write(_effect, _id);
    END LOOP;

    RETURN jsonb_build_object('success', true, 'applied', true, 'id', _id, 'version', _id, 'changes', _effects);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_plan_apply(uuid, jsonb, text, bigint, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_plan_apply(uuid, jsonb, text, bigint, boolean) TO service_role;

-- 8. Undo the newest batch ---------------------------------------------------------
-- Only the newest batch can be undone, and only once; the undo is a batch of
-- its own (with its own dry run), so a price set back also starts at each
-- shop's next renewal.
CREATE OR REPLACE FUNCTION public.admin_plan_undo(p_actor uuid, p_change_id bigint, p_reason text, p_apply boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _batch public.plan_change_log%ROWTYPE;
    _back jsonb;
    _res jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_plan_undo is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT public.plan_control_actor_ok(p_actor) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_super_admin');
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('plan_control'));
    SELECT * INTO _batch FROM public.plan_change_log c ORDER BY c.id DESC LIMIT 1;
    IF _batch.id IS NULL OR _batch.id IS DISTINCT FROM p_change_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_newest');
    END IF;
    IF _batch.undo_of IS NOT NULL OR _batch.undone_by IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_undone');
    END IF;

    SELECT jsonb_agg(CASE WHEN c ->> 'kind' = 'feature'
                          THEN jsonb_build_object('kind', 'feature', 'key', c ->> 'key', 'min_plan', c ->> 'old')
                          ELSE jsonb_build_object('kind', 'limit', 'plan', c ->> 'plan', 'field', c ->> 'field', 'value', c -> 'old')
                     END)
      INTO _back
      FROM jsonb_array_elements(_batch.changes) c;

    -- The advisory lock is held for this transaction; admin_plan_apply takes it again (reentrant).
    _res := public.admin_plan_apply(p_actor, _back,
                                    coalesce(nullif(btrim(p_reason), ''), 'Undo of change ' || _batch.id),
                                    _batch.id, p_apply);
    IF p_apply AND coalesce((_res ->> 'success')::boolean, false) THEN
        UPDATE public.plan_change_log SET undo_of = _batch.id WHERE id = (_res ->> 'id')::bigint;
        UPDATE public.plan_change_log SET undone_by = (_res ->> 'id')::bigint WHERE id = _batch.id;
    END IF;
    RETURN _res || jsonb_build_object('undo_of', _batch.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_plan_undo(uuid, bigint, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_plan_undo(uuid, bigint, text, boolean) TO service_role;

-- 9. Try a tool on a few shops: start and end -----------------------------------
CREATE OR REPLACE FUNCTION public.admin_feature_override_set(
    p_actor uuid, p_tenant_id uuid, p_key text, p_on boolean, p_days integer, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _shop public.tenants%ROWTYPE;
    _id uuid;
    _ends timestamptz;
    _now timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_feature_override_set is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT public.plan_control_actor_ok(p_actor) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_super_admin');
    END IF;
    IF p_days IS NULL OR p_days NOT BETWEEN 1 AND 30 THEN
        RETURN jsonb_build_object('success', false, 'error', 'days_1_to_30');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.plan_features f WHERE f.feature_key = p_key) THEN
        RETURN jsonb_build_object('success', false, 'error', 'unknown_feature');
    END IF;
    SELECT * INTO _shop FROM public.tenants t WHERE t.id = p_tenant_id;
    IF _shop.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'shop_not_found');
    END IF;
    IF _shop.is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    IF p_note IS NOT NULL AND char_length(p_note) > 300 THEN
        RETURN jsonb_build_object('success', false, 'error', 'note_too_long');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('feature_override:' || p_tenant_id::text || ':' || p_key));
    UPDATE public.shop_feature_overrides o
       SET closed_at = _now, closed_by = p_actor
     WHERE o.tenant_id = p_tenant_id AND o.feature_key = p_key AND o.closed_at IS NULL;

    _ends := _now + make_interval(days => p_days);
    INSERT INTO public.shop_feature_overrides (tenant_id, feature_key, is_on, starts_at, ends_at, note, created_by)
    VALUES (p_tenant_id, p_key, coalesce(p_on, true), _now, _ends, nullif(btrim(p_note), ''), p_actor)
    RETURNING id INTO _id;

    RETURN jsonb_build_object('success', true, 'id', _id, 'tenant_id', p_tenant_id, 'key', p_key,
                              'on', coalesce(p_on, true), 'ends_at', _ends,
                              'display_id', _shop.display_id, 'business_name', _shop.business_name);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_feature_override_set(uuid, uuid, text, boolean, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_feature_override_set(uuid, uuid, text, boolean, integer, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_feature_override_end(p_actor uuid, p_override_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _row public.shop_feature_overrides%ROWTYPE;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_feature_override_end is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT public.plan_control_actor_ok(p_actor) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_super_admin');
    END IF;
    UPDATE public.shop_feature_overrides o
       SET closed_at = now(), closed_by = p_actor
     WHERE o.id = p_override_id AND o.closed_at IS NULL
    RETURNING * INTO _row;
    IF _row.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_open');
    END IF;
    RETURN jsonb_build_object('success', true, 'id', _row.id, 'tenant_id', _row.tenant_id, 'key', _row.feature_key);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_feature_override_end(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_feature_override_end(uuid, uuid) TO service_role;
