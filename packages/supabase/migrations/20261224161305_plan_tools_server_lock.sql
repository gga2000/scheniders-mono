-- =====================================================================
-- Paid tools are locked in the database too, not only on the screen
-- =====================================================================
-- Merchant app audit, round 3 (24 Dec 2026, E-01). A locked page only hid a
-- tool: a shop's admin could still call the database for it. The lock below
-- asks tenant_has_feature(), the rule the screen follows, so a shop keeps
-- exactly the tools it sees (trial = Team, demo and Internal = everything,
-- a staff try counts).
--
-- Freeze, never take away: what a shop saved stays readable and what its
-- store already runs keeps running and can be switched off. Only new work
-- with a tool, and the reports made for it, need the plan. Taking, sending
-- and returning orders never asks.
--
-- SWITCH IT OFF (at once, no deploy):
--   INSERT INTO public.admin_settings (key, value) VALUES ('plan_server_lock', '{"on": false}')
--   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
-- SWITCH IT ON AGAIN: the same with {"on": true}, or delete the row.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '3s';

-- True when the shop may use any of the tools. The server's own calls (jobs,
-- routes, staff) are not asked here: they check where they start.
-- Asked about a shop the caller is not in, it answers no, whatever the plan.
CREATE OR REPLACE FUNCTION public.plan_opens(p_tenant_id uuid, VARIADIC p_keys text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT coalesce(auth.role(), '') NOT IN ('authenticated', 'anon')
        OR (p_tenant_id IN (SELECT public.get_user_tenant_ids())
            AND EXISTS (SELECT 1 FROM unnest(p_keys) AS k(feature) WHERE public.tenant_has_feature(p_tenant_id, k.feature)))
        OR EXISTS (SELECT 1 FROM public.admin_settings s
                    WHERE s.key = 'plan_server_lock' AND s.value -> 'on' = 'false'::jsonb);
$function$;

-- Refuses with plan_locked_<first key>, which the app turns into the upgrade panel.
CREATE OR REPLACE FUNCTION public.require_plan_feature(p_tenant_id uuid, VARIADIC p_keys text[])
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF public.plan_opens(p_tenant_id, VARIADIC p_keys) IS NOT TRUE THEN
        RAISE EXCEPTION 'plan_locked_%', p_keys[1] USING ERRCODE = 'P0001';
    END IF;
END;
$function$;

-- The paid store settings a config runs: the editor's settingInUse() rule
-- (apps/platform/components/store-builder-v2/setting-plan.ts).
CREATE OR REPLACE FUNCTION public.store_paid_tools(p_config jsonb)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
    SELECT coalesce(array_agg(t.tool ORDER BY t.tool), '{}')
      FROM (VALUES
          ('segments', jsonb_path_exists(p_config, '$.segments[*]')),
          ('experiments', jsonb_path_exists(p_config, '$.experiments[*] ? (@.status == "running" || @.status == "paused")')),
          ('schedules', jsonb_path_exists(p_config, '$.schedules[*]')),
          ('loyalty', p_config #> '{commerce,loyalty,enabled}' = 'true'::jsonb),
          ('referral', p_config #> '{commerce,referral,enabled}' = 'true'::jsonb),
          ('bundles', EXISTS (
              SELECT 1 FROM jsonb_path_query(p_config, '$.commerce.bundles[*]') b
               WHERE b -> 'enabled' IS DISTINCT FROM 'false'::jsonb)),
          ('free_gift', p_config #> '{commerce,free_gift,enabled}' = 'true'::jsonb),
          ('redirects', jsonb_path_exists(p_config, '$.redirects[*]'))
      ) AS t(tool, runs)
     WHERE t.runs;
$function$;

-- The live store may not start a paid setting the plan does not open. One it
-- already runs passes, whatever else the publish changes.
CREATE OR REPLACE FUNCTION public.store_paid_tools_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_tool text;
BEGIN
    FOR v_tool IN
        SELECT unnest(public.store_paid_tools(NEW.store_config_v2))
        EXCEPT
        SELECT unnest(public.store_paid_tools(OLD.store_config_v2))
    LOOP
        PERFORM public.require_plan_feature(NEW.id, CASE
            WHEN v_tool IN ('segments', 'experiments', 'schedules') THEN 'store.versions'
            WHEN v_tool IN ('loyalty', 'referral') THEN 'loyalty.referrals'
            ELSE 'store.growth'
        END);
    END LOOP;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS store_paid_tools_guard ON public.tenants;
CREATE TRIGGER store_paid_tools_guard
    BEFORE UPDATE OF store_config_v2 ON public.tenants
    FOR EACH ROW WHEN (NEW.store_config_v2 IS DISTINCT FROM OLD.store_config_v2)
    EXECUTE FUNCTION public.store_paid_tools_guard();

-- New rows of a paid tool: the tool's key is the trigger's argument.
CREATE OR REPLACE FUNCTION public.plan_tool_row_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    PERFORM public.require_plan_feature(NEW.tenant_id, TG_ARGV[0]);
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS plan_tool_row_guard ON public.team_goals;
CREATE TRIGGER plan_tool_row_guard
    BEFORE INSERT ON public.team_goals
    FOR EACH ROW EXECUTE FUNCTION public.plan_tool_row_guard('team.performance');

DROP TRIGGER IF EXISTS plan_tool_row_guard ON public.purchase_orders;
CREATE TRIGGER plan_tool_row_guard
    BEFORE INSERT ON public.purchase_orders
    FOR EACH ROW EXECUTE FUNCTION public.plan_tool_row_guard('stock.pro');

-- An order's own line in its chat is written with the order: never asked.
DROP TRIGGER IF EXISTS plan_tool_row_guard ON public.chat_messages;
CREATE TRIGGER plan_tool_row_guard
    BEFORE INSERT ON public.chat_messages
    FOR EACH ROW WHEN (NEW.is_system IS NOT TRUE)
    EXECUTE FUNCTION public.plan_tool_row_guard('team.chat');

DROP TRIGGER IF EXISTS plan_tool_row_guard ON public.expenses;
CREATE TRIGGER plan_tool_row_guard
    BEFORE INSERT ON public.expenses
    FOR EACH ROW WHEN (NEW.is_recurring IS TRUE)
    EXECUTE FUNCTION public.plan_tool_row_guard('expenses.pro');
DROP TRIGGER IF EXISTS plan_tool_row_guard_update ON public.expenses;
CREATE TRIGGER plan_tool_row_guard_update
    BEFORE UPDATE OF is_recurring ON public.expenses
    FOR EACH ROW WHEN (NEW.is_recurring IS TRUE AND OLD.is_recurring IS NOT TRUE)
    EXECUTE FUNCTION public.plan_tool_row_guard('expenses.pro');

REVOKE ALL ON FUNCTION public.plan_opens(uuid, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.require_plan_feature(uuid, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.store_paid_tools(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.store_paid_tools_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.plan_tool_row_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_opens(uuid, text[]) TO service_role;
-- get_dashboard_monthly_sales runs as the caller, so signed-in people may ask it.
GRANT EXECUTE ON FUNCTION public.require_plan_feature(uuid, text[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.store_paid_tools(jsonb) TO service_role;

-- ── The reports of a paid tool: each asks right after its own access check ──


CREATE OR REPLACE FUNCTION public.team_leaderboard(p_since timestamptz DEFAULT NULL)
RETURNS TABLE (
    user_id uuid,
    user_email text,
    total_actions bigint,
    status_changes bigint,
    orders_created bigint,
    orders_printed bigint,
    orders_edited bigint,
    logins bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant uuid := public.require_current_tenant();
BEGIN
    IF NOT public.is_tenant_admin(v_tenant) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(v_tenant, 'team.activity', 'team.performance');

    RETURN QUERY
    SELECT a.user_id,
           max(a.user_email),
           count(*),
           count(*) FILTER (WHERE a.action = 'order.status_change'),
           count(*) FILTER (WHERE a.action = 'order.create'),
           count(*) FILTER (WHERE a.action = 'order.print'),
           count(*) FILTER (WHERE a.action = 'order.edit'),
           count(*) FILTER (WHERE a.action = 'user.login')
      FROM public.activity_logs a
     WHERE a.tenant_id = v_tenant
       AND a.user_id IS NOT NULL
       AND (p_since IS NULL OR a.created_at >= p_since)
     GROUP BY a.user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.team_period_totals(p_start timestamptz, p_end timestamptz)
RETURNS TABLE (
    total_actions bigint,
    orders_created bigint,
    status_changes bigint,
    orders_printed bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant uuid := public.require_current_tenant();
BEGIN
    IF NOT public.is_tenant_admin(v_tenant) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(v_tenant, 'team.activity', 'team.performance');

    RETURN QUERY
    SELECT count(*),
           count(*) FILTER (WHERE a.action = 'order.create'),
           count(*) FILTER (WHERE a.action = 'order.status_change'),
           count(*) FILTER (WHERE a.action = 'order.print')
      FROM public.activity_logs a
     WHERE a.tenant_id = v_tenant
       AND a.user_id IS NOT NULL
       AND a.created_at >= p_start
       AND a.created_at < p_end;
END;
$$;

CREATE OR REPLACE FUNCTION public.team_activity_rollup(p_start timestamptz, p_end timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_result jsonb;
BEGIN
    IF NOT public.is_tenant_admin(v_tenant) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(v_tenant, 'team.activity', 'team.performance');
    IF p_end <= p_start OR p_end - p_start > interval '366 days' THEN
        RAISE EXCEPTION 'window must be between 0 and 366 days' USING ERRCODE = '22023';
    END IF;

    WITH logs AS (
        SELECT a.action, a.created_at AT TIME ZONE 'Asia/Baghdad' AS local_ts
          FROM public.activity_logs a
         WHERE a.tenant_id = v_tenant
           AND a.user_id IS NOT NULL
           AND a.created_at >= p_start
           AND a.created_at < p_end
    )
    SELECT jsonb_build_object(
        'by_day', COALESCE((
            SELECT jsonb_agg(d ORDER BY d.day)
              FROM (SELECT local_ts::date AS day,
                           count(*) AS total_actions,
                           count(*) FILTER (WHERE action = 'order.create') AS orders_created,
                           count(*) FILTER (WHERE action = 'order.status_change') AS status_changes,
                           count(*) FILTER (WHERE action = 'order.print') AS orders_printed
                      FROM logs GROUP BY 1) d), '[]'::jsonb),
        'by_hour', COALESCE((
            SELECT jsonb_agg(h ORDER BY h.hour)
              FROM (SELECT extract(hour FROM local_ts)::int AS hour, count(*) AS n
                      FROM logs GROUP BY 1) h), '[]'::jsonb),
        'by_action', COALESCE((
            SELECT jsonb_agg(x ORDER BY x.n DESC)
              FROM (SELECT action, count(*) AS n FROM logs GROUP BY 1) x), '[]'::jsonb)
    ) INTO v_result;

    RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.team_member_activity_rollup(p_start timestamptz, p_end timestamptz, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_result jsonb;
BEGIN
    IF NOT public.is_tenant_admin(v_tenant) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(v_tenant, 'team.activity', 'team.performance');
    IF p_end <= p_start OR p_end - p_start > interval '366 days' THEN
        RAISE EXCEPTION 'window must be between 0 and 366 days' USING ERRCODE = '22023';
    END IF;

    WITH logs AS (
        SELECT a.action, a.created_at AT TIME ZONE 'Asia/Baghdad' AS local_ts
          FROM public.activity_logs a
         WHERE a.tenant_id = v_tenant
           AND a.user_id = p_user_id
           AND a.created_at >= p_start
           AND a.created_at < p_end
    )
    SELECT jsonb_build_object(
        'by_day', COALESCE((
            SELECT jsonb_agg(d ORDER BY d.day)
              FROM (SELECT local_ts::date AS day,
                           count(*) AS total_actions,
                           count(*) FILTER (WHERE action = 'order.create') AS orders_created,
                           count(*) FILTER (WHERE action = 'order.status_change') AS status_changes,
                           count(*) FILTER (WHERE action = 'order.print') AS orders_printed
                      FROM logs GROUP BY 1) d), '[]'::jsonb),
        'by_hour', COALESCE((
            SELECT jsonb_agg(h ORDER BY h.hour)
              FROM (SELECT extract(hour FROM local_ts)::int AS hour, count(*) AS n
                      FROM logs GROUP BY 1) h), '[]'::jsonb),
        'by_action', COALESCE((
            SELECT jsonb_agg(x ORDER BY x.n DESC)
              FROM (SELECT action, count(*) AS n FROM logs GROUP BY 1) x), '[]'::jsonb)
    ) INTO v_result;

    RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_dashboard_monthly_sales(p_tenant_id uuid, p_months integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_months        integer := LEAST(GREATEST(COALESCE(p_months, 24), 1), 36);
  v_can_see_money boolean;
  v_last_month    timestamp := date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad');
  v_first_month   timestamp;
  v_from          timestamptz;
  v_result        jsonb;
BEGIN
  -- The tool is locked on the server too (plan_server_lock).
  PERFORM public.require_plan_feature(p_tenant_id, 'analytics.pro');
  v_can_see_money := EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'super_admin')
  );
  v_first_month := v_last_month - make_interval(months => v_months - 1);
  v_from := v_first_month AT TIME ZONE 'Asia/Baghdad';

  WITH
  base AS (
    SELECT o.status, o.price,
           o.created_at AT TIME ZONE 'Asia/Baghdad' AS c_local,
           COALESCE(o.delivered_at, o.completed_at) AT TIME ZONE 'Asia/Baghdad' AS r_local
    FROM public.orders o
    WHERE o.tenant_id = p_tenant_id
      AND o.is_archived = false
      AND o.deleted_at IS NULL
      AND o.status <> 'pending_checkout'
      AND (o.created_at >= v_from OR o.delivered_at >= v_from OR o.completed_at >= v_from)
  ),
  months AS (
    SELECT generate_series(v_first_month, v_last_month, interval '1 month') AS m
  ),
  created AS (
    SELECT date_trunc('month', c_local) AS m, count(*)::int AS n
    FROM base WHERE c_local >= v_first_month
    GROUP BY 1
  ),
  realized AS (
    SELECT date_trunc('month', r_local) AS m, COALESCE(sum(price), 0)::bigint AS iqd
    FROM base
    WHERE status IN ('delivered', 'completed') AND r_local >= v_first_month
    GROUP BY 1
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'month',   to_char(months.m, 'YYYY-MM'),
           'orders',  COALESCE(created.n, 0),
           'revenue', CASE WHEN v_can_see_money THEN COALESCE(realized.iqd, 0) END
         ) ORDER BY months.m), '[]'::jsonb)
    INTO v_result
  FROM months
  LEFT JOIN created  ON created.m  = months.m
  LEFT JOIN realized ON realized.m = months.m;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.offer_results(_tenant_id uuid, _from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_cost boolean;
    v_result jsonb;
BEGIN
    IF _tenant_id IS NULL OR NOT (_tenant_id IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'not a member' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(_tenant_id, 'offers');
    IF _from IS NULL OR _to IS NULL OR _to <= _from OR _to - _from > interval '400 days' THEN
        RAISE EXCEPTION 'bad period' USING ERRCODE = '22023';
    END IF;
    v_cost := public.can_see_product_cost(_tenant_id);

    WITH money AS MATERIALIZED (
        SELECT * FROM public.offer_result_money(_tenant_id, _from, _to)
    ),
    refs AS MATERIALIZED (
        SELECT r.kind, r.ref_id, r.name, r.saved, m.order_id, m.outcome, m.total,
               CASE WHEN r.kind IN ('deal', 'bump')
                    THEN CASE WHEN m.outcome = 'delivered' AND NOT r.piece_cost_missing THEN r.piece_kept END
                    ELSE m.kept END AS kept,
               CASE WHEN r.kind IN ('deal', 'bump') THEN m.outcome = 'delivered' AND r.piece_cost_missing
                    ELSE m.cost_missing END AS cost_missing
          FROM public.offer_result_refs(_tenant_id, _from, _to) r
          JOIN money m ON m.order_id = r.order_id
    ),
    per_order AS MATERIALIZED (
        -- An order two offers were on counts once: whole when an offer or a
        -- code priced it, else only what was added to it.
        SELECT m.order_id, m.created_at, m.outcome, m.total, m.kept AS order_kept, m.cost_missing AS order_cost_missing,
               r.order_id IS NOT NULL AS has_offer, r.saved,
               CASE WHEN r.order_id IS NULL OR r.whole THEN m.kept ELSE r.kept END AS offer_kept,
               CASE WHEN r.order_id IS NULL OR r.whole THEN m.cost_missing ELSE coalesce(r.cost_missing, false) END AS offer_cost_missing
          FROM money m
          LEFT JOIN (
              SELECT x.order_id, bool_or(x.kind IN ('offer', 'code')) AS whole, sum(x.saved) AS saved,
                     sum(x.kept) FILTER (WHERE x.kind IN ('deal', 'bump')) AS kept,
                     bool_or(x.cost_missing) AS cost_missing
                FROM refs x GROUP BY x.order_id
          ) r ON r.order_id = m.order_id
         WHERE r.order_id IS NOT NULL OR m.from_store
    )
    SELECT jsonb_build_object(
        'can_see_cost', v_cost,
        'sources', (
            SELECT coalesce(jsonb_agg(s ORDER BY s.orders DESC, s.kind, s.id), '[]'::jsonb)
              FROM (
                SELECT r.kind, r.ref_id AS id, max(r.name) AS name,
                       count(*) AS orders,
                       count(*) FILTER (WHERE r.outcome = 'delivered') AS delivered,
                       count(*) FILTER (WHERE r.outcome = 'returned') AS returned,
                       count(*) FILTER (WHERE r.outcome = 'cancelled') AS cancelled,
                       count(*) FILTER (WHERE r.outcome = 'open') AS open,
                       coalesce(sum(r.total) FILTER (WHERE r.outcome = 'delivered'), 0) AS sales,
                       sum(r.saved) FILTER (WHERE r.outcome = 'delivered') AS saved,
                       CASE WHEN v_cost THEN coalesce(sum(r.kept), 0) END AS kept,
                       CASE WHEN v_cost THEN count(*) FILTER (WHERE r.cost_missing) END AS cost_missing
                  FROM refs r
                 GROUP BY r.kind, r.ref_id
              ) s),
        'events', (
            SELECT coalesce(jsonb_agg(e), '[]'::jsonb)
              FROM (
                SELECT ev.source AS kind, ev.offer_id::text AS id, ev.placement,
                       count(*) FILTER (WHERE ev.event = 'shown') AS shown,
                       count(*) FILTER (WHERE ev.event = 'taken') AS taken
                  FROM public.offer_events ev
                 WHERE ev.tenant_id = _tenant_id AND ev.created_at >= _from AND ev.created_at < _to
                 GROUP BY 1, 2, 3
              ) e),
        'groups', (
            SELECT jsonb_object_agg(CASE WHEN g.has_offer THEN 'with' ELSE 'without' END, to_jsonb(g) - 'has_offer')
              FROM (
                SELECT h.has_offer,
                       count(p.order_id) AS orders,
                       count(*) FILTER (WHERE p.outcome = 'delivered') AS delivered,
                       count(*) FILTER (WHERE p.outcome = 'returned') AS returned,
                       count(*) FILTER (WHERE p.outcome = 'cancelled') AS cancelled,
                       count(*) FILTER (WHERE p.outcome = 'open') AS open,
                       coalesce(sum(p.total) FILTER (WHERE p.outcome = 'delivered'), 0) AS sales,
                       coalesce(sum(p.saved) FILTER (WHERE p.outcome = 'delivered'), 0) AS saved,
                       CASE WHEN v_cost THEN coalesce(sum(p.offer_kept), 0) END AS kept,
                       CASE WHEN v_cost THEN count(*) FILTER (WHERE p.offer_cost_missing) END AS cost_missing,
                       -- Whole delivered orders, for "kept per delivered order" with and without.
                       CASE WHEN v_cost THEN coalesce(sum(p.order_kept) FILTER (WHERE p.outcome = 'delivered'), 0) END AS order_kept,
                       CASE WHEN v_cost THEN count(*) FILTER (WHERE p.outcome = 'delivered' AND NOT p.order_cost_missing) END AS order_kept_count
                  FROM (VALUES (true), (false)) h(has_offer)
                  LEFT JOIN per_order p ON p.has_offer = h.has_offer
                 GROUP BY h.has_offer
              ) g),
        'daily', (
            SELECT coalesce(jsonb_agg(d ORDER BY d.day), '[]'::jsonb)
              FROM (
                SELECT (p.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day,
                       count(*) FILTER (WHERE p.has_offer) AS "with",
                       count(*) FILTER (WHERE NOT p.has_offer) AS without
                  FROM per_order p
                 GROUP BY 1
              ) d)
    ) INTO v_result;
    RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.offer_result_detail(_tenant_id uuid, _kind text, _ids text[], _from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_cost boolean;
    v_result jsonb;
BEGIN
    IF _tenant_id IS NULL OR NOT (_tenant_id IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'not a member' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(_tenant_id, 'offers');
    IF _kind NOT IN ('offer', 'code', 'deal', 'bump') OR coalesce(cardinality(_ids), 0) = 0 OR cardinality(_ids) > 500
       OR _from IS NULL OR _to IS NULL OR _to <= _from OR _to - _from > interval '400 days' THEN
        RAISE EXCEPTION 'bad request' USING ERRCODE = '22023';
    END IF;
    v_cost := public.can_see_product_cost(_tenant_id);

    WITH refs AS MATERIALIZED (
        SELECT r.order_id, sum(r.saved) AS saved, sum(r.piece_kept) AS piece_kept, bool_or(r.piece_cost_missing) AS piece_cost_missing
          FROM public.offer_result_refs(_tenant_id, _from, _to) r
         WHERE r.kind = _kind AND r.ref_id = ANY (_ids)
         GROUP BY r.order_id
    ),
    facts AS MATERIALIZED (
        SELECT m.order_id, m.created_at, m.outcome, r.saved,
               CASE WHEN _kind IN ('deal', 'bump')
                    THEN CASE WHEN m.outcome = 'delivered' AND NOT r.piece_cost_missing THEN r.piece_kept END
                    ELSE m.kept END AS kept
          FROM public.offer_result_money(_tenant_id, _from, _to, ARRAY(SELECT x.order_id FROM refs x)) m
          JOIN refs r ON r.order_id = m.order_id
    )
    SELECT jsonb_build_object(
        'daily', (
            SELECT coalesce(jsonb_agg(d ORDER BY d.day), '[]'::jsonb)
              FROM (SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, count(*) AS orders
                      FROM facts f GROUP BY 1) d),
        'orders', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'id', x.order_id, 'outcome', x.outcome, 'saved', x.saved,
                       'kept', CASE WHEN v_cost THEN x.kept END) ORDER BY x.created_at DESC, x.order_id), '[]'::jsonb)
              FROM (SELECT * FROM facts f ORDER BY f.created_at DESC, f.order_id LIMIT 100) x)
    ) INTO v_result;
    RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.price_test_report(p_test_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    t public.price_tests%ROWTYPE;
    v_ship_rate numeric;
    v_deliver_rate numeric;
    v_result jsonb;
BEGIN
    SELECT * INTO t FROM public.price_tests WHERE id = p_test_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'price test not found' USING ERRCODE = 'P0002';
    END IF;
    -- Shop members need the money permission. The storefront's service role
    -- and a direct database session (staff checks) may read any test.
    IF session_user <> 'postgres'
       AND coalesce(auth.role(), '') <> 'service_role'
       AND NOT public.has_tenant_permission(t.tenant_id, 'system.financials.view') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    -- The tool is locked on the server too (plan_server_lock).
    PERFORM public.require_plan_feature(t.tenant_id, 'price.tests');

    -- The shop's own odds, from storefront orders 7 to 90 days old (old
    -- enough to have finished): how many open orders ship, and how many
    -- shipped parcels are delivered rather than refused.
    WITH done AS (
        SELECT o.status
        FROM public.orders o
        WHERE o.tenant_id = t.tenant_id
          AND o.source = 'storefront'
          AND o.deleted_at IS NULL
          AND coalesce(o.is_test, false) = false
          AND o.status <> 'pending_checkout'
          AND o.created_at BETWEEN now() - interval '90 days' AND now() - interval '7 days'
    )
    SELECT
        coalesce(
            count(*) FILTER (WHERE status IN ('delivered', 'completed', 'rejected', 'refund_delivered', 'return_pending', 'in_transit'))::numeric
            / nullif(count(*) FILTER (WHERE status IN ('delivered', 'completed', 'rejected', 'refund_delivered', 'return_pending', 'in_transit', 'cancelled', 'no_response')), 0),
            0.7),
        coalesce(
            count(*) FILTER (WHERE status IN ('delivered', 'completed'))::numeric
            / nullif(count(*) FILTER (WHERE status IN ('delivered', 'completed', 'rejected', 'refund_delivered', 'return_pending')), 0),
            0.9)
    INTO v_ship_rate, v_deliver_rate
    FROM done;

    WITH arms AS (
        SELECT a->>'id' AS arm_id, (a->>'price')::integer AS price
        FROM jsonb_array_elements(t.arms) a
    ),
    visitors AS (
        SELECT arm_id, count(*) AS n
        FROM public.price_test_visitors
        WHERE test_id = t.id
        GROUP BY arm_id
    ),
    tagged AS (
        SELECT DISTINCT ON (pto.order_id) pto.order_id, pto.arm_id
        FROM public.price_test_orders pto
        WHERE pto.test_id = t.id
        ORDER BY pto.order_id, pto.created_at
    ),
    -- Only the test product's own lines count: what it sold for, what it
    -- cost, and the parcel's courier and Fermi fee. Other perfumes in the same
    -- order, and lines added after the order (post-purchase deals), are left
    -- out: they do not depend on the test price. An order that does not hold
    -- the product at its checkout price is not counted at all.
    lines AS (
        SELECT
            tg.arm_id,
            o.id AS order_id,
            sum(greatest(coalesce((li->>'quantity')::numeric, 1), 0) * coalesce((li->>'price')::numeric, 0)) AS revenue,
            sum(greatest(coalesce((li->>'quantity')::numeric, 1), 0)) AS qty
        FROM tagged tg
        JOIN public.orders o ON o.id = tg.order_id
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) li
        WHERE li->>'product_id' = t.product_id::text
          AND NOT (li ? 'added_after_order')
        GROUP BY tg.arm_id, o.id
    ),
    counted AS (
        SELECT
            l.arm_id,
            o.id,
            o.status,
            o.created_at,
            l.revenue + coalesce(o.delivery_fee, 0) AS collected,
            l.qty * coalesce(p.cost, 0) AS goods_cost,
            coalesce(
                (SELECT max(ps.shipment_charge) FROM public.prime_shipments ps WHERE ps.order_id = o.id),
                t.courier_fee_iqd
            ) AS courier
        FROM lines l
        JOIN public.orders o ON o.id = l.order_id
        LEFT JOIN public.products p ON p.id = t.product_id AND p.tenant_id = t.tenant_id
        WHERE o.tenant_id = t.tenant_id
          AND o.deleted_at IS NULL
          AND coalesce(o.is_test, false) = false
          AND o.status <> 'pending_checkout'
          AND NOT (o.abandoned_cart_order_id IS NOT NULL AND o.abandoned_cart_order_id <> o.id)
    ),
    order_rows AS (
        SELECT
            arm_id,
            CASE
                WHEN status IN ('delivered', 'completed') THEN 'delivered'
                WHEN status IN ('rejected', 'refund_delivered', 'return_pending') THEN 'refused'
                WHEN status IN ('cancelled', 'no_response') THEN 'cancelled'
                WHEN status = 'in_transit' THEN 'shipped'
                ELSE 'open'
            END AS outcome,
            round(collected - goods_cost - courier - 55)::integer AS profit_if_delivered,
            courier::integer AS loss_if_refused,
            created_at
        FROM counted
    )
    SELECT jsonb_build_object(
        'test', jsonb_build_object(
            'id', t.id,
            'name', t.name,
            'product_id', t.product_id,
            'status', t.status,
            'started_at', t.started_at,
            'stopped_at', t.stopped_at,
            'courier_fee_iqd', t.courier_fee_iqd
        ),
        'odds', jsonb_build_object('ship', round(v_ship_rate, 4), 'deliver', round(v_deliver_rate, 4)),
        'arms', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'id', a.arm_id,
                'price', a.price,
                'visitors', coalesce(v.n, 0)
            ) ORDER BY a.price DESC), '[]'::jsonb)
            FROM arms a LEFT JOIN visitors v ON v.arm_id = a.arm_id
        ),
        'orders', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'arm_id', r.arm_id,
                'outcome', r.outcome,
                'profit_if_delivered', r.profit_if_delivered,
                'loss_if_refused', r.loss_if_refused,
                'created_at', r.created_at
            ) ORDER BY r.created_at), '[]'::jsonb)
            FROM order_rows r
        )
    ) INTO v_result;

    RETURN v_result;
END;
$$;

COMMIT;
