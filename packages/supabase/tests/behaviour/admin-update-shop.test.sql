-- =============================================================================
-- admin_update_shop: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after the admin_update_shop migration)
--   Access:
--     * anon and authenticated cannot run it; the service role can.
--   Status:
--     * suspend and cancel a trial or a paying shop; one log row each, with
--       the status before;
--     * THE MONEY CASE: 'active' over a shop on trial is refused. The old
--       route wrote it, the subscription stayed 'trialing', and the billing
--       lock never held the shop after its trial ended. A locked trial
--       ('past_due') is refused too, and back from hold it is a trial again;
--     * a suspended shop whose trial was never converted comes back on trial
--       when 'active' is asked, and the lock holds it once the trial is over;
--     * 'trial' over a paying shop is refused (its old trial date would lock
--       it at once); 'trial' for a shop with no subscription is allowed, and
--       so is 'trial' for a held trial that was never paid (round 13: one
--       rule for 'trial' and 'active' over it);
--     * 'limited' is refused (pause_tenant sets it), and no status is written
--       over a paused shop (lift_tenant_pause gives its status back);
--     * the demo store's status does not change; its plan can;
--     * the status it already has: nothing written, no log row.
--   Reason:
--     * staff's reason for a hold is on the log row, trimmed; with none given
--       the row has no reason key; one under 3 characters is refused before
--       any write. The old signature without a reason is gone.
--   Plan:
--     * the shop and its subscription get the plan together, one log
--       row names the plan before and a change waiting for the renewal, and
--       that waiting change is left as it is;
--     * a shop and a subscription that disagree are brought together;
--     * THE MONEY CASE: a paid plan is refused on a shop whose subscription
--       renewal never bills (none, 'cancelled', 'incomplete'). The old
--       function set it, and the shop sat on a paid plan with no bill;
--     * a shop behind on payment ('past_due') can change plan: its next
--       top-up pays at that plan;
--     * the house tier ('internal', never billed) can be set on any shop;
--     * the plan record (subscription_plan_changes) gets one row per change.
--   Auto-renew:
--     * written to the shop's one subscription row (a second row is
--       refused), logged once, a repeat is nothing;
--     * refused for a shop with no subscription.
--   All or nothing:
--     * status and plan asked together, status refused: the plan is not
--       written either, and no log row.
--   The actor (20261130100420): the admin's id and the email in admin_users
--     are on the row, never the email the console sends; no staff id, an
--     unknown one, support staff and a super admin who left are refused
--     and nothing is written.
--
-- Runs in CI through run.sh: admin-update-shop.fixture.sql, the migrations in
-- admin-update-shop.migrations, then the newest definition of each function in
-- admin-update-shop.functions (the real tenant_billing_lock among them).
--
-- DO NOT RUN AGAINST PRODUCTION: it inserts fixture shops (rolled back at the
-- end, but it still takes locks).
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error that lists every
-- failed check.
-- =============================================================================

BEGIN;

SELECT set_config('tt.failures', '', true);

CREATE OR REPLACE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true);
    END IF;
END $$;

-- Catalog ---------------------------------------------------------------------
DO $$
DECLARE
    _fn constant text := 'public.admin_update_shop(uuid, public.tenant_status, public.plan_tier, boolean, uuid, text, text, text)';
BEGIN
    PERFORM pg_temp.check('the old signature without a reason is still there',
        to_regprocedure('public.admin_update_shop(uuid, public.tenant_status, public.plan_tier, boolean, uuid, text, text)') IS NULL);
    PERFORM pg_temp.check('access: anon can run it', NOT has_function_privilege('anon', _fn, 'EXECUTE'));
    PERFORM pg_temp.check('access: authenticated can run it', NOT has_function_privilege('authenticated', _fn, 'EXECUTE'));
    PERFORM pg_temp.check('access: the service role cannot run it', has_function_privilege('service_role', _fn, 'EXECUTE'));
END $$;

-- The shops. sub: the status of the shop's only subscription, NULL for none.
CREATE TEMP TABLE tt_shops (
    name text PRIMARY KEY,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    status public.tenant_status NOT NULL,
    plan public.plan_tier NOT NULL DEFAULT 'starter',
    trial_ends_at timestamptz,
    is_demo boolean NOT NULL DEFAULT false,
    sub public.subscription_status,
    sub_plan public.plan_tier NOT NULL DEFAULT 'starter',
    pending public.plan_tier
) ON COMMIT DROP;
GRANT SELECT ON tt_shops TO service_role;

INSERT INTO tt_shops (name, status, trial_ends_at, sub) VALUES
    ('trial',                      'trial',     now() + interval '3 days', 'trialing'),
    ('trial, over',                'trial',     now() - interval '1 hour', 'trialing'),
    ('paying',                     'active',    now() - interval '40 days', 'active'),
    ('hold with a reason',         'active',    now() - interval '40 days', 'active'),
    ('suspended in its trial',     'suspended', now() - interval '1 hour', 'trialing'),
    ('suspended, paying',          'suspended', NULL,                      'active'),
    ('cancelled, paying',          'cancelled', NULL,                      'cancelled'),
    ('no subscription',            'suspended', NULL,                      NULL),
    ('paused',                     'trial',     now() + interval '3 days', 'trialing'),
    ('both asked',                 'trial',     now() + interval '3 days', 'trialing');
INSERT INTO tt_shops (name, status, is_demo, sub) VALUES
    ('demo store',                 'active',    true,                      'active');
INSERT INTO tt_shops (name, status, sub, pending) VALUES
    ('change waiting',             'active',    'active',                  'professional');
INSERT INTO tt_shops (name, status, plan, sub, sub_plan) VALUES
    ('shop and subscription differ', 'active',  'growth',  'active',       'starter'),
    ('house, renewal ended',     'active',    'internal', 'cancelled',    'internal'),
    ('renewal ended',            'active',    'starter',  'cancelled',    'starter'),
    ('never paid',               'active',    'starter',  'incomplete',   'starter'),
    ('behind',                   'active',    'starter',  'past_due',     'starter');

INSERT INTO public.tenants (id, business_name, slug, plan, status, trial_ends_at, is_demo)
SELECT s.id, 'tt ' || s.name, 'tt-' || s.id, s.plan, s.status, s.trial_ends_at, s.is_demo FROM tt_shops s;

INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan)
SELECT s.id, s.sub_plan, s.sub, now() - interval '5 days', now() + interval '25 days', s.pending FROM tt_shops s WHERE s.sub IS NOT NULL;

-- A shop has one subscription row (subscriptions_tenant_id_key): a second
-- is refused.
DO $$
BEGIN
    INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
    SELECT s.id, 'starter', 'cancelled', now() - interval '90 days', now() - interval '60 days'
      FROM tt_shops s WHERE s.name = 'paying';
    RAISE EXCEPTION 'a shop got a second subscription row';
EXCEPTION WHEN unique_violation THEN
    NULL;
END $$;

DO $$
DECLARE
    _admin constant uuid := 'aaaaaaaa-1111-4222-8333-444444444444';
    _id uuid;
    _res jsonb;
    _n integer;
    _row record;
BEGIN
    SET LOCAL ROLE service_role;

    -- Suspend a shop on trial ---------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'trial';
    _res := public.admin_update_shop(_id, 'suspended', NULL, NULL, _admin, ' ops@example.com ', 'bulk');
    PERFORM pg_temp.check('suspend: refused: ' || _res::text, (_res ->> 'success')::boolean AND _res ->> 'status' = 'suspended');
    PERFORM pg_temp.check('suspend: the shop is not suspended',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.status = 'suspended'));
    SELECT count(*) INTO _n FROM public.admin_activity_logs l
     WHERE l.tenant_id = _id AND l.action = 'status_change'
       AND l.admin_user_id = _admin AND l.actor_email = 'boss@example.com' AND l.admin_label IS NULL
       AND l.details = '{"status": "suspended", "previous_status": "trial", "source": "bulk"}'::jsonb;
    PERFORM pg_temp.check('suspend: wanted one log row with the actor, the email in admin_users and the status before, got ' || _n, _n = 1);

    -- The same press again: nothing.
    _res := public.admin_update_shop(_id, 'suspended', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('suspend twice: the second call did not answer success with nothing changed: ' || _res::text,
        (_res ->> 'success')::boolean AND _res -> 'changed' = '[]'::jsonb);
    SELECT count(*) INTO _n FROM public.admin_activity_logs l WHERE l.tenant_id = _id;
    PERFORM pg_temp.check('suspend twice: a second log row was written', _n = 1);

    -- Back: 'active' asked, the trial was never converted, so it is a trial again.
    _res := public.admin_update_shop(_id, 'active', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('reactivate in a trial: came back ' || coalesce(_res ->> 'status', _res::text) || ', not trial',
        (_res ->> 'success')::boolean AND _res ->> 'status' = 'trial');

    -- THE MONEY CASE: 'active' over a shop on trial.
    _res := public.admin_update_shop(_id, 'active', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('money: active over a trial was not refused: ' || _res::text,
        _res = '{"success": false, "error": "still_trial"}'::jsonb);
    SELECT id INTO _id FROM tt_shops WHERE name = 'trial, over';
    _res := public.admin_update_shop(_id, 'active', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('money: active over an ended trial was not refused: ' || _res::text, _res ->> 'error' = 'still_trial');
    PERFORM pg_temp.check('money: an ended trial is no longer locked',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.status = 'trial')
        AND EXISTS (SELECT 1 FROM public.tenant_billing_lock(_id) l WHERE l.reason = 'trial_ended'));

    -- Suspended during its trial, the trial ran out, staff reactivate: locked.
    SELECT id INTO _id FROM tt_shops WHERE name = 'suspended in its trial';
    _res := public.admin_update_shop(_id, 'active', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('money: a shop suspended in its trial came back ' || coalesce(_res ->> 'status', _res::text),
        _res ->> 'status' = 'trial');
    PERFORM pg_temp.check('money: a shop back from a suspension with its trial over is not locked',
        EXISTS (SELECT 1 FROM public.tenant_billing_lock(_id) l WHERE l.reason = 'trial_ended'));
    PERFORM pg_temp.check('money: the log row does not say what the shop went back to',
        EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.tenant_id = _id AND l.action = 'status_change'
                   AND l.details @> '{"status": "trial", "previous_status": "suspended", "source": "single"}'::jsonb));

    -- On hold with staff's reason ---------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'hold with a reason';
    _res := public.admin_update_shop(_id, 'suspended', NULL, NULL, _admin, 'ops@example.com', 'single', '  Owner asked to stop for a month  ');
    PERFORM pg_temp.check('reason: hold refused: ' || _res::text, _res ->> 'status' = 'suspended');
    SELECT count(*) INTO _n FROM public.admin_activity_logs l
     WHERE l.tenant_id = _id AND l.action = 'status_change'
       AND l.details = '{"status": "suspended", "previous_status": "active", "source": "single", "reason": "Owner asked to stop for a month"}'::jsonb;
    PERFORM pg_temp.check('reason: wanted one log row with the trimmed reason, got ' || _n, _n = 1);

    -- A reason too short is refused before any write.
    BEGIN
        PERFORM public.admin_update_shop(_id, 'active', NULL, NULL, _admin, 'ops@example.com', 'single', ' no ');
        _n := 1;
    EXCEPTION WHEN invalid_parameter_value THEN
        _n := 0;
    END;
    PERFORM pg_temp.check('reason: a 2-character reason did not raise', _n = 0);
    PERFORM pg_temp.check('reason: the refused change was written',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.status = 'suspended')
        AND (SELECT count(*) FROM public.admin_activity_logs l WHERE l.tenant_id = _id) = 1);

    -- A paying shop ---------------------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'paying';
    _res := public.admin_update_shop(_id, 'trial', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('trial over a paying shop was not refused: ' || _res::text, _res ->> 'error' = 'not_trialing');
    PERFORM pg_temp.check('trial over a paying shop: the shop changed',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.status = 'active'));
    _res := public.admin_update_shop(_id, 'limited', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('limited was not refused: ' || _res::text, _res ->> 'error' = 'use_pause');
    _res := public.admin_update_shop(_id, 'cancelled', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('cancel: ' || _res::text, _res ->> 'status' = 'cancelled');

    FOR _row IN
        SELECT s.name, w.want, public.admin_update_shop(s.id, 'active', NULL, NULL, _admin, 'ops@example.com') ->> 'status' AS got
        FROM (VALUES
            ('suspended, paying', 'active'),
            ('cancelled, paying', 'active'),
            ('no subscription',   'active')
        ) AS w(name, want)
        JOIN tt_shops s ON s.name = w.name
    LOOP
        PERFORM pg_temp.check(format('%s: came back %s, wanted %s', _row.name, _row.got, _row.want), _row.got = _row.want);
    END LOOP;

    -- No subscription: 'trial' is allowed, auto-renew has nothing to write to.
    SELECT id INTO _id FROM tt_shops WHERE name = 'no subscription';
    _res := public.admin_update_shop(_id, 'trial', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('no subscription: trial was refused: ' || _res::text, _res ->> 'status' = 'trial');
    _res := public.admin_update_shop(_id, NULL, NULL, false, _admin, 'ops@example.com');
    PERFORM pg_temp.check('no subscription: auto-renew was not refused: ' || _res::text, _res ->> 'error' = 'no_subscription');
    _res := public.admin_update_shop(_id, NULL, 'growth', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('no subscription: a paid plan was not refused: ' || _res::text,
        _res = '{"success": false, "error": "no_subscription"}'::jsonb);
    _res := public.admin_update_shop(_id, NULL, 'internal', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('no subscription: the house tier was not set on the shop: ' || _res::text,
        (_res ->> 'success')::boolean AND EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.plan = 'internal'));

    -- A paused shop ---------------------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'paused';
    PERFORM public.pause_tenant(_id, '{"reason": "late payments", "blocks": {"new_orders": true}}');
    FOR _row IN
        SELECT w.asked, public.admin_update_shop(_id, w.asked, NULL, NULL, _admin, 'ops@example.com') AS res
        FROM (VALUES ('active'::public.tenant_status), ('trial'), ('suspended'), ('cancelled')) AS w(asked)
    LOOP
        PERFORM pg_temp.check(format('paused: %s was not refused: %s', _row.asked, _row.res), _row.res ->> 'error' = 'paused');
    END LOOP;
    PERFORM pg_temp.check('paused: the pause lost its memory',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.status = 'limited' AND t.restrictions ->> 'status_before' = 'trial'));
    -- Its plan can still change.
    _res := public.admin_update_shop(_id, NULL, 'growth', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('paused: a plan change was refused: ' || _res::text, (_res ->> 'success')::boolean);
    PERFORM pg_temp.check('paused: lifting the pause does not give trial back',
        (SELECT l.status FROM public.lift_tenant_pause(_id) l) = 'trial');

    -- The demo store --------------------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'demo store';
    FOR _row IN
        SELECT w.asked, public.admin_update_shop(_id, w.asked, NULL, NULL, _admin, 'ops@example.com') AS res
        FROM (VALUES ('suspended'::public.tenant_status), ('cancelled'), ('trial'), ('limited')) AS w(asked)
    LOOP
        PERFORM pg_temp.check(format('demo store: %s was not refused: %s', _row.asked, _row.res), _row.res ->> 'error' = 'demo_store');
    END LOOP;
    PERFORM pg_temp.check('demo store: its status changed',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _id AND t.status = 'active'));
    _res := public.admin_update_shop(_id, NULL, 'internal', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('demo store: a plan change was refused: ' || _res::text, (_res ->> 'success')::boolean);

    -- Plan ------------------------------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'change waiting';
    _res := public.admin_update_shop(_id, NULL, 'growth', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('plan: ' || _res::text,
        (_res ->> 'success')::boolean AND _res ->> 'plan' = 'growth' AND _res ->> 'pending_plan' = 'professional'
        AND _res -> 'changed' = '["plan_change"]'::jsonb);
    PERFORM pg_temp.check('plan: the shop and its subscription are not both on growth',
        EXISTS (SELECT 1 FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id
                 WHERE t.id = _id AND t.plan = 'growth' AND s.plan = 'growth'));
    PERFORM pg_temp.check('plan: the change waiting for the renewal was touched',
        EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.tenant_id = _id AND s.pending_plan = 'professional'));
    SELECT count(*) INTO _n FROM public.admin_activity_logs l
     WHERE l.tenant_id = _id AND l.action = 'plan_change'
       AND l.details = '{"plan": "growth", "previous_plan": "starter", "previous_subscription_plan": "starter", "pending_plan": "professional", "source": "single"}'::jsonb;
    PERFORM pg_temp.check('plan: wanted one log row with the plan before and the waiting change, got ' || _n, _n = 1);
    _res := public.admin_update_shop(_id, NULL, 'growth', NULL, _admin, 'ops@example.com');
    SELECT count(*) INTO _n FROM public.admin_activity_logs l WHERE l.tenant_id = _id;
    PERFORM pg_temp.check('plan twice: a second log row was written', _n = 1 AND _res -> 'changed' = '[]'::jsonb);
    -- The plan record Plan Movements reads (20261117054950): one row, from the
    -- subscription's plan before, however often staff pressed.
    SELECT count(*) INTO _n FROM public.subscription_plan_changes c
     WHERE c.tenant_id = _id AND c.from_plan = 'starter' AND c.to_plan = 'growth';
    PERFORM pg_temp.check('plan: wanted one plan record row, got ' || _n,
        _n = 1 AND NOT EXISTS (SELECT 1 FROM public.subscription_plan_changes c WHERE c.tenant_id = _id AND c.to_plan <> 'growth'));

    -- The shop says growth, its subscription says starter: asked growth, both growth.
    SELECT id INTO _id FROM tt_shops WHERE name = 'shop and subscription differ';
    _res := public.admin_update_shop(_id, NULL, 'growth', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('plan, differ: the subscription was not brought to the shop''s plan',
        EXISTS (SELECT 1 FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id
                 WHERE t.id = _id AND t.plan = 'growth' AND s.plan = 'growth'));

    -- THE MONEY CASE: a paid plan on a subscription renewal never bills.
    FOR _row IN
        SELECT s.id, s.name, s.plan, s.sub_plan,
               public.admin_update_shop(s.id, NULL, 'starter', NULL, _admin, 'ops@example.com') AS starter,
               public.admin_update_shop(s.id, NULL, 'growth', NULL, _admin, 'ops@example.com') AS growth
          FROM tt_shops s
         WHERE s.name IN ('house, renewal ended', 'renewal ended', 'never paid')
    LOOP
        PERFORM pg_temp.check(format('%s: growth was not refused: %s', _row.name, _row.growth),
            _row.growth = '{"success": false, "error": "subscription_ended"}'::jsonb);
        -- The plan it already has is not a change, so it is not refused.
        PERFORM pg_temp.check(format('%s: starter answered %s', _row.name, _row.starter),
            CASE WHEN _row.plan = 'starter'
                 THEN (_row.starter ->> 'success')::boolean AND _row.starter -> 'changed' = '[]'::jsonb
                 ELSE _row.starter ->> 'error' = 'subscription_ended' END);
        PERFORM pg_temp.check(format('%s: a refusal changed the plan', _row.name),
            EXISTS (SELECT 1 FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id
                     WHERE t.id = _row.id AND t.plan = _row.plan AND s.plan = _row.sub_plan));
        PERFORM pg_temp.check(format('%s: a refusal was logged', _row.name),
            NOT EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.tenant_id = _row.id));
    END LOOP;
    -- The house tier is never billed: it can be set on a shop whose renewal ended.
    SELECT id INTO _id FROM tt_shops WHERE name = 'renewal ended';
    _res := public.admin_update_shop(_id, NULL, 'internal', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('renewal ended: the house tier was refused: ' || _res::text,
        (_res ->> 'success')::boolean AND _res -> 'changed' = '["plan_change"]'::jsonb);
    -- Behind on payment: the next top-up pays at the new plan.
    SELECT id INTO _id FROM tt_shops WHERE name = 'behind';
    _res := public.admin_update_shop(_id, NULL, 'growth', NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('behind: a plan change was refused: ' || _res::text,
        (_res ->> 'success')::boolean AND EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.tenant_id = _id AND s.plan = 'growth'));

    -- Plan and auto-renew together are written to the shop's one row.
    SELECT id INTO _id FROM tt_shops WHERE name = 'paying';
    -- Nobody who may change plans: refused, nothing written.
    SELECT count(*) INTO _n FROM public.admin_activity_logs l WHERE l.tenant_id = _id;
    PERFORM set_config('tt.paying_before', (
        SELECT jsonb_build_object('logs', _n, 'status', t.status, 'plan', t.plan, 'sub_plan', s.plan, 'auto_renew', s.auto_renew)::text
          FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id WHERE t.id = _id), true);
    FOR _row IN SELECT * FROM (VALUES
        ('no staff id', NULL::uuid),
        ('nobody on the staff', gen_random_uuid()),
        ('support staff', 'aaaaaaaa-2222-4222-8333-444444444444'::uuid),
        ('a super admin who left', 'aaaaaaaa-3333-4222-8333-444444444444'::uuid)) AS x(name, id)
    LOOP
        BEGIN
            PERFORM public.admin_update_shop(_id, 'suspended', 'professional', false, _row.id, 'boss@example.com');
            _n := 1;
        EXCEPTION WHEN insufficient_privilege THEN
            _n := CASE WHEN SQLERRM = 'not an active staff member allowed to do this' THEN 0 ELSE 2 END;
        END;
        PERFORM pg_temp.check('actor: ' || _row.name || ' was not refused (' || _n || ')', _n = 0);
    END LOOP;
    PERFORM pg_temp.check('actor: a refused call changed the shop or wrote a log row',
        (SELECT jsonb_build_object('logs', (SELECT count(*) FROM public.admin_activity_logs l WHERE l.tenant_id = _id),
                                   'status', t.status, 'plan', t.plan, 'sub_plan', s.plan, 'auto_renew', s.auto_renew)::text
           FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id WHERE t.id = _id)
        = current_setting('tt.paying_before'));
    _res := public.admin_update_shop(_id, NULL, 'professional', false, _admin, 'ops@example.com');
    PERFORM pg_temp.check('plan and auto-renew: ' || _res::text,
        _res -> 'changed' = '["plan_change", "auto_renew_toggle"]'::jsonb AND (_res ->> 'auto_renew')::boolean IS FALSE);
    PERFORM pg_temp.check('plan and auto-renew: the row was not written',
        (SELECT count(*) FROM public.subscriptions s WHERE s.tenant_id = _id) = 1
        AND (SELECT count(*) FROM public.subscriptions s WHERE s.tenant_id = _id AND s.plan = 'professional' AND NOT s.auto_renew) = 1);
    SELECT count(*) INTO _n FROM public.admin_activity_logs l
     WHERE l.tenant_id = _id AND l.action IN ('plan_change', 'auto_renew_toggle')
       AND l.admin_user_id = _admin AND l.actor_email = 'boss@example.com' AND l.admin_label IS NULL;
    PERFORM pg_temp.check('plan and auto-renew: wanted two rows with the actor, got ' || _n, _n = 2);
    _res := public.admin_update_shop(_id, NULL, NULL, false, _admin, 'ops@example.com');
    PERFORM pg_temp.check('auto-renew twice: ' || _res::text, _res -> 'changed' = '[]'::jsonb);

    -- All or nothing ----------------------------------------------------------------
    SELECT id INTO _id FROM tt_shops WHERE name = 'both asked';
    _res := public.admin_update_shop(_id, 'active', 'growth', false, _admin, 'ops@example.com');
    PERFORM pg_temp.check('all or nothing: was not refused: ' || _res::text, _res ->> 'error' = 'still_trial');
    PERFORM pg_temp.check('all or nothing: the plan or auto-renew was written',
        EXISTS (SELECT 1 FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id
                 WHERE t.id = _id AND t.status = 'trial' AND t.plan = 'starter' AND s.plan = 'starter' AND s.auto_renew));
    SELECT count(*) INTO _n FROM public.admin_activity_logs l WHERE l.tenant_id = _id;
    PERFORM pg_temp.check('all or nothing: a log row was written', _n = 0);
    -- All three, allowed: three rows.
    _res := public.admin_update_shop(_id, 'suspended', 'growth', false, _admin, 'ops@example.com');
    SELECT count(*) INTO _n FROM public.admin_activity_logs l WHERE l.tenant_id = _id;
    PERFORM pg_temp.check('all three: ' || _res::text || ', log rows ' || _n,
        _res -> 'changed' = '["status_change", "plan_change", "auto_renew_toggle"]'::jsonb AND _n = 3);

    -- An unknown shop, and a call that asks for nothing.
    _res := public.admin_update_shop(gen_random_uuid(), 'suspended', NULL, NULL, _admin, 'ops@example.com');
    PERFORM pg_temp.check('unknown shop: ' || _res::text, _res = '{"success": false, "error": "not_found"}'::jsonb);
    BEGIN
        PERFORM public.admin_update_shop(_id, NULL, NULL, NULL, _admin, 'ops@example.com');
        _n := 1;
    EXCEPTION WHEN invalid_parameter_value THEN
        _n := 0;
    END;
    PERFORM pg_temp.check('nothing asked: did not raise', _n = 0);

    RESET ROLE;

    SET LOCAL ROLE authenticated;
    BEGIN
        PERFORM public.admin_update_shop(gen_random_uuid(), 'suspended');
        _n := 1;
    EXCEPTION WHEN insufficient_privilege THEN
        _n := 0;
    END;
    RESET ROLE;
    PERFORM pg_temp.check('authenticated: ran admin_update_shop', _n = 0);
END $$;

-- Extend a paid subscription (admin_extend_subscription) -----------------------
-- Only an active shop gets paid days; its status is kept; anything else is
-- refused and changes nothing.
INSERT INTO tt_shops (name, status, sub) VALUES
    ('extend: paying',      'active',    'active'),
    ('extend: behind',      'active',    'past_due'),
    ('extend: renewal off', 'active',    'cancelled'),
    ('extend: paused',      'limited',   'active'),
    ('extend: suspended',   'suspended', 'active'),
    ('extend: cancelled',   'cancelled', 'cancelled'),
    ('extend: trial',       'trial',     'trialing');
INSERT INTO public.tenants (id, business_name, slug, plan, status, trial_ends_at, is_demo)
SELECT s.id, 'tt ' || s.name, 'tt-' || s.id, s.plan, s.status, s.trial_ends_at, s.is_demo FROM tt_shops s WHERE s.name LIKE 'extend:%';
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
SELECT s.id, s.sub_plan, s.sub, now() - interval '5 days', now() + interval '25 days' FROM tt_shops s WHERE s.name LIKE 'extend:%';

DO $$
DECLARE
    _admin constant uuid := 'aaaaaaaa-1111-4222-8333-444444444444';
    _id uuid;
    _res jsonb;
    _end timestamptz;
    _n integer;
    _shop record;
BEGIN
    SET LOCAL ROLE service_role;

    SELECT id INTO _id FROM tt_shops WHERE name = 'extend: paying';
    SELECT current_period_end INTO _end FROM public.subscriptions WHERE tenant_id = _id;
    _res := public.admin_extend_subscription(_id, 30, 'Slow first month', _admin, 'boss@example.com');
    PERFORM pg_temp.check('extend: an active shop was refused: ' || _res::text, (_res ->> 'success')::boolean);
    PERFORM pg_temp.check('extend: the period end did not move 30 days',
        (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = _id) = _end + interval '30 days');
    PERFORM pg_temp.check('extend: the shop or its subscription changed status',
        (SELECT t.status = 'active' AND s.status = 'active' FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id WHERE t.id = _id));
    SELECT count(*) INTO _n FROM public.admin_activity_logs l
     WHERE l.tenant_id = _id AND l.action = 'extend_subscription' AND l.admin_user_id = _admin AND l.actor_email = 'boss@example.com'
       AND (l.details ->> 'days')::int = 30 AND (l.details ->> 'previous_period_end')::timestamptz = _end
       AND l.details ->> 'reason' = 'Slow first month';
    PERFORM pg_temp.check('extend: wanted one log row with the days, the old end and the reason, got ' || _n, _n = 1);

    -- Free days ask why, as every other free-time step does (round 20): a
    -- reason under 3 letters is refused before any write.
    SELECT current_period_end INTO _end FROM public.subscriptions WHERE tenant_id = _id;
    BEGIN
        PERFORM public.admin_extend_subscription(_id, 30, 'ok', _admin, 'boss@example.com');
        _n := 1;
    EXCEPTION WHEN invalid_parameter_value THEN
        _n := 0;
    END;
    PERFORM pg_temp.check('extend: a 2-letter reason did not raise', _n = 0);
    PERFORM pg_temp.check('extend: a refused reason moved the period end',
        (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = _id) = _end);

    SELECT id INTO _id FROM tt_shops WHERE name = 'extend: behind';
    _res := public.admin_extend_subscription(_id, 7, 'Slow first month', _admin, 'boss@example.com');
    PERFORM pg_temp.check('extend: a shop behind on payment is not paid through the new end',
        (_res ->> 'success')::boolean AND (SELECT status FROM public.subscriptions WHERE tenant_id = _id) = 'active');

    SELECT id INTO _id FROM tt_shops WHERE name = 'extend: renewal off';
    _res := public.admin_extend_subscription(_id, 7, 'Slow first month', _admin, 'boss@example.com');
    PERFORM pg_temp.check('extend: a cancelled renewal was switched back on',
        (_res ->> 'success')::boolean AND (SELECT status FROM public.subscriptions WHERE tenant_id = _id) = 'cancelled');

    FOR _shop IN
        SELECT s.id, s.name, x.error
          FROM tt_shops s
          JOIN (VALUES ('extend: paused', 'paused'), ('extend: suspended', 'not_active'),
                       ('extend: cancelled', 'not_active'), ('extend: trial', 'still_trial'),
                       ('demo store', 'demo_store')) AS x(name, error) ON x.name = s.name
    LOOP
        SELECT current_period_end INTO _end FROM public.subscriptions WHERE tenant_id = _shop.id ORDER BY created_at DESC LIMIT 1;
        _res := public.admin_extend_subscription(_shop.id, 30, 'Slow first month', _admin, 'boss@example.com');
        PERFORM pg_temp.check(_shop.name || ': wanted ' || _shop.error || ', got ' || _res::text,
            NOT (_res ->> 'success')::boolean AND _res ->> 'error' = _shop.error);
        PERFORM pg_temp.check(_shop.name || ': a refusal moved the period end',
            (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = _shop.id ORDER BY created_at DESC LIMIT 1) = _end);
        PERFORM pg_temp.check(_shop.name || ': a refusal was logged',
            NOT EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.tenant_id = _shop.id AND l.action = 'extend_subscription'));
    END LOOP;

    _res := public.admin_extend_subscription(gen_random_uuid(), 30, 'Slow first month', _admin, 'boss@example.com');
    PERFORM pg_temp.check('extend: an unknown shop was not refused as not found: ' || _res::text, _res ->> 'error' = 'not_found');

    BEGIN
        PERFORM public.admin_extend_subscription(_id, 366, 'Slow first month', _admin, 'boss@example.com');
        _n := 1;
    EXCEPTION WHEN invalid_parameter_value THEN
        _n := 0;
    END;
    PERFORM pg_temp.check('extend: 366 days did not raise', _n = 0);
    RESET ROLE;

    PERFORM set_config('test.role', 'authenticated', true);
    BEGIN
        PERFORM public.admin_extend_subscription(_id, 30, 'Slow first month', _admin, 'boss@example.com');
        _n := 1;
    EXCEPTION WHEN insufficient_privilege THEN
        _n := 0;
    END;
    PERFORM set_config('test.role', '', true);
    PERFORM pg_temp.check('extend: a merchant ran it', _n = 0);
END $$;

-- Who did it (B-02, 20261129213657): only an active super admin may give free
-- days, and the staff log takes the email from admin_users, never the caller.
DO $$
DECLARE
    _id uuid;
    _end timestamptz;
    _who record;
    _n integer;
BEGIN
    SET LOCAL ROLE service_role;
    SELECT id INTO _id FROM tt_shops WHERE name = 'extend: paying';
    SELECT current_period_end INTO _end FROM public.subscriptions WHERE tenant_id = _id;

    PERFORM public.admin_extend_subscription(_id, 7, 'Slow first month', 'aaaaaaaa-1111-4222-8333-444444444444', 'someone@else.example');
    PERFORM pg_temp.check('extend: the log took the caller''s email, not admin_users''',
        EXISTS (SELECT 1 FROM public.admin_activity_logs l
                 WHERE l.tenant_id = _id AND l.action = 'extend_subscription'
                   AND (l.details ->> 'days')::int = 7 AND l.actor_email = 'boss@example.com'));
    SELECT current_period_end INTO _end FROM public.subscriptions WHERE tenant_id = _id;

    FOR _who IN SELECT * FROM (VALUES
        ('support staff', 'aaaaaaaa-2222-4222-8333-444444444444'::uuid),
        ('a super admin who left', 'aaaaaaaa-3333-4222-8333-444444444444'::uuid),
        ('nobody on the staff', gen_random_uuid()),
        ('no staff id', NULL::uuid)) AS x(name, id)
    LOOP
        BEGIN
            PERFORM public.admin_extend_subscription(_id, 30, 'Slow first month', _who.id, 'boss@example.com');
            _n := 1;
        EXCEPTION WHEN insufficient_privilege THEN
            _n := 0;
        END;
        PERFORM pg_temp.check('extend: ' || _who.name || ' was not refused', _n = 0);
    END LOOP;
    PERFORM pg_temp.check('extend: a refused staff member moved the period end',
        (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = _id) = _end);
    RESET ROLE;
END $$;

-- A locked trial (20261117102504). Its trial ended unpaid, so the billing
-- lock made its subscription 'past_due', and the shop is still 'trial'.
-- 'active' is refused: it would count a shop that never paid as Active and
-- paying, and turn its lock to 'unpaid' so its lock orders were charged. Put
-- on hold and brought back, it is a trial again (its period still ends at its
-- trial end); a paying shop behind on its month comes back active.
DO $$
DECLARE
    _admin constant uuid := 'aaaaaaaa-1111-4222-8333-444444444444';
    _ended constant timestamptz := now() - interval '1 day';
    _locked constant uuid := gen_random_uuid();
    _held constant uuid := gen_random_uuid();
    _held_paying constant uuid := gen_random_uuid();
    _held_trial constant uuid := gen_random_uuid();
    _res jsonb;
BEGIN
    INSERT INTO public.tenants (id, business_name, slug, plan, status, trial_ends_at, is_demo) VALUES
        (_locked, 'tt locked trial', 'tt-' || _locked, 'starter', 'trial', _ended, false),
        (_held, 'tt locked trial on hold', 'tt-' || _held, 'starter', 'suspended', _ended, false),
        (_held_paying, 'tt paying, behind, on hold', 'tt-' || _held_paying, 'starter', 'suspended', now() - interval '70 days', false),
        (_held_trial, 'tt locked trial on hold, Trial asked', 'tt-' || _held_trial, 'starter', 'suspended', _ended, false);
    INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end) VALUES
        (_locked, 'starter', 'past_due', _ended - interval '7 days', _ended),
        (_held, 'starter', 'past_due', _ended - interval '7 days', _ended),
        (_held_paying, 'starter', 'past_due', now() - interval '31 days', now() - interval '1 day'),
        (_held_trial, 'starter', 'past_due', _ended - interval '7 days', _ended);

    SET LOCAL ROLE service_role;
    _res := public.admin_update_shop(_locked, 'active', NULL, NULL, _admin, 'ops@example.com', 'single');
    PERFORM pg_temp.check('locked trial: active was not refused: ' || _res::text, _res ->> 'error' = 'still_trial');
    _res := public.admin_update_shop(_locked, 'active', NULL, NULL, _admin, 'ops@example.com', 'bulk');
    PERFORM pg_temp.check('locked trial: bulk active was not refused: ' || _res::text, _res ->> 'error' = 'still_trial');
    _res := public.admin_update_shop(_held, 'active', NULL, NULL, _admin, 'ops@example.com', 'single');
    PERFORM pg_temp.check('locked trial on hold: did not come back on trial: ' || _res::text,
        (_res ->> 'success')::boolean AND _res ->> 'status' = 'trial');
    -- Trial is the move it gets either way, so Trial is not refused (round 13).
    _res := public.admin_update_shop(_held_trial, 'trial', NULL, NULL, _admin, 'ops@example.com', 'single');
    PERFORM pg_temp.check('locked trial on hold: Trial was refused: ' || _res::text,
        (_res ->> 'success')::boolean AND _res ->> 'status' = 'trial');
    -- A shop that paid for a month cannot go back to Trial, behind or not.
    _res := public.admin_update_shop(_held_paying, 'trial', NULL, NULL, _admin, 'ops@example.com', 'single');
    PERFORM pg_temp.check('paying shop on hold: Trial was not refused: ' || _res::text, _res ->> 'error' = 'not_trialing');
    _res := public.admin_update_shop(_held_paying, 'active', NULL, NULL, _admin, 'ops@example.com', 'single');
    PERFORM pg_temp.check('paying shop on hold: did not come back active: ' || _res::text,
        (_res ->> 'success')::boolean AND _res ->> 'status' = 'active');
    RESET ROLE;

    PERFORM pg_temp.check('locked trial: its status changed',
        (SELECT status = 'trial' FROM public.tenants WHERE id = _locked));
    PERFORM pg_temp.check('locked trial: a refusal wrote a log row',
        NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE tenant_id = _locked));
    PERFORM pg_temp.check('locked trial: the lock no longer says trial_ended',
        (SELECT reason = 'trial_ended' FROM public.tenant_billing_lock(_locked)));
    PERFORM pg_temp.check('locked trial back from hold: the lock does not hold it as an ended trial',
        (SELECT reason = 'trial_ended' FROM public.tenant_billing_lock(_held)));
    PERFORM pg_temp.check('locked trial back as Trial: the lock does not hold it as an ended trial',
        (SELECT reason = 'trial_ended' FROM public.tenant_billing_lock(_held_trial)));
    PERFORM pg_temp.check('locked trial back as Trial: its log row does not say trial',
        EXISTS (SELECT 1 FROM public.admin_activity_logs
                 WHERE tenant_id = _held_trial AND details ->> 'status' = 'trial'));
END $$;

-- Every failed check is collected, then raised together, so psql -v ON_ERROR_STOP=1
-- (and with it run.sh) fails and names all of them at once.
DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS status;

ROLLBACK;
