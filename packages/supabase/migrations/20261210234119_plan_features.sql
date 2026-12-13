-- =====================================================================
-- Which plan opens which tool (Ali, 2026-12-10, thread "Design plan
-- features and upgrade prompts")
-- =====================================================================
-- Start (starter) runs the whole order path for one person. Team (growth)
-- opens most tools for 3 people. Business (professional) holds the standout
-- tools for 8 people. A shop in its trial counts as Team at least; demo,
-- Custom and Internal shops open everything.
--
--   1. People: Start 1, Team 3 with no extra seats, Business 8 (+5,000 each).
--   2. Products: Start 50 (plan_limits.max_products); the others no cap.
--   3. plan_features: one row per tool group, the lowest plan that opens it.
--      Same list as packages/shared/src/plan-features.ts (a test keeps them
--      equal).
--   4. tenant_effective_plan / tenant_has_feature: the one rule the database
--      reads. A key it does not know opens nothing.
--   5. tenant_offers_allowed reads the "offers" switch (a trial on Start now
--      has offers, like every trial).
--   6. team_seat_limit follows the effective plan, so a trial has Team's 3.
--   7. Start can't add a 51st product (insert, or bringing one back from the
--      archive). Products a shop already has stay and keep selling.
--   8. Shield: Start sees the colour and the score on every order; the report
--      (other stores' record, the reasons, the network rate) is Team's.
--
-- What never sits behind a switch: taking, confirming, shipping, delivering
-- and returning orders, and the money for them.
-- =====================================================================

-- 1. People per plan ----------------------------------------------------------
UPDATE public.plan_limits SET max_team_members = 1 WHERE plan = 'starter';
UPDATE public.plan_limits SET max_team_members = 3, extra_member_price_iqd = NULL WHERE plan = 'growth';
UPDATE public.plan_limits SET max_team_members = 8 WHERE plan = 'professional';

-- 2. Products per plan --------------------------------------------------------
ALTER TABLE public.plan_limits ADD COLUMN IF NOT EXISTS max_products integer NOT NULL DEFAULT -1;
COMMENT ON COLUMN public.plan_limits.max_products IS
    'Products a shop on this plan can have live (not archived, not supplies); -1 = no cap. Existing products past the cap stay.';
UPDATE public.plan_limits SET max_products = 50 WHERE plan = 'starter';

-- 3. The switches -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plan_features (
    feature_key text PRIMARY KEY,
    min_plan public.plan_tier NOT NULL CHECK (min_plan::text IN ('starter', 'growth', 'professional')),
    created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.plan_features IS
    'The lowest plan that opens each tool group. Mirror of packages/shared/src/plan-features.ts.';

ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS anyone_read_plan_features ON public.plan_features;
CREATE POLICY anyone_read_plan_features ON public.plan_features FOR SELECT USING (true);
REVOKE ALL ON public.plan_features FROM anon, authenticated;
GRANT SELECT ON public.plan_features TO anon, authenticated;
GRANT ALL ON public.plan_features TO service_role;

INSERT INTO public.plan_features (feature_key, min_plan) VALUES
    ('whatsapp.auto', 'growth'),
    ('whatsapp.broadcast', 'growth'),
    ('shield.report', 'growth'),
    ('carts.recovery', 'growth'),
    ('offers', 'growth'),
    ('ads.meta', 'growth'),
    ('products.unlimited', 'growth'),
    ('products.pro', 'growth'),
    ('orders.filters', 'growth'),
    ('orders.bulk', 'growth'),
    ('customers.insights', 'growth'),
    ('store.growth', 'growth'),
    ('store.domain', 'growth'),
    ('store.languages', 'growth'),
    ('store.design', 'growth'),
    ('analytics.history', 'growth'),
    ('reports.full', 'growth'),
    ('finance.profit', 'growth'),
    ('expenses.pro', 'growth'),
    ('team.roles', 'growth'),
    ('team.activity', 'growth'),
    ('team.chat', 'growth'),
    ('payroll', 'growth'),
    ('prime.reports', 'growth'),
    ('bots.staff', 'growth'),
    ('vault.cloud', 'growth'),
    ('claude.mcp', 'professional'),
    ('store.versions', 'professional'),
    ('price.tests', 'professional'),
    ('loyalty.referrals', 'professional'),
    ('finance.full', 'professional'),
    ('team.performance', 'professional'),
    ('stock.pro', 'professional'),
    ('permissions.custom', 'professional'),
    ('store.css', 'professional'),
    ('ads.pro', 'professional'),
    ('analytics.pro', 'professional')
ON CONFLICT (feature_key) DO UPDATE SET min_plan = EXCLUDED.min_plan;

-- 4. The rule -----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_rank(p_plan public.plan_tier)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
    SELECT CASE p_plan::text
               WHEN 'starter' THEN 1
               WHEN 'growth' THEN 2
               WHEN 'professional' THEN 3
               ELSE 4
           END;
$function$;

-- The plan a shop's tools follow: a trial is Team at least, a demo store
-- shows everything. Same rule as effectivePlan() in plan-features.ts.
CREATE OR REPLACE FUNCTION public.tenant_effective_plan(p_tenant_id uuid)
RETURNS public.plan_tier
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT CASE
               WHEN t.is_demo THEN 'internal'::public.plan_tier
               WHEN t.status::text = 'trial' AND t.plan::text = 'starter' THEN 'growth'::public.plan_tier
               ELSE t.plan
           END
      FROM public.tenants t
     WHERE t.id = p_tenant_id;
$function$;

CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT COALESCE((
        SELECT public.plan_rank(public.tenant_effective_plan(p_tenant_id)) >= public.plan_rank(f.min_plan)
          FROM public.plan_features f
         WHERE f.feature_key = p_key), false);
$function$;

-- Internal: SECURITY DEFINER functions and the server call them; the apps
-- read tenants.plan / status / is_demo and plan-features.ts.
REVOKE ALL ON FUNCTION public.plan_rank(public.plan_tier) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_rank(public.plan_tier) TO service_role;
REVOKE ALL ON FUNCTION public.tenant_effective_plan(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_effective_plan(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.tenant_has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) TO service_role;

-- 5. Offers read the switch ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.tenant_offers_allowed(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT public.tenant_has_feature(p_tenant_id, 'offers');
$function$;
REVOKE ALL ON FUNCTION public.tenant_offers_allowed(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_offers_allowed(uuid) TO service_role;

-- 6. People follow the effective plan -----------------------------------------
CREATE OR REPLACE FUNCTION public.team_seat_limit(_tenant_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _plan public.plan_tier;
    _pending public.plan_tier;
BEGIN
    _plan := public.tenant_effective_plan(_tenant_id);
    IF _plan IS NULL THEN
        RETURN NULL;
    END IF;
    SELECT s.pending_plan INTO _pending
      FROM public.subscriptions s WHERE s.tenant_id = _tenant_id ORDER BY s.created_at DESC LIMIT 1;
    RETURN least(public.plan_seat_limit(_tenant_id, _plan),
                 CASE WHEN _pending IS NULL THEN NULL ELSE public.plan_seat_limit(_tenant_id, _pending) END);
END;
$function$;

-- 7. Start's product cap ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_plan_product_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _cap integer;
    _live integer;
BEGIN
    -- Only a product that becomes live counts: a new one, or one brought back
    -- from the archive or out of the supplies.
    IF COALESCE(NEW.is_archived, false) OR NEW.is_supply THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NOT COALESCE(OLD.is_archived, false) AND NOT OLD.is_supply THEN
        RETURN NEW;
    END IF;

    SELECT pl.max_products INTO _cap
      FROM public.plan_limits pl
     WHERE pl.plan = public.tenant_effective_plan(NEW.tenant_id);
    IF _cap IS NULL OR _cap < 0 THEN
        RETURN NEW;
    END IF;

    -- Two saves at once can't both take the last place.
    PERFORM pg_advisory_xact_lock(hashtext('plan_product_cap:' || NEW.tenant_id::text));
    SELECT count(*) INTO _live
      FROM public.products p
     WHERE p.tenant_id = NEW.tenant_id
       AND p.id <> NEW.id
       AND NOT COALESCE(p.is_archived, false)
       AND NOT p.is_supply;
    IF _live >= _cap THEN
        RAISE EXCEPTION 'plan_limit_products' USING ERRCODE = 'P0001', DETAIL = _cap::text;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.enforce_plan_product_cap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_plan_product_cap ON public.products;
CREATE TRIGGER trg_plan_product_cap
    BEFORE INSERT OR UPDATE OF is_archived, is_supply ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_product_cap();

-- 8. Shield: the colour on every plan, the report on Team ---------------------
CREATE OR REPLACE FUNCTION public.shield_lookup(p_phones text[])
 RETURNS TABLE(phone text, band text, score integer, confidence text, stores integer, outcomes integer, delivered integer, delivered_stores integer, bad jsonb, sequence text[], last_bad_orders_ago integer, trend text, trust integer, trust_new boolean, trust_steps jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_report boolean := public.tenant_has_feature(v_tenant, 'shield.report');
    v_norms text[];
    v_recent bigint;
BEGIN
    IF COALESCE(cardinality(p_phones), 0) = 0 THEN RETURN; END IF;
    IF cardinality(p_phones) > 200 THEN
        RAISE EXCEPTION 'shield_lookup: at most 200 phones per call' USING ERRCODE = '22023';
    END IF;

    -- Only numbers that already ordered from this store: nobody can map the
    -- network by pasting phone lists.
    SELECT array_agg(DISTINCT n) INTO v_norms
      FROM (SELECT public.normalize_phone_for_search(p) AS n FROM unnest(p_phones) p) x
     WHERE length(n) = 10
       AND EXISTS (SELECT 1 FROM public.customer_trust ct WHERE ct.tenant_id = v_tenant AND ct.phone = x.n);
    IF v_norms IS NULL THEN RETURN; END IF;

    -- Same new-number burst guard as shield_customer_trust: when a store adds
    -- 500+ new numbers in an hour (bulk fake orders), those numbers wait an
    -- hour before they show network data.
    WITH ph AS (
        SELECT public.normalize_phone_for_search(o.phone) AS n, min(o.created_at) AS first_at
          FROM public.orders o
         WHERE o.tenant_id = v_tenant AND o.deleted_at IS NULL AND NOT COALESCE(o.is_test, false)
         GROUP BY 1
    ), burst AS (
        SELECT count(*) > 500 AS on FROM ph WHERE ph.first_at > now() - interval '1 hour'
    )
    SELECT array_agg(x.n) INTO v_norms
      FROM unnest(v_norms) AS x(n), burst
     WHERE NOT (burst.on AND EXISTS (SELECT 1 FROM ph WHERE ph.n = x.n AND ph.first_at > now() - interval '1 hour'));
    IF v_norms IS NULL THEN RETURN; END IF;

    SELECT COALESCE(sum(l.phones), 0) INTO v_recent
      FROM shield.lookup_log l
     WHERE l.tenant_id = v_tenant AND l.at > now() - interval '1 hour';
    IF v_recent + cardinality(v_norms) > 6000 THEN
        RAISE EXCEPTION 'shield_lookup: hourly lookup limit reached' USING ERRCODE = '54000';
    END IF;
    INSERT INTO shield.lookup_log (tenant_id, phones) VALUES (v_tenant, cardinality(v_norms));

    -- Without the report (Start), only the colour and the score leave.
    RETURN QUERY
    SELECT c.phone, c.band, c.score, c.confidence,
           CASE WHEN v_report THEN c.stores END,
           CASE WHEN v_report THEN c.outcomes END,
           CASE WHEN v_report THEN c.delivered END,
           CASE WHEN v_report THEN c.delivered_stores END,
           CASE WHEN v_report THEN c.bad END,
           CASE WHEN v_report THEN c.sequence END,
           CASE WHEN v_report THEN c.last_bad_orders_ago END,
           CASE WHEN v_report THEN c.trend END,
           t.trust, t.trust_new,
           CASE WHEN v_report THEN t.trust_steps ELSE '[]'::jsonb END
      FROM shield.compute(v_tenant, v_norms) c
      JOIN shield.trust(v_tenant, v_norms) t ON t.phone = c.phone;
END;
$function$;

CREATE OR REPLACE FUNCTION public.shield_risky_open_orders(p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, order_id text, customer_name text, status text, created_at timestamp with time zone, own_tier text, network_band text, trust integer, worst_kind text, worst_src text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_report boolean := public.tenant_has_feature(v_tenant, 'shield.report');
BEGIN
    RETURN QUERY
    WITH open AS (
        SELECT o.id, o.order_id, o.customer_name, o.status::text AS status, o.created_at,
               public.normalize_phone_for_search(o.phone) AS n
          FROM public.orders o
         WHERE o.tenant_id = v_tenant
           AND o.deleted_at IS NULL
           AND NOT COALESCE(o.is_test, false)
           AND NOT COALESCE(o.is_return, false)
           AND o.status::text IN ('new', 'contacted', 'confirmed', 'suspended')
           AND o.created_at >= now() - interval '14 days'
    ), t AS (
        SELECT * FROM shield.trust(v_tenant, (SELECT array_agg(DISTINCT n) FROM open WHERE length(n) = 10))
    ), net AS (
        SELECT c.phone, c.band FROM shield.compute(v_tenant, (SELECT array_agg(DISTINCT n) FROM open)) c
    )
    SELECT o.id, o.order_id, o.customer_name, o.status, o.created_at, ct.trust_tier, COALESCE(net.band, 'none'),
           t.trust,
           -- The reason is the report's (Team); Start sees the colour.
           CASE WHEN v_report THEN w.kind END,
           CASE WHEN v_report THEN w.src END
      FROM open o
      JOIN t ON t.phone = o.n
      LEFT JOIN net ON net.phone = o.n
      LEFT JOIN public.customer_trust ct ON ct.tenant_id = v_tenant AND ct.phone = o.n
      -- The step that cost the most points names the reason on the row.
      LEFT JOIN LATERAL (
          SELECT s ->> 'kind' AS kind, s ->> 'src' AS src
            FROM jsonb_array_elements(t.trust_steps) s
           WHERE (s ->> 'pts')::int < 0
           ORDER BY (s ->> 'pts')::int, (s ->> 'src') = 'own' DESC
           LIMIT 1
      ) w ON true
     WHERE NOT t.trust_new AND t.trust < 80
     ORDER BY t.trust, o.created_at
     LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
END;
$function$;

CREATE OR REPLACE FUNCTION public.shield_store_score(p_days integer DEFAULT 30)
 RETURNS TABLE(own_finished integer, own_delivered integer, network_rate integer, network_stores integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_from timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(p_days, 30), 7), 365));
    v_demo boolean := public.tenant_is_demo(v_tenant);
    v_report boolean := public.tenant_has_feature(v_tenant, 'shield.report');
BEGIN
    RETURN QUERY
    WITH per AS (
        SELECT e.tenant_id, count(*)::int AS n, count(*) FILTER (WHERE e.outcome = 'delivered')::int AS d
          FROM shield.events e
         WHERE e.occurred_at >= v_from
           AND (e.tenant_id = v_tenant
                OR NOT EXISTS (SELECT 1 FROM public.tenants dt WHERE dt.id = e.tenant_id AND dt.is_demo))
         GROUP BY e.tenant_id
    ), net AS (
        SELECT count(*)::int AS stores, avg(d::numeric / n) AS rate
          FROM per WHERE tenant_id <> v_tenant AND n >= 30 AND NOT v_demo
    )
    -- The network's rate beside the shop's own is the report's (Team).
    SELECT COALESCE((SELECT n FROM per WHERE tenant_id = v_tenant), 0),
           COALESCE((SELECT d FROM per WHERE tenant_id = v_tenant), 0),
           CASE WHEN v_report AND net.stores >= 3 THEN round(100 * net.rate)::int END,
           CASE WHEN v_report AND net.stores >= 3 THEN net.stores END
      FROM net;
END;
$function$;
