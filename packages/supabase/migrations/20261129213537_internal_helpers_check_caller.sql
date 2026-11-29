-- Security week (29 Nov), B-01: the internal helpers check who calls them.
--
-- These SECURITY DEFINER helpers move money (settle_billing_lock charges the
-- month from the wallet) or show one shop's data (billing_lock_snapshot,
-- trial_customer_overlap compares customers across shops, trial_check_run
-- ends a trial). Only the service role may execute them today, but that rests
-- on the grants alone: a later DROP and CREATE gets Supabase's default
-- grants back (anon and authenticated), and nothing inside would stop a
-- caller then. Each now checks for itself.
--
-- is_internal_caller(): our server (the service role JWT), or a session with
-- no JWT at all opened by the database owner (pg_cron runs as postgres:
-- lift-ended-pauses settles a lock that way). Any other login role with no
-- JWT is not internal.
--
-- settle_billing_lock, billing_lock_snapshot: the merchant reaches them
-- through pay_billing_lock and billing_lock_status (and a credit to their
-- own wallet through the wallet trigger), which keep the merchant's JWT, so
-- someone in that shop passes too (get_user_tenant_ids, the same rule
-- billing_lock_status checks first). Anyone else is refused.
--
-- trial_check_run, trial_customer_overlap: called only from the trial
-- triggers and the hourly sweep. They become SECURITY INVOKER, so inside
-- those definer callers they run as the owner, as before, while a direct
-- call runs as the API role, which is refused. Checked live (29 Nov): no app
-- code and no pg_cron job calls either one directly.
--
-- Grants are unchanged (CREATE OR REPLACE keeps them) and are stated again.

CREATE OR REPLACE FUNCTION public.is_internal_caller()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
    SELECT auth.role() IS NOT DISTINCT FROM 'service_role'
        OR (auth.role() IS NULL AND session_user IN ('postgres', 'supabase_admin'));
$function$;

COMMENT ON FUNCTION public.is_internal_caller() IS
    'True for our server (service role JWT) or a database-owner session with no JWT (pg_cron). Internal helpers check it.';

REVOKE ALL ON FUNCTION public.is_internal_caller() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_internal_caller() TO service_role;

CREATE OR REPLACE FUNCTION public.settle_billing_lock(_tenant_id uuid, _wait boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _sub_id uuid;
    _sub public.subscriptions%ROWTYPE;
    _tenant public.tenants%ROWTYPE;
    _now timestamptz := now();
BEGIN
    -- Our server, a job with no JWT, or someone in this shop (its lock
    -- screen, a credit to its own wallet). Never another shop.
    IF NOT public.is_internal_caller() THEN
        IF NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids() AS m(id) WHERE m.id = _tenant_id) THEN
            RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF _wait THEN
        PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    ELSIF NOT pg_try_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text)) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'busy');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id)) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'not_locked');
    END IF;

    SELECT id INTO _sub_id FROM public.subscriptions
     WHERE tenant_id = _tenant_id ORDER BY created_at DESC LIMIT 1;

    IF _sub_id IS NULL THEN
        -- A trial that never had a subscription row: give it one, due now.
        INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
        SELECT t.id, t.plan, 'trialing', coalesce(t.trial_ends_at, _now), least(coalesce(t.trial_ends_at, _now), _now)
          FROM public.tenants t WHERE t.id = _tenant_id
        RETURNING * INTO _sub;
    ELSIF _wait THEN
        SELECT * INTO _sub FROM public.subscriptions WHERE id = _sub_id FOR UPDATE;
    ELSE
        SELECT * INTO _sub FROM public.subscriptions WHERE id = _sub_id FOR UPDATE SKIP LOCKED;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', true, 'outcome', 'busy');
        END IF;
    END IF;

    IF _wait THEN
        SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id FOR UPDATE;
    ELSE
        SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id FOR UPDATE SKIP LOCKED;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', true, 'outcome', 'busy');
        END IF;
    END IF;

    -- Re-checked under the locks.
    IF NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id)) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'not_locked');
    END IF;

    -- A paused shop is not charged until the pause lifts, so the renewal would
    -- answer on_hold. Change nothing: the lock stays until the month is paid.
    IF _tenant.status = 'limited' THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'on_hold', 'plan', _sub.plan,
                                  'error', 'Shop is paused: not charged until the pause lifts');
    END IF;

    -- Renewal off: no job charges the month (renew_subscription_core answers
    -- not_renewed), so a wallet credit, the hourly job or a lifted pause
    -- changes nothing. The shop paying from its lock screen turns renewal
    -- back on first (pay_billing_lock). Never the demo store, as in the
    -- renewal.
    IF NOT _sub.auto_renew AND NOT coalesce(_tenant.is_demo, false) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'not_renewed', 'plan', _sub.plan,
                                  'error', 'Renewal is off: not charged');
    END IF;

    -- The unpaid period becomes payable again; renew_subscription_core either
    -- charges it (and opens the next month) or puts it back to past_due.
    IF _sub.status = 'past_due' THEN
        _sub.status := (CASE WHEN public.tenant_effective_status(_tenant.status, _tenant.restrictions) = 'trial'
                             THEN 'trialing' ELSE 'active' END)::public.subscription_status;
        UPDATE public.subscriptions SET status = _sub.status, updated_at = _now WHERE id = _sub.id;
    END IF;
    IF _sub.current_period_end > _now THEN
        _sub.current_period_end := _now;
        UPDATE public.subscriptions SET current_period_end = _now, updated_at = _now WHERE id = _sub.id;
    END IF;

    RETURN public.renew_subscription_core(_sub.id, _sub.current_period_end);
END;
$function$;

CREATE OR REPLACE FUNCTION public.billing_lock_snapshot(_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _reason text;
    _since timestamptz;
    _tenant public.tenants%ROWTYPE;
    _plan public.plan_tier;
    _renewal_off boolean;
    _price numeric;
    _allowance integer;
    _left integer;
BEGIN
    -- Our server, a job with no JWT, or someone in this shop (its lock
    -- screen, a credit to its own wallet). Never another shop.
    IF NOT public.is_internal_caller() THEN
        IF NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids() AS m(id) WHERE m.id = _tenant_id) THEN
            RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    SELECT l.reason, l.since INTO _reason, _since FROM public.tenant_billing_lock(_tenant_id) l;

    SELECT coalesce(s.pending_plan, s.plan), NOT s.auto_renew INTO _plan, _renewal_off
      FROM public.subscriptions s WHERE s.tenant_id = _tenant_id ORDER BY s.created_at DESC LIMIT 1;
    _plan := coalesce(_plan, _tenant.plan);
    SELECT pl.lock_order_allowance INTO _allowance FROM public.plan_limits pl WHERE pl.plan = _plan;
    _price := public.subscription_price_iqd(_tenant_id, _plan);

    -- The counter belongs to one lock period; a newer lock starts at the allowance.
    IF _reason IS NOT NULL THEN
        _left := CASE WHEN _tenant.lock_since IS NOT DISTINCT FROM _since AND _tenant.lock_orders_left IS NOT NULL
                      THEN _tenant.lock_orders_left ELSE coalesce(_allowance, 0) END;
    END IF;

    RETURN jsonb_build_object(
        'locked', _reason IS NOT NULL,
        'reason', _reason,
        'since', _since,
        'orders_left', _left,
        'allowance', coalesce(_allowance, 0),
        'plan', _plan,
        'price_iqd', coalesce(_price, 0),
        -- Renewal off: no job charges the month, so money alone never opens
        -- the lock (settle_billing_lock answers not_renewed).
        'renewal_off', coalesce(_renewal_off, false) AND NOT coalesce(_tenant.is_demo, false)
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.trial_customer_overlap(_tenant_id uuid)
RETURNS TABLE (tenant_id uuid, matched integer, customers integer)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _phones text[];
BEGIN
    -- Only ever called from inside the database (a trigger or the hourly
    -- sweep, which run as the owner). Called straight through the API it runs
    -- as the API role, and is refused.
    IF current_user IN ('anon', 'authenticated', 'service_role') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    SELECT array_agg(f.p)
      INTO _phones
      FROM (
            SELECT public.normalize_phone(o.phone) AS p
              FROM public.orders o
             WHERE o.tenant_id = _tenant_id
               AND public.trial_counts_order(o)
             ORDER BY o.created_at, o.id
             LIMIT 30
           ) f;
    IF coalesce(array_length(_phones, 1), 0) < 30 THEN
        RETURN;
    END IF;

    RETURN QUERY
    WITH mine AS (
        SELECT DISTINCT public.trial_fingerprint_digest('customer', p) AS digest
          FROM unnest(_phones) AS p
         -- An Iraqi mobile, as for the owner phone: a short typo matches strangers.
         WHERE length(p) BETWEEN 10 AND 12
    ), total AS (
        SELECT count(*)::integer AS n FROM mine
    )
    SELECT c.tenant_id, count(*)::integer, t.n
      FROM mine m
      JOIN public.trial_customer_digests c ON c.digest = m.digest AND c.tenant_id <> _tenant_id
     CROSS JOIN total t
     GROUP BY c.tenant_id, t.n
    HAVING count(*) >= 5 AND count(*) * 10 >= t.n * 3;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trial_check_run(_tenant_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _status text;
    _created timestamptz;
    _signals jsonb;
    _strong integer;
    _medium integer;
    _overlap jsonb;
    _overlap_stores integer;
    _verdict text;
    _decision text;
BEGIN
    -- Only ever called from inside the database (a trigger or the hourly
    -- sweep, which run as the owner). Called straight through the API it runs
    -- as the API role, and is refused.
    IF current_user IN ('anon', 'authenticated', 'service_role') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    SELECT t.status::text, t.created_at INTO _status, _created
      FROM public.tenants t WHERE t.id = _tenant_id;
    IF NOT FOUND OR public.trial_check_skipped(_tenant_id) THEN
        RETURN NULL;
    END IF;

    -- Every store's identifiers are kept, paying or not: a paying store that
    -- stops paying counts as an earlier store from then on.
    PERFORM public.trial_fingerprints_refresh(_tenant_id);

    IF _status <> 'trial' THEN
        RETURN NULL;
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object('family', h.family, 'source', h.source, 'tenant_id', h.matched)
                              ORDER BY h.family, h.source, h.matched), '[]'::jsonb),
           count(DISTINCT h.digest) FILTER (WHERE h.family = 'prime'),
           count(DISTINCT h.family || ':' || h.digest) FILTER (WHERE h.family IN ('phone', 'email'))
      INTO _signals, _strong, _medium
      FROM (
            SELECT DISTINCT m.family, m.digest, m.source, f.tenant_id AS matched
              FROM public.trial_fingerprints m
              JOIN public.trial_fingerprints f
                ON f.family = m.family AND f.digest = m.digest AND f.tenant_id <> m.tenant_id
              JOIN public.tenants o ON o.id = f.tenant_id
             WHERE m.tenant_id = _tenant_id
               AND o.created_at < _created
               AND NOT public.trial_check_skipped(o.id)
               AND NOT public.tenant_is_paying(o.id)
           ) h;

    -- Customers shared with an earlier store (from 30 delivered orders on):
    -- one medium sign, however many earlier stores share them. Staff see how
    -- many of how many; never which customers.
    SELECT coalesce(jsonb_agg(jsonb_build_object('family', 'customers', 'source', 'customer_overlap',
                                                 'tenant_id', x.tenant_id, 'matched', x.matched,
                                                 'customers', x.customers)
                              ORDER BY x.tenant_id), '[]'::jsonb),
           count(*)
      INTO _overlap, _overlap_stores
      FROM public.trial_customer_overlap(_tenant_id) x
      JOIN public.tenants o ON o.id = x.tenant_id
     WHERE o.created_at < _created
       AND NOT public.trial_check_skipped(o.id)
       AND NOT public.tenant_is_paying(o.id);
    _signals := _signals || _overlap;
    IF _overlap_stores > 0 THEN
        _medium := _medium + 1;
    END IF;

    _verdict := CASE
        WHEN _strong > 0 OR _medium >= 2 THEN 'no_trial'
        WHEN _medium = 1 THEN 'review'
    END;
    IF _verdict IS NULL THEN
        RETURN NULL;
    END IF;

    -- A verdict never goes back down (an earlier store that starts paying
    -- leaves the list of signals, not the decision already taken).
    INSERT INTO public.trial_checks AS c (tenant_id, verdict, signals)
    VALUES (_tenant_id, _verdict, _signals)
    ON CONFLICT (tenant_id) DO UPDATE
       SET verdict = CASE WHEN c.verdict = 'no_trial' THEN 'no_trial' ELSE EXCLUDED.verdict END,
           signals = EXCLUDED.signals,
           updated_at = now()
     WHERE c.signals IS DISTINCT FROM EXCLUDED.signals
        OR (c.verdict = 'review' AND EXCLUDED.verdict = 'no_trial');

    SELECT c.verdict, c.staff_decision INTO _verdict, _decision
      FROM public.trial_checks c WHERE c.tenant_id = _tenant_id;

    IF _verdict = 'no_trial'
       AND _decision IS DISTINCT FROM 'allow_trial'
       AND public.trial_check_end_trial(_tenant_id) THEN
        UPDATE public.trial_checks SET trial_withheld_at = now() WHERE tenant_id = _tenant_id;
        INSERT INTO public.admin_activity_logs (admin_label, tenant_id, action, details)
        VALUES ('system', _tenant_id, 'trial_withheld',
                jsonb_build_object('signals', (SELECT jsonb_agg(DISTINCT s->>'family') FROM jsonb_array_elements(_signals) s)));
    END IF;

    RETURN _verdict;
END;
$function$;

REVOKE ALL ON FUNCTION public.settle_billing_lock(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_billing_lock(uuid, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.billing_lock_snapshot(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_lock_snapshot(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.trial_customer_overlap(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trial_customer_overlap(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.trial_check_run(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trial_check_run(uuid) TO service_role;
