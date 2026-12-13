-- Plans phase 2, round 5 (Ali "go", 2026-12-11): Start's monthly allowances
-- and pausing people after a move to a smaller plan.
--
-- 1. Two new switches, both open on Team:
--      orders.screenshots  reading orders off chat photos (Start: 10 a month)
--      prime.statements    importing Prime delivery statements (Start: 4 a month)
--    The numbers live on plan_limits (null = no limit), like max_products.
--    A month is a calendar month in Baghdad.
-- 2. plan_usage counts the photo reads (nothing else records them); the
--    statements are counted from delivery_imports itself (an undone import,
--    status 'cancelled', gives its place back). Taking a read and giving it
--    back are for the server only; members may read their own counts.
-- 3. A paused person (user_profiles.is_active false: no sign-in, account and
--    records kept) no longer holds a seat, so a shop can pause the extra
--    people and move to a plan with fewer seats; bringing someone back needs
--    a free seat (freeze, never take away).
-- Mirror of packages/shared/src/plan-features.ts (plan-features.test.ts reads
-- the newest seed below and keeps the two lists equal).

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
    ('orders.screenshots', 'growth'),
    ('customers.insights', 'growth'),
    ('store.growth', 'growth'),
    ('store.domain', 'growth'),
    ('store.languages', 'growth'),
    ('store.design', 'growth'),
    ('store.sections', 'growth'),
    ('store.looks', 'growth'),
    ('store.pages', 'growth'),
    ('store.discounts', 'growth'),
    ('analytics.history', 'growth'),
    ('reports.full', 'growth'),
    ('finance.profit', 'growth'),
    ('expenses.pro', 'growth'),
    ('team.roles', 'growth'),
    ('team.activity', 'growth'),
    ('team.chat', 'growth'),
    ('payroll', 'growth'),
    ('prime.reports', 'growth'),
    ('prime.statements', 'growth'),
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

-- ── The numbers ─────────────────────────────────────────────────────────────
ALTER TABLE public.plan_limits
    ADD COLUMN IF NOT EXISTS monthly_screenshot_reads integer,
    ADD COLUMN IF NOT EXISTS monthly_prime_statements integer;

COMMENT ON COLUMN public.plan_limits.monthly_screenshot_reads IS
    'Chat photos read into orders per Baghdad month (null = no limit). Counted in plan_usage.';
COMMENT ON COLUMN public.plan_limits.monthly_prime_statements IS
    'Prime delivery statements imported per Baghdad month (null = no limit). Counted from delivery_imports.';

UPDATE public.plan_limits
   SET monthly_screenshot_reads = 10, monthly_prime_statements = 4
 WHERE plan = 'starter';

-- ── The month ───────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.plan_month_start()
 RETURNS timestamptz
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
$function$;

-- ── The photo-read counter ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plan_usage (
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('screenshot_reads')),
    month date NOT NULL,
    used integer NOT NULL DEFAULT 0 CHECK (used >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, kind, month)
);

COMMENT ON TABLE public.plan_usage IS
    'Monthly counts of plan allowances that leave no record of their own (photo reads). Written only by take/give_back_screenshot_read.';

ALTER TABLE public.plan_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plan_usage_members_read ON public.plan_usage;
CREATE POLICY plan_usage_members_read ON public.plan_usage
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.plan_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.plan_usage TO authenticated;
GRANT ALL ON public.plan_usage TO service_role;

-- What the shop used this month of an allowance, and its plan's limit (null = none).
CREATE OR REPLACE FUNCTION public.plan_allowance(p_tenant_id uuid, p_kind text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _plan public.plan_tier;
    _limit integer;
    _used integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    _plan := public.tenant_effective_plan(p_tenant_id);

    IF p_kind = 'screenshot_reads' THEN
        SELECT pl.monthly_screenshot_reads INTO _limit FROM public.plan_limits pl WHERE pl.plan = _plan;
        SELECT coalesce(sum(u.used), 0)::integer INTO _used
          FROM public.plan_usage u
         WHERE u.tenant_id = p_tenant_id AND u.kind = p_kind
           AND u.month = public.plan_month_start()::date;
    ELSIF p_kind = 'prime_statements' THEN
        SELECT pl.monthly_prime_statements INTO _limit FROM public.plan_limits pl WHERE pl.plan = _plan;
        SELECT count(*)::integer INTO _used
          FROM public.delivery_imports d
         WHERE d.tenant_id = p_tenant_id AND d.status <> 'cancelled'
           AND d.created_at >= public.plan_month_start();
    ELSE
        RAISE EXCEPTION 'unknown allowance %', p_kind USING ERRCODE = '22023';
    END IF;

    RETURN jsonb_build_object(
        'kind', p_kind,
        'used', _used,
        'limit', CASE WHEN _limit IS NULL OR _limit < 0 THEN NULL ELSE _limit END);
END;
$function$;

REVOKE ALL ON FUNCTION public.plan_allowance(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_allowance(uuid, text) TO authenticated, service_role;

-- One photo read for the shop, or none when its plan's month is used up.
CREATE OR REPLACE FUNCTION public.take_screenshot_read(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _month date := public.plan_month_start()::date;
    _limit integer;
    _used integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    -- Two photos at once cannot both take the last read.
    PERFORM pg_advisory_xact_lock(hashtext('plan_usage:screenshot_reads:' || p_tenant_id::text));
    SELECT pl.monthly_screenshot_reads INTO _limit
      FROM public.plan_limits pl WHERE pl.plan = public.tenant_effective_plan(p_tenant_id);
    IF _limit < 0 THEN
        _limit := NULL;
    END IF;
    SELECT coalesce(sum(u.used), 0)::integer INTO _used
      FROM public.plan_usage u
     WHERE u.tenant_id = p_tenant_id AND u.kind = 'screenshot_reads' AND u.month = _month;
    IF _limit IS NOT NULL AND _used >= _limit THEN
        RETURN jsonb_build_object('allowed', false, 'used', _used, 'limit', _limit, 'month', _month);
    END IF;

    INSERT INTO public.plan_usage AS u (tenant_id, kind, month, used)
    VALUES (p_tenant_id, 'screenshot_reads', _month, 1)
    ON CONFLICT (tenant_id, kind, month) DO UPDATE SET used = u.used + 1, updated_at = now();
    RETURN jsonb_build_object('allowed', true, 'used', _used + 1, 'limit', _limit, 'month', _month);
END;
$function$;

-- A read that never happened (the AI day refused it, or the read failed) is given back.
CREATE OR REPLACE FUNCTION public.give_back_screenshot_read(p_tenant_id uuid, p_month date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    UPDATE public.plan_usage
       SET used = used - 1, updated_at = now()
     WHERE tenant_id = p_tenant_id AND kind = 'screenshot_reads' AND month = p_month AND used > 0;
END;
$function$;

REVOKE ALL ON FUNCTION public.take_screenshot_read(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.give_back_screenshot_read(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_screenshot_read(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.give_back_screenshot_read(uuid, date) TO service_role;

-- ── Prime statements: the import record is the count ───────────────────────
CREATE OR REPLACE FUNCTION public.enforce_plan_statement_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _limit integer;
    _used integer;
BEGIN
    IF NEW.tenant_id IS NULL OR NEW.status = 'cancelled' THEN
        RETURN NEW;
    END IF;
    SELECT pl.monthly_prime_statements INTO _limit
      FROM public.plan_limits pl WHERE pl.plan = public.tenant_effective_plan(NEW.tenant_id);
    IF _limit IS NULL OR _limit < 0 THEN
        RETURN NEW;
    END IF;
    -- Two imports at once cannot both take the last place.
    PERFORM pg_advisory_xact_lock(hashtext('plan_statements:' || NEW.tenant_id::text));
    SELECT count(*) INTO _used
      FROM public.delivery_imports d
     WHERE d.tenant_id = NEW.tenant_id AND d.status <> 'cancelled'
       AND d.created_at >= public.plan_month_start();
    IF _used >= _limit THEN
        RAISE EXCEPTION 'plan_limit_statements' USING ERRCODE = 'P0001', DETAIL = _limit::text;
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_plan_statement_limit ON public.delivery_imports;
CREATE TRIGGER trg_plan_statement_limit
    BEFORE INSERT ON public.delivery_imports
    FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_statement_limit();

-- ── Seats: a paused person holds none ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.team_seats_used(_tenant_id uuid, _except_user uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN (SELECT count(*) FROM public.tenant_members m
              LEFT JOIN public.user_profiles up ON up.id = m.user_id
             WHERE m.tenant_id = _tenant_id AND m.status = 'active'
               AND coalesce(up.is_active, true)
               AND m.user_id IS DISTINCT FROM _except_user)
         + (SELECT count(*) FROM public.team_invites i
             WHERE i.tenant_id = _tenant_id AND i.status = 'pending' AND i.expires_at > now());
END;
$function$;

CREATE OR REPLACE FUNCTION public.team_seats(_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _members integer;
    _paused integer;
    _pending integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (_tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    SELECT count(*) FILTER (WHERE coalesce(up.is_active, true)),
           count(*) FILTER (WHERE NOT coalesce(up.is_active, true))
      INTO _members, _paused
      FROM public.tenant_members m
      LEFT JOIN public.user_profiles up ON up.id = m.user_id
     WHERE m.tenant_id = _tenant_id AND m.status = 'active';
    SELECT count(*) INTO _pending FROM public.team_invites
     WHERE tenant_id = _tenant_id AND status = 'pending' AND expires_at > now();
    RETURN jsonb_build_object(
        'limit', public.team_seat_limit(_tenant_id),
        'used', _members + _pending,
        'members', _members,
        'paused', _paused,
        'pending', _pending);
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_team_member_active(p_user_id uuid, p_is_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_tenant uuid;
    v_limit integer;
    v_used integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_is_active IS NULL THEN
        RAISE EXCEPTION 'user id and status are required' USING ERRCODE = '22023';
    END IF;
    IF p_user_id = v_uid THEN
        RAISE EXCEPTION 'you cannot change your own active status' USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.user_id = p_user_id
           AND public.is_tenant_admin(tm.tenant_id)
    ) THEN
        RAISE EXCEPTION 'forbidden: not an admin of this user''s tenant' USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.user_id = p_user_id
           AND NOT public.is_tenant_admin(tm.tenant_id)
    ) THEN
        RAISE EXCEPTION 'forbidden: this user also belongs to a tenant you do not administer'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_profiles up
         WHERE up.id = p_user_id AND up.role = 'super_admin'
    ) THEN
        RAISE EXCEPTION 'forbidden: platform administrators cannot be deactivated here'
            USING ERRCODE = '42501';
    END IF;

    -- A paused person holds no seat (team_seats_used): bringing one back
    -- needs a free seat on every team they are on.
    IF p_is_active AND EXISTS (
        SELECT 1 FROM public.user_profiles up
         WHERE up.id = p_user_id AND NOT coalesce(up.is_active, true)
    ) THEN
        FOR v_tenant IN
            SELECT tm.tenant_id FROM public.tenant_members tm
             WHERE tm.user_id = p_user_id AND tm.status = 'active'
             ORDER BY tm.tenant_id
        LOOP
            v_limit := public.team_seat_limit(v_tenant);
            CONTINUE WHEN v_limit IS NULL;
            PERFORM pg_advisory_xact_lock(hashtext('team_seats:' || v_tenant::text));
            v_used := public.team_seats_used(v_tenant, p_user_id);
            IF v_used >= v_limit THEN
                RAISE EXCEPTION 'team is full: % of % seats used', v_used, v_limit
                    USING ERRCODE = 'PT402', HINT = 'TEAM_LIMIT';
            END IF;
        END LOOP;
    END IF;

    UPDATE public.user_profiles
       SET is_active = p_is_active,
           updated_at = now()
     WHERE id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'user profile not found' USING ERRCODE = 'P0002';
    END IF;
END;
$function$;
