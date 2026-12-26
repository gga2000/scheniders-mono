-- =============================================================================
-- Admin app package 2, "Win the trial": behaviour test
-- (20261216020000_admin_trial_tools.sql)
-- =============================================================================
--
-- WHAT THIS PROVES
--   admin_trial_tracks:
--     * only shops on trial now (a paused trial too), never an active shop,
--       the demo store, a prospect store or the house (internal) plan;
--     * first product ignores supplies; store look is done by a saved design
--       (store_config_rev > 0) or a logo; delivery prices by a default fee
--       object or any rate; first order counts real orders only; the courier
--       link is an active Prime link only; first money is a positive top-up;
--     * the store check: live products, products without a photo (archived
--       ones ignored), distinct page-view visitors; the exit reason shows.
--     * products, logo, prices, store order and store link follow the set-up
--       desk's rules (admin_setup_facts): a typed order, a cart left at the
--       checkout and a practice order are no store order.
--   admin_trial_numbers:
--     * started / paid / lost / running / ending in 3 days for a month, with
--       paid by paid_plan_months and lost by an ended trial, an exit reason or
--       a cancelled shop; demo, prospect and internal shops never count;
--     * 8 Saturday weeks; reasons written in the month; needs_reason lists a
--       trial that ended unpaid 7 to 60 days ago with no reason.
--   admin_set_exit_reason: support staff and super admin may, an inactive
--     admin may not; "other" needs a note; one row per shop; every change
--     logged with the reason it replaced.
--   admin_staff_texts / admin_save_staff_text: super admin only; an empty
--     text puts the built-in wording back; every change logged old and new.
--   admin_set_trial_reminder: super admin only, logged, unknown key refused.
--   trial_reminders_send: nothing while every switch is off or in quiet
--     hours (before 10:00, from 21:00 Baghdad); day 1 welcome on days 1-2;
--     day 3 names the first missing step and is skipped when both are done;
--     day 6 when the trial ends tomorrow (Baghdad); day 8 when locked by the
--     trial's end in the last 3 days; never the same reminder twice; never two
--     on one Baghdad day; the active owner only; no owner, no reminder; the
--     bell row is billing.trial_reminder and the log points at it.
--   admin_trial_reminders: sent and opened (read in the bell) in 30 days.
--   push_rings: the trial reminder rings; older rules unchanged.
--   Access: every function runs for the service role, and refuses anon and
--   authenticated (no EXECUTE), and a service connection whose JWT role is
--   not service_role (the function's own check) where it has one.
--
-- Runs in CI through run.sh: admin-trial-tools.fixture.sql, the whole
-- migration (admin-trial-tools.migrations), then the newest definition of
-- each function in admin-trial-tools.functions.
-- NEVER RUN AGAINST SUPABASE.
-- =============================================================================

CREATE TEMP TABLE tt_fail (name text);
GRANT ALL ON tt_fail TO PUBLIC;

CREATE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        INSERT INTO tt_fail VALUES (_name);
    END IF;
END $$;

-- Runs _sql as the admin app's server does: database role service_role, JWT
-- role service_role. Errors propagate.
CREATE FUNCTION pg_temp.svc(_sql text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    _r jsonb;
BEGIN
    PERFORM set_config('test.role', 'service_role', true);
    SET LOCAL ROLE service_role;
    IF current_user <> 'service_role' THEN
        RAISE EXCEPTION 'not running as service_role';
    END IF;
    EXECUTE _sql INTO _r;
    RESET ROLE;
    RETURN _r;
END $$;

-- Runs _sql as database role _role with JWT role _jwt; answers 'ok' or the
-- error's SQLSTATE and message.
CREATE FUNCTION pg_temp.try_as(_role text, _jwt text, _sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('test.role', _jwt, true);
    EXECUTE format('SET LOCAL ROLE %I', _role);
    EXECUTE _sql;
    RESET ROLE;
    PERFORM set_config('test.role', '', true);
    RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
    RETURN SQLSTATE || ' ' || SQLERRM;
END $$;

CREATE FUNCTION pg_temp.id(_name text) RETURNS uuid LANGUAGE sql AS $$
    SELECT id FROM public.tenants WHERE business_name = _name
$$;
CREATE FUNCTION pg_temp.u(_email text) RETURNS uuid LANGUAGE sql AS $$
    SELECT id FROM auth.users WHERE email = _email
$$;
-- Noon today in Baghdad: the reminder runs' clock (outside quiet hours).
CREATE FUNCTION pg_temp.noon() RETURNS timestamptz LANGUAGE sql AS $$
    SELECT ((now() AT TIME ZONE 'Asia/Baghdad')::date + time '12:00') AT TIME ZONE 'Asia/Baghdad'
$$;
CREATE FUNCTION pg_temp.track(_tracks jsonb, _name text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT e FROM jsonb_array_elements(_tracks) e WHERE (e ->> 'tenant_id')::uuid = pg_temp.id(_name)
$$;
CREATE FUNCTION pg_temp.step(_track jsonb, _key text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT s FROM jsonb_array_elements(_track -> 'steps') s WHERE s ->> 'key' = _key
$$;

-- Staff -----------------------------------------------------------------------
INSERT INTO auth.users (id, email) VALUES
    (gen_random_uuid(), 'boss@fermi.test'),
    (gen_random_uuid(), 'help@fermi.test'),
    (gen_random_uuid(), 'gone@fermi.test'),
    (gen_random_uuid(), 'money@fermi.test');
INSERT INTO public.admin_users (user_id, admin_role, is_active, email) VALUES
    (pg_temp.u('boss@fermi.test'),  'super_admin',   true,  'boss@fermi.test'),
    (pg_temp.u('help@fermi.test'),  'support_staff', true,  'help@fermi.test'),
    (pg_temp.u('gone@fermi.test'),  'super_admin',   false, 'gone@fermi.test'),
    (pg_temp.u('money@fermi.test'), 'finance',       true,  'money@fermi.test');

-- =============================================================================
-- 1. admin_trial_tracks
-- =============================================================================
INSERT INTO public.tenants (business_name, plan, status, restrictions, is_demo, is_prospect, contact_phone,
                            trial_ends_at, branding, store_config_v2, store_config_rev, created_at) VALUES
    ('busy trial', 'starter', 'trial', '{}', false, false, ' 07701234567 ', now() + interval '3 days',
     '{}', '{"commerce": {"shipping": {"rates": {"bgd": 5000}}}}', 2, now() - interval '200 days'),
    ('quiet trial', 'starter', 'trial', '{}', false, false, '  ', now() + interval '20 days',
     '{"logo_url": "https://cdn.test/logo.png"}', '{"commerce": {"shipping": {"default_rate": {"fee": 3000}}}}', 0,
     now() - interval '199 days'),
    ('paused trial', 'growth', 'limited', '{"status_before": "trial"}', false, false, NULL, now() - interval '100 days',
     '{"logo_url": "  "}', '{"commerce": {"shipping": {"default_rate": 5000, "rates": {}}}}', 0,
     now() - interval '198 days'),
    ('paying shop', 'starter', 'active', '{}', false, false, NULL, NULL, '{}', NULL, 0, now() - interval '197 days'),
    ('demo trial', 'starter', 'trial', '{}', true, false, NULL, now() + interval '5 days', '{}', NULL, 0, now() - interval '197 days'),
    ('prospect trial', 'starter', 'trial', '{}', false, true, NULL, now() + interval '5 days', '{}', NULL, 0, now() - interval '197 days'),
    ('house trial', 'internal', 'trial', '{}', false, false, NULL, now() + interval '5 days', '{}', NULL, 0, now() - interval '197 days');

INSERT INTO public.products (tenant_id, image_url, gallery_urls, is_archived, is_supply, created_at) VALUES
    (pg_temp.id('busy trial'), NULL, '[]', false, true, now() - interval '20 days'),                         -- a supply: never a product
    (pg_temp.id('busy trial'), NULL, '[]', true, false, now() - interval '16 days'),                         -- archived, no photo
    (pg_temp.id('busy trial'), 'https://cdn.test/1.jpg', '[]', false, false, now() - interval '15 days'),
    (pg_temp.id('busy trial'), '  ', '[]', false, false, now() - interval '14 days'),                        -- no photo
    (pg_temp.id('busy trial'), NULL, '["https://cdn.test/2.jpg"]', false, false, now() - interval '13 days'),
    (pg_temp.id('busy trial'), NULL, '{"a": 1}', false, false, now() - interval '12 days'),                  -- no photo
    (pg_temp.id('demo trial'), 'https://cdn.test/3.jpg', '[]', false, false, now() - interval '12 days');

INSERT INTO public.store_config_versions (tenant_id, config, created_at) VALUES
    (pg_temp.id('busy trial'), '{"commerce": {"shipping": null}}', now() - interval '10 days'),
    (pg_temp.id('busy trial'), '{"commerce": {}}', now() - interval '9 days'),
    (pg_temp.id('busy trial'), '{"commerce": {"shipping": {"rates": {}}}}', now() - interval '8 days'),
    (pg_temp.id('paused trial'), '{"commerce": {"shipping": {"rates": {}}}}', now() - interval '8 days');

INSERT INTO public.orders (tenant_id, status, is_test, created_at) VALUES
    (pg_temp.id('busy trial'), 'delivered', true,  now() - interval '13 days'),  -- a test order
    (pg_temp.id('busy trial'), 'new',       false, now() - interval '12 days'),
    (pg_temp.id('busy trial'), 'delivered', false, now() - interval '11 days');

INSERT INTO public.prime_connections (tenant_id, is_active, created_at) VALUES
    (pg_temp.id('busy trial'), true, now() - interval '7 days'),
    (pg_temp.id('quiet trial'), false, now() - interval '7 days');

INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, created_at) VALUES
    (pg_temp.id('busy trial'), 'topup', -100, now() - interval '8 days'),
    (pg_temp.id('busy trial'), 'topup', 0, now() - interval '7 days'),
    (pg_temp.id('busy trial'), 'refund', 9000, now() - interval '6 days'),
    (pg_temp.id('busy trial'), 'topup', 25000, now() - interval '5 days'),
    (pg_temp.id('busy trial'), 'topup', 10000, now() - interval '4 days');

INSERT INTO public.storefront_events (tenant_id, visitor_key, event_type) VALUES
    (pg_temp.id('busy trial'), 'v1', 'page_view'),
    (pg_temp.id('busy trial'), 'v1', 'page_view'),
    (pg_temp.id('busy trial'), 'v2', 'page_view'),
    (pg_temp.id('busy trial'), 'v3', 'view_product');

DO $$
DECLARE
    _set jsonb;
    _all jsonb;
    _busy jsonb;
    _quiet jsonb;
    _paused jsonb;
    _ids uuid[];
BEGIN
    _set := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'too_hard', NULL, %L)$q$,
                               pg_temp.id('busy trial'), pg_temp.u('help@fermi.test')));
    PERFORM pg_temp.check('tracks: exit reason saved', _set ->> 'success' = 'true');

    _all := pg_temp.svc('SELECT public.admin_trial_tracks()');
    SELECT array_agg((e ->> 'tenant_id')::uuid ORDER BY o) INTO _ids FROM jsonb_array_elements(_all) WITH ORDINALITY x(e, o);
    PERFORM pg_temp.check('tracks: the three trials (a paused one too), oldest first; no active, demo, prospect or internal shop',
        _ids = ARRAY[pg_temp.id('busy trial'), pg_temp.id('quiet trial'), pg_temp.id('paused trial')]);

    _busy := pg_temp.track(_all, 'busy trial');
    _quiet := pg_temp.track(_all, 'quiet trial');
    _paused := pg_temp.track(_all, 'paused trial');

    PERFORM pg_temp.check('tracks: identity and trimmed owner phone',
        _busy ->> 'name' = 'busy trial' AND _busy ->> 'owner_phone' = '07701234567'
        AND (_busy ->> 'display_id')::bigint > 100000 AND _busy ->> 'slug' IS NOT NULL
        AND _quiet -> 'owner_phone' = 'null'::jsonb);
    PERFORM pg_temp.check('tracks: the plan price of the shop''s plan',
        (_busy ->> 'plan_price_iqd')::int = 9000 AND (_paused ->> 'plan_price_iqd')::int = 25000);
    PERFORM pg_temp.check('tracks: six steps in order',
        (SELECT array_agg(s ->> 'key' ORDER BY o) FROM jsonb_array_elements(_busy -> 'steps') WITH ORDINALITY x(s, o))
        = ARRAY['first_product', 'store_look', 'delivery_prices', 'first_order', 'courier_link', 'first_money']);

    -- busy trial: every step done, each on its day.
    PERFORM pg_temp.check('tracks: first product ignores the supply (archived counts as made)',
        (pg_temp.step(_busy, 'first_product') ->> 'done')::boolean
        AND (pg_temp.step(_busy, 'first_product') ->> 'at')::timestamptz
            = (SELECT created_at FROM public.products WHERE tenant_id = pg_temp.id('busy trial') AND is_archived));
    PERFORM pg_temp.check('tracks: store look done by a saved design, on the first version',
        (pg_temp.step(_busy, 'store_look') ->> 'done')::boolean
        AND (pg_temp.step(_busy, 'store_look') ->> 'at')::timestamptz
            = (SELECT min(created_at) FROM public.store_config_versions WHERE tenant_id = pg_temp.id('busy trial')));
    PERFORM pg_temp.check('tracks: delivery prices done by a rate, on the first version with shipping (not null)',
        (pg_temp.step(_busy, 'delivery_prices') ->> 'done')::boolean
        AND (pg_temp.step(_busy, 'delivery_prices') ->> 'at')::timestamptz
            = (SELECT max(created_at) FROM public.store_config_versions WHERE tenant_id = pg_temp.id('busy trial')));
    PERFORM pg_temp.check('tracks: first order is the first real order (not the test one)',
        (pg_temp.step(_busy, 'first_order') ->> 'done')::boolean
        AND (pg_temp.step(_busy, 'first_order') ->> 'at')::timestamptz
            = (SELECT created_at FROM public.orders WHERE tenant_id = pg_temp.id('busy trial') AND status = 'new'));
    PERFORM pg_temp.check('tracks: courier link is the active Prime link',
        (pg_temp.step(_busy, 'courier_link') ->> 'done')::boolean
        AND (pg_temp.step(_busy, 'courier_link') ->> 'at')::timestamptz
            = (SELECT created_at FROM public.prime_connections WHERE tenant_id = pg_temp.id('busy trial')));
    PERFORM pg_temp.check('tracks: first money is the first positive top-up',
        (pg_temp.step(_busy, 'first_money') ->> 'done')::boolean
        AND (pg_temp.step(_busy, 'first_money') ->> 'at')::timestamptz
            = (SELECT min(created_at) FROM public.wallet_transactions
                WHERE tenant_id = pg_temp.id('busy trial') AND type = 'topup' AND amount_iqd > 0));
    PERFORM pg_temp.check('tracks: store check (4 live, 2 without photo, 2 visitors, no logo, prices)',
        _busy -> 'check' = '{"logo": false, "products": 4, "products_without_photo": 2,
                             "delivery_prices": true, "store_visitors": 2,
                             "store_order": false, "link_sent": false}'::jsonb);
    PERFORM pg_temp.check('tracks: orders 2, delivered 1, no lock',
        (_busy ->> 'orders')::int = 2 AND (_busy ->> 'delivered')::int = 1 AND _busy -> 'lock_reason' = 'null'::jsonb);
    PERFORM pg_temp.check('tracks: the exit reason shows',
        _busy -> 'exit_reason' ->> 'reason' = 'too_hard' AND _busy -> 'exit_reason' -> 'note' = 'null'::jsonb
        AND _busy -> 'exit_reason' ->> 'at' IS NOT NULL);

    -- quiet trial: a logo and a default fee, never dated; nothing else.
    PERFORM pg_temp.check('tracks: a logo is a store look, with no day',
        (pg_temp.step(_quiet, 'store_look') ->> 'done')::boolean AND pg_temp.step(_quiet, 'store_look') -> 'at' = 'null'::jsonb);
    PERFORM pg_temp.check('tracks: a default fee object is delivery prices, with no day',
        (pg_temp.step(_quiet, 'delivery_prices') ->> 'done')::boolean
        AND pg_temp.step(_quiet, 'delivery_prices') -> 'at' = 'null'::jsonb);
    PERFORM pg_temp.check('tracks: an inactive Prime link is no courier link',
        pg_temp.step(_quiet, 'courier_link') = '{"key": "courier_link", "done": false, "at": null}'::jsonb);
    PERFORM pg_temp.check('tracks: nothing done is false with no day',
        pg_temp.step(_quiet, 'first_product') = '{"key": "first_product", "done": false, "at": null}'::jsonb
        AND pg_temp.step(_quiet, 'first_order') = '{"key": "first_order", "done": false, "at": null}'::jsonb
        AND pg_temp.step(_quiet, 'first_money') = '{"key": "first_money", "done": false, "at": null}'::jsonb);
    PERFORM pg_temp.check('tracks: empty shop has zeros and no exit reason',
        _quiet -> 'check' = '{"logo": true, "products": 0, "products_without_photo": 0,
                              "delivery_prices": true, "store_visitors": 0,
                              "store_order": false, "link_sent": false}'::jsonb
        AND (_quiet ->> 'orders')::int = 0 AND _quiet -> 'exit_reason' = 'null'::jsonb);

    -- paused trial: a blank logo, a bare number fee and empty rates are not done.
    PERFORM pg_temp.check('tracks: blank logo and no saved design is no store look (even with a version)',
        pg_temp.step(_paused, 'store_look') = '{"key": "store_look", "done": false, "at": null}'::jsonb);
    PERFORM pg_temp.check('tracks: a non-object default fee and empty rates are no delivery prices',
        pg_temp.step(_paused, 'delivery_prices') = '{"key": "delivery_prices", "done": false, "at": null}'::jsonb);
    PERFORM pg_temp.check('tracks: the ended trial shows its lock', _paused ->> 'lock_reason' = 'trial_ended');
END $$;

-- =============================================================================
-- 1b. A shop that never touched delivery prices still gets yes-or-no steps:
-- one null here made the whole Trials page fail to load (24 Dec 2026).
-- =============================================================================
DO $$
DECLARE
    _config jsonb;
    _track jsonb;
BEGIN
    FOREACH _config IN ARRAY ARRAY[NULL, '{}', '{"commerce": {}}', '{"commerce": {"shipping": {}}}']::jsonb[] LOOP
        INSERT INTO public.tenants (business_name, plan, status, is_demo, is_prospect, trial_ends_at, store_config_v2, created_at)
        VALUES ('bare trial', 'starter', 'trial', false, false, now() + interval '3 days', _config, now() - interval '196 days');
        _track := pg_temp.track(pg_temp.svc('SELECT public.admin_trial_tracks()'), 'bare trial');
        PERFORM pg_temp.check('tracks: every step is true or false with settings ' || coalesce(_config::text, 'null'),
            (SELECT count(*) = 6 AND bool_and(jsonb_typeof(s -> 'done') = 'boolean') FROM jsonb_array_elements(_track -> 'steps') s));
        DELETE FROM public.tenants WHERE business_name = 'bare trial';
    END LOOP;
END $$;

-- =============================================================================
-- 1c. The list of shops to set up (admin_trial_tracks) and the set-up desk
-- (admin_setup_facts) tick the same five things by the same rules.
-- =============================================================================
DO $$
DECLARE
    _shop uuid;
    _want jsonb;
    _step text;
    _track jsonb;
    _desk jsonb;
BEGIN
    INSERT INTO public.tenants (business_name, plan, status, is_demo, is_prospect, trial_ends_at, store_config_v2, created_at)
    VALUES ('set-up trial', 'starter', 'trial', false, false, now() + interval '3 days',
            '{"brand_kit": {"identity": {"logo_url": "https://cdn.test/editor.png"}}}', now() - interval '195 days')
    RETURNING id INTO _shop;

    -- Each step does one thing to the shop, then both functions answer.
    FOREACH _step IN ARRAY ARRAY['new', 'typed order', 'left cart', 'practice order', 'store order', 'prices', 'product', 'call', 'link'] LOOP
        CASE _step
            WHEN 'typed order' THEN INSERT INTO public.orders (tenant_id, status, source) VALUES (_shop, 'confirmed', 'manual');
            WHEN 'left cart' THEN INSERT INTO public.orders (tenant_id, status, source) VALUES (_shop, 'pending_checkout', 'storefront');
            WHEN 'practice order' THEN INSERT INTO public.orders (tenant_id, status, source, is_test, guide_practice) VALUES (_shop, 'new', 'storefront', true, true);
            WHEN 'store order' THEN INSERT INTO public.orders (tenant_id, status, source, deleted_at) VALUES (_shop, 'new', 'storefront', now());
            WHEN 'prices' THEN UPDATE public.tenants SET store_config_v2 = store_config_v2 || '{"commerce": {"shipping": {"rates": {"bgd": {"fee_iqd": 5000}}}}}' WHERE id = _shop;
            WHEN 'product' THEN INSERT INTO public.products (tenant_id) VALUES (_shop);
            WHEN 'call' THEN INSERT INTO public.shop_setup_calls (tenant_id, admin_id) VALUES (_shop, pg_temp.u('help@fermi.test'));
            WHEN 'link' THEN UPDATE public.shop_setup_calls SET link_sent_at = now(), finished_at = now() WHERE tenant_id = _shop;
            ELSE NULL;
        END CASE;
        _want := jsonb_build_object('products', _step IN ('product', 'call', 'link'), 'logo', true,
                                    'delivery', _step IN ('prices', 'product', 'call', 'link'),
                                    'store_order', _step IN ('store order', 'prices', 'product', 'call', 'link'),
                                    'link', _step = 'link');
        _track := pg_temp.track(pg_temp.svc('SELECT public.admin_trial_tracks()'), 'set-up trial') -> 'check';
        _desk := pg_temp.svc(format('SELECT public.admin_setup_facts(%L)', _shop));
        PERFORM pg_temp.check('set-up list after: ' || _step || ' ' || _track::text,
            jsonb_build_object('products', (_track ->> 'products')::int > 0, 'logo', _track -> 'logo', 'delivery', _track -> 'delivery_prices',
                               'store_order', _track -> 'store_order', 'link', _track -> 'link_sent') = _want);
        PERFORM pg_temp.check('set-up desk after: ' || _step || ' ' || _desk::text,
            jsonb_build_object('products', (_desk ->> 'products')::int > 0, 'logo', _desk -> 'logo', 'delivery', _desk -> 'delivery_prices',
                               'store_order', _desk ->> 'store_order_at' IS NOT NULL, 'link', _desk ->> 'link_sent_at' IS NOT NULL) = _want);
    END LOOP;

    -- Who is on the phone with the shop: said by both, until the call is finished or was left open for three hours.
    FOREACH _step IN ARRAY ARRAY['finished', 'open', 'forgotten'] LOOP
        UPDATE public.shop_setup_calls
           SET finished_at = CASE WHEN _step = 'finished' THEN now() END,
               started_at = now() - CASE WHEN _step = 'forgotten' THEN interval '3 hours 1 minute' ELSE interval '2 hours 59 minutes' END
         WHERE tenant_id = _shop;
        _track := pg_temp.track(pg_temp.svc('SELECT public.admin_trial_tracks()'), 'set-up trial');
        _desk := pg_temp.svc(format('SELECT public.admin_setup_facts(%L)', _shop));
        PERFORM pg_temp.check('who is on the call, ' || _step || ': ' || (_track -> 'setup_call_by')::text,
            _track -> 'setup_call_by' = coalesce(_desk -> 'call' -> 'admin_name', 'null'::jsonb)
            AND (_track ->> 'setup_call_by' IS NOT NULL) = (_step = 'open'));
    END LOOP;

    DELETE FROM public.orders WHERE tenant_id = _shop;
    DELETE FROM public.products WHERE tenant_id = _shop;
    DELETE FROM public.tenants WHERE id = _shop;
END $$;

-- =============================================================================
-- 2. admin_trial_numbers and admin_set_exit_reason
-- =============================================================================
INSERT INTO public.tenants (business_name, plan, status, is_demo, is_prospect, trial_ends_at, created_at) VALUES
    -- Started this month (now).
    ('N running',   'starter',  'trial',     false, false, now() + interval '10 days', now()),
    ('N ending',    'starter',  'trial',     false, false, now() + interval '2 days',  now()),
    ('N paid',      'starter',  'trial',     false, false, now() - interval '1 day',   now()),
    ('N ended',     'starter',  'trial',     false, false, now() - interval '1 hour',  now()),
    -- Staff opened it for free: it never paid, but it is open, so it did not leave.
    ('N free',      'starter',  'active',    false, false, now() - interval '9 days',  now()),
    ('N left',      'starter',  'trial',     false, false, now() + interval '5 days',  now()),
    ('N cancelled', 'starter',  'cancelled', false, false, now() + interval '5 days',  now()),
    ('N demo',      'starter',  'trial',     true,  false, now() + interval '10 days', now()),
    ('N prospect',  'starter',  'trial',     false, true,  now() + interval '10 days', now()),
    ('N house',     'internal', 'trial',     false, false, now() + interval '10 days', now()),
    -- Started 70 days ago.
    ('O no reason', 'starter',  'trial',     false, false, now() - interval '10 days', now() - interval '70 days'),
    ('O reason',    'starter',  'trial',     false, false, now() - interval '10 days', now() - interval '70 days'),
    ('O recent',    'starter',  'trial',     false, false, now() - interval '3 days',  now() - interval '70 days'),
    ('O long ago',  'starter',  'trial',     false, false, now() - interval '61 days', now() - interval '70 days'),
    ('O paid',      'starter',  'active',    false, false, now() - interval '10 days', now() - interval '70 days'),
    ('O demo',      'starter',  'trial',     true,  false, now() - interval '10 days', now() - interval '70 days');

INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, reference_id, created_at) VALUES
    (pg_temp.id('N paid'), 'charge', -25000, 'subscription:n-paid', now()),
    (pg_temp.id('O paid'), 'charge', -25000, 'subscription:o-paid', now() - interval '10 days'),
    -- A top-up is not a paid month.
    (pg_temp.id('N running'), 'topup', 25000, NULL, now());
INSERT INTO public.orders (tenant_id, status) VALUES (pg_temp.id('N left'), 'new');

-- Reasons that never come through the function: one on the demo store (never
-- counted) and one written 70 days ago.
INSERT INTO public.shop_exit_reasons (tenant_id, reason, created_at, updated_at) VALUES
    (pg_temp.id('O demo'), 'rival', now(), now()),
    (pg_temp.id('O long ago'), 'price', now() - interval '70 days', now() - interval '70 days');

-- admin_set_exit_reason ---------------------------------------------------------
DO $$
DECLARE
    _r jsonb;
    _err text;
    _n integer;
    _log jsonb;
BEGIN
    _r := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'price', '  ', %L)$q$,
                             pg_temp.id('N left'), pg_temp.u('help@fermi.test')));
    PERFORM pg_temp.check('exit reason: support staff may set it', _r = '{"success": true, "reason": "price"}'::jsonb);
    PERFORM pg_temp.check('exit reason: blank note stored as none, who set it kept',
        (SELECT note IS NULL AND set_by = pg_temp.u('help@fermi.test') AND set_by_email = 'help@fermi.test'
           FROM public.shop_exit_reasons WHERE tenant_id = pg_temp.id('N left')));
    SELECT details INTO _log FROM public.admin_activity_logs
     WHERE action = 'shop_exit_reason' AND tenant_id = pg_temp.id('N left');
    PERFORM pg_temp.check('exit reason: first change logged with no previous reason',
        _log ->> 'reason' = 'price' AND _log -> 'previous_reason' = 'null'::jsonb
        AND (SELECT actor_email = 'help@fermi.test' AND admin_user_id = pg_temp.u('help@fermi.test')
               FROM public.admin_activity_logs WHERE action = 'shop_exit_reason' AND tenant_id = pg_temp.id('N left')));

    _r := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'other', NULL, %L)$q$,
                             pg_temp.id('N left'), pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('exit reason: "other" with no note is note_needed',
        _r = '{"success": false, "error": "note_needed"}'::jsonb
        AND (SELECT reason FROM public.shop_exit_reasons WHERE tenant_id = pg_temp.id('N left')) = 'price');

    _r := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'other', '  moved abroad ', %L)$q$,
                             pg_temp.id('N left'), pg_temp.u('boss@fermi.test')));
    SELECT count(*) INTO _n FROM public.shop_exit_reasons WHERE tenant_id = pg_temp.id('N left');
    PERFORM pg_temp.check('exit reason: super admin replaces it, one row, note trimmed',
        _r ->> 'success' = 'true' AND _n = 1
        AND (SELECT reason = 'other' AND note = 'moved abroad' AND set_by_email = 'boss@fermi.test'
                    AND updated_at >= created_at
               FROM public.shop_exit_reasons WHERE tenant_id = pg_temp.id('N left')));
    SELECT count(*) INTO _n FROM public.admin_activity_logs WHERE action = 'shop_exit_reason' AND tenant_id = pg_temp.id('N left');
    SELECT details INTO _log FROM public.admin_activity_logs
     WHERE action = 'shop_exit_reason' AND tenant_id = pg_temp.id('N left') AND details ->> 'reason' = 'other';
    PERFORM pg_temp.check('exit reason: second change logged with the reason it replaced (note_needed not logged)',
        _n = 2 AND _log = '{"reason": "other", "note": "moved abroad", "previous_reason": "price", "previous_note": null}'::jsonb);

    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'price', NULL, %L)$q$,
                                   pg_temp.id('O no reason'), pg_temp.u('gone@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('exit reason: an inactive admin is refused (42501)', _err = '42501');
    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'price', NULL, %L)$q$,
                                   pg_temp.id('O no reason'), pg_temp.u('money@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('exit reason: another staff role is refused (42501)', _err = '42501');
    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'bored', NULL, %L)$q$,
                                   pg_temp.id('O no reason'), pg_temp.u('boss@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('exit reason: unknown reason refused (22023)', _err = '22023');
    PERFORM pg_temp.check('exit reason: nothing written by a refused call',
        NOT EXISTS (SELECT 1 FROM public.shop_exit_reasons WHERE tenant_id = pg_temp.id('O no reason')));

    _r := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'price', NULL, %L)$q$,
                             pg_temp.id('N demo'), pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('exit reason: the demo store is not_found', _r = '{"success": false, "error": "not_found"}'::jsonb);
    _r := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'price', NULL, %L)$q$,
                             gen_random_uuid(), pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('exit reason: an unknown shop is not_found', _r = '{"success": false, "error": "not_found"}'::jsonb);

    _r := pg_temp.svc(format($q$SELECT public.admin_set_exit_reason(%L, 'no_answer', NULL, %L)$q$,
                             pg_temp.id('O reason'), pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('exit reason: set on an older shop', _r ->> 'success' = 'true');
END $$;

-- admin_trial_numbers ----------------------------------------------------------
DO $$
DECLARE
    _today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    _old date := ((now() - interval '70 days') AT TIME ZONE 'Asia/Baghdad')::date;
    _m jsonb;
    _d jsonb;
    _p jsonb;
    _w jsonb;
BEGIN
    _m := pg_temp.svc(format('SELECT public.admin_trial_numbers(%L::date)', _today));
    _d := pg_temp.svc('SELECT public.admin_trial_numbers()');
    PERFORM pg_temp.check('numbers: no month means this month', _m = _d);
    PERFORM pg_temp.check('numbers: month label', _m ->> 'month' = to_char(_today, 'YYYY-MM'));
    PERFORM pg_temp.check('numbers: started 7 (demo, prospect, internal never)', (_m ->> 'started')::int = 7);
    PERFORM pg_temp.check('numbers: paid 1 (a paid plan month, not a top-up)', (_m ->> 'paid')::int = 1);
    PERFORM pg_temp.check('numbers: lost 3 (trial ended, exit reason, cancelled; paid or open for free never)', (_m ->> 'lost')::int = 3);
    PERFORM pg_temp.check('numbers: lost with no order 2', (_m ->> 'lost_no_order')::int = 2);
    PERFORM pg_temp.check('numbers: running 3 (the free shop is open and has not paid yet)', (_m ->> 'running')::int = 3);
    PERFORM pg_temp.check('numbers: ending in 3 days 1', (_m ->> 'ending_in_3_days')::int = 1);
    PERFORM pg_temp.check('numbers: reasons written this month (not the demo one, not 70 days ago)',
        _m -> 'reasons' = '{"other": 1, "no_answer": 1, "too_hard": 1}'::jsonb);
    PERFORM pg_temp.check('numbers: needs_reason is the trial that ended unpaid 7-60 days ago with no reason',
        jsonb_array_length(_m -> 'needs_reason') = 1
        AND (_m -> 'needs_reason' -> 0 ->> 'tenant_id')::uuid = pg_temp.id('O no reason')
        AND _m -> 'needs_reason' -> 0 ->> 'name' = 'O no reason'
        AND (_m -> 'needs_reason' -> 0 ->> 'orders')::int = 0
        AND (_m -> 'needs_reason' -> 0 ->> 'trial_ended_at')::timestamptz
            = (SELECT trial_ends_at FROM public.tenants WHERE id = pg_temp.id('O no reason')));

    _w := _m -> 'weeks';
    PERFORM pg_temp.check('numbers: 8 weeks', jsonb_array_length(_w) = 8);
    PERFORM pg_temp.check('numbers: every week starts on a Saturday, 7 days apart, the last one this week',
        (SELECT bool_and(extract(dow FROM (e ->> 'week_start')::date) = 6
                         AND (o = 1 OR (e ->> 'week_start')::date = (_w -> (o::int - 2) ->> 'week_start')::date + 7))
           FROM jsonb_array_elements(_w) WITH ORDINALITY x(e, o))
        AND (_w -> 7 ->> 'week_start')::date BETWEEN _today - 6 AND _today);
    PERFORM pg_temp.check('numbers: this week started 7 and paid 1; earlier weeks none',
        (_w -> 7 ->> 'started')::int = 7 AND (_w -> 7 ->> 'paid')::int = 1
        AND (SELECT sum((e ->> 'started')::int) FROM jsonb_array_elements(_w) e) = 7);

    -- The month 70 days ago: the five real "O" shops; its reasons are the old one.
    _p := pg_temp.svc(format('SELECT public.admin_trial_numbers(%L::date)', _old));
    PERFORM pg_temp.check('numbers: an earlier month',
        _p ->> 'month' = to_char(_old, 'YYYY-MM')
        AND (_p ->> 'started')::int = 5 AND (_p ->> 'paid')::int = 1
        AND (_p ->> 'lost')::int = 4 AND (_p ->> 'running')::int = 0
        AND _p -> 'reasons' = '{"price": 1}'::jsonb);
END $$;

-- =============================================================================
-- 3. Staff texts
-- =============================================================================
DO $$
DECLARE
    _r jsonb;
    _err text;
    _logs jsonb;
BEGIN
    PERFORM pg_temp.check('texts: none at first', pg_temp.svc('SELECT public.admin_staff_texts()') = '[]'::jsonb);

    _r := pg_temp.svc(format($q$SELECT public.admin_save_staff_text('trial.day3', '  Hello {name}  ', %L)$q$,
                             pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('texts: super admin saves', _r = '{"success": true, "key": "trial.day3", "reset": false}'::jsonb);
    _r := pg_temp.svc(format($q$SELECT public.admin_save_staff_text('trial.day3', 'Hi {name}', %L)$q$,
                             pg_temp.u('boss@fermi.test')));
    _r := pg_temp.svc('SELECT public.admin_staff_texts()');
    PERFORM pg_temp.check('texts: read back, one row, newest wording and who',
        jsonb_array_length(_r) = 1 AND _r -> 0 ->> 'key' = 'trial.day3' AND _r -> 0 ->> 'body' = 'Hi {name}'
        AND _r -> 0 ->> 'updated_by_email' = 'boss@fermi.test');

    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_save_staff_text('trial.day3', 'Mine', %L)$q$,
                                   pg_temp.u('help@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('texts: support staff refused (42501)', _err = '42501');
    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_save_staff_text('Bad Key', 'x', %L)$q$,
                                   pg_temp.u('boss@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('texts: bad key refused (22023)', _err = '22023');
    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_save_staff_text('trial.day3', repeat('x', 1001), %L)$q$,
                                   pg_temp.u('boss@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('texts: over 1000 characters refused (22023)', _err = '22023');

    _r := pg_temp.svc(format($q$SELECT public.admin_save_staff_text('trial.day3', '   ', %L)$q$,
                             pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('texts: an empty text is a reset', _r = '{"success": true, "key": "trial.day3", "reset": true}'::jsonb
        AND NOT EXISTS (SELECT 1 FROM public.staff_message_texts WHERE key = 'trial.day3'));

    SELECT jsonb_agg(details ORDER BY created_at, details ->> 'old' NULLS FIRST) INTO _logs
      FROM public.admin_activity_logs WHERE action = 'staff_text_change';
    PERFORM pg_temp.check('texts: three changes logged with old and new (refused ones not)',
        jsonb_array_length(_logs) = 3
        AND _logs @> '[{"key": "trial.day3", "old": null, "new": "Hello {name}"},
                       {"key": "trial.day3", "old": "Hello {name}", "new": "Hi {name}"},
                       {"key": "trial.day3", "old": "Hi {name}", "new": null}]'::jsonb
        AND (SELECT bool_and(actor_email = 'boss@fermi.test' AND admin_user_id = pg_temp.u('boss@fermi.test'))
               FROM public.admin_activity_logs WHERE action = 'staff_text_change'));
END $$;

-- =============================================================================
-- 4. Reminder switches
-- =============================================================================
DO $$
DECLARE
    _r jsonb;
    _err text;
BEGIN
    _r := pg_temp.svc('SELECT public.admin_trial_reminders()');
    PERFORM pg_temp.check('reminders: four, in order, all off',
        (SELECT array_agg(e ->> 'key' ORDER BY o) FROM jsonb_array_elements(_r) WITH ORDINALITY x(e, o))
            = ARRAY['day1_welcome', 'day3_next_step', 'day6_ends_tomorrow', 'day8_locked']
        AND (SELECT bool_and(NOT (e ->> 'is_on')::boolean AND (e ->> 'sent_30d')::int = 0) FROM jsonb_array_elements(_r) e));

    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day1_welcome', true, %L)$q$,
                                   pg_temp.u('help@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('switch: support staff refused (42501)', _err = '42501');
    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day2_party', true, %L)$q$,
                                   pg_temp.u('boss@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('switch: unknown reminder refused (22023)', _err = '22023');
    BEGIN
        PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day1_welcome', NULL, %L)$q$,
                                   pg_temp.u('boss@fermi.test')));
        _err := 'ok';
    EXCEPTION WHEN OTHERS THEN _err := SQLSTATE;
    END;
    PERFORM pg_temp.check('switch: no on/off refused (22023)', _err = '22023');
    PERFORM pg_temp.check('switch: refused calls change and log nothing',
        NOT EXISTS (SELECT 1 FROM public.trial_reminder_switches WHERE is_on OR changed_at IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'trial_reminder_switch'));
END $$;

-- =============================================================================
-- 5. trial_reminders_send
-- =============================================================================
INSERT INTO auth.users (id, email)
SELECT gen_random_uuid(), e FROM unnest(ARRAY[
    'r1-owner', 'r1-old-owner', 'r1-employee', 'r1b-owner', 'r3a-owner', 'r3b-owner', 'r3c-owner', 'r3d-owner',
    'r6-owner', 'r8-owner', 'r8old-owner', 'rtwo-owner', 'rpaid-owner', 'rnoowner-employee', 'rdemo-owner',
    'ractive-owner', 'rlogged-owner']) e;

INSERT INTO public.tenants (business_name, status, is_demo, trial_ends_at, created_at) VALUES
    ('R1',       'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '1 hour'),
    ('R1b',      'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '1 day'),
    ('R3a',      'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '2 days'),
    ('R3b',      'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '3 days'),
    ('R3c',      'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '2 days'),
    ('R3d',      'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '2 days'),
    ('R6',       'trial',  false, pg_temp.noon() + interval '1 day',   pg_temp.noon() - interval '5 days'),
    ('R8',       'trial',  false, pg_temp.noon() - interval '1 day',   pg_temp.noon() - interval '8 days'),
    ('R8old',    'trial',  false, pg_temp.noon() - interval '5 days',  pg_temp.noon() - interval '12 days'),
    ('Rtwo',     'trial',  false, pg_temp.noon() + interval '1 day',   pg_temp.noon() - interval '1 hour'),
    ('Rpaid',    'trial',  false, pg_temp.noon() + interval '1 day',   pg_temp.noon() - interval '5 days'),
    ('Rnoowner', 'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '1 hour'),
    ('Rdemo',    'trial',  true,  pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '1 hour'),
    ('Ractive',  'active', false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '1 hour'),
    ('Rlogged',  'trial',  false, pg_temp.noon() + interval '5 days',  pg_temp.noon() - interval '1 hour');

INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at) VALUES
    -- R1: a suspended owner who joined first and an employee; the active owner gets it.
    -- An owner's role is 'admin', as sign-up writes it.
    (pg_temp.id('R1'), pg_temp.u('r1-old-owner'), 'admin', 'suspended', now() - interval '2 hours'),
    (pg_temp.id('R1'), pg_temp.u('r1-employee'), 'employee', 'active', now() - interval '2 hours'),
    (pg_temp.id('R1'), pg_temp.u('r1-owner'), 'admin', 'active', now() - interval '1 hour'),
    (pg_temp.id('R1b'), pg_temp.u('r1b-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R3a'), pg_temp.u('r3a-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R3b'), pg_temp.u('r3b-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R3c'), pg_temp.u('r3c-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R3d'), pg_temp.u('r3d-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R6'), pg_temp.u('r6-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R8'), pg_temp.u('r8-owner'), 'admin', 'active', NULL),
    (pg_temp.id('R8old'), pg_temp.u('r8old-owner'), 'admin', 'active', NULL),
    (pg_temp.id('Rtwo'), pg_temp.u('rtwo-owner'), 'admin', 'active', NULL),
    (pg_temp.id('Rpaid'), pg_temp.u('rpaid-owner'), 'admin', 'active', NULL),
    (pg_temp.id('Rnoowner'), pg_temp.u('rnoowner-employee'), 'employee', 'active', NULL),
    (pg_temp.id('Rdemo'), pg_temp.u('rdemo-owner'), 'admin', 'active', NULL),
    (pg_temp.id('Ractive'), pg_temp.u('ractive-owner'), 'admin', 'active', NULL),
    (pg_temp.id('Rlogged'), pg_temp.u('rlogged-owner'), 'admin', 'active', NULL);

INSERT INTO public.products (tenant_id, is_supply) VALUES
    (pg_temp.id('R3b'), false),
    (pg_temp.id('R3c'), false),
    (pg_temp.id('R3d'), true);   -- only a supply: still no first product
INSERT INTO public.orders (tenant_id, status) VALUES
    (pg_temp.id('R3c'), 'new'),
    (pg_temp.id('R3d'), 'new');
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, reference_id, created_at) VALUES
    (pg_temp.id('Rpaid'), 'charge', -25000, 'subscription:rpaid', now());
-- Rlogged already had a reminder today; R8old had one 40 days ago.
INSERT INTO public.trial_reminder_log (tenant_id, key, baghdad_day, sent_at) VALUES
    (pg_temp.id('Rlogged'), 'day3_next_step', (pg_temp.noon() AT TIME ZONE 'Asia/Baghdad')::date, pg_temp.noon() - interval '1 hour'),
    (pg_temp.id('R8old'), 'day1_welcome', (pg_temp.noon() AT TIME ZONE 'Asia/Baghdad')::date - 40, now() - interval '40 days');

DO $$
DECLARE
    _now timestamptz := pg_temp.noon();
    _today date := (pg_temp.noon() AT TIME ZONE 'Asia/Baghdad')::date;
    _day timestamp := (pg_temp.noon() AT TIME ZONE 'Asia/Baghdad')::date;
    _r jsonb;
    _sent jsonb;
    _notes integer;
BEGIN
    -- Quiet hours, then every switch off: nothing goes out.
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', (_day + time '09:59') AT TIME ZONE 'Asia/Baghdad'));
    PERFORM pg_temp.check('send: 09:59 Baghdad is quiet', _r = '{"sent": 0, "skipped": "quiet_hours"}'::jsonb);
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', (_day + time '21:00') AT TIME ZONE 'Asia/Baghdad'));
    PERFORM pg_temp.check('send: 21:00 Baghdad is quiet', _r = '{"sent": 0, "skipped": "quiet_hours"}'::jsonb);
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', (_day + time '10:00') AT TIME ZONE 'Asia/Baghdad'));
    PERFORM pg_temp.check('send: 10:00 is not quiet, but every switch is off', _r = '{"sent": 0, "skipped": "all_off"}'::jsonb);
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', (_day + time '20:59') AT TIME ZONE 'Asia/Baghdad'));
    PERFORM pg_temp.check('send: 20:59 is not quiet, but every switch is off', _r = '{"sent": 0, "skipped": "all_off"}'::jsonb);
    PERFORM pg_temp.check('send: nothing written while off', NOT EXISTS (SELECT 1 FROM public.notifications)
        AND (SELECT count(*) FROM public.trial_reminder_log) = 2);

    -- A super admin switches all four on.
    _r := pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day1_welcome', true, %L)$q$, pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('switch: super admin switches on', _r = '{"success": true, "key": "day1_welcome", "is_on": true}'::jsonb);
    PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day8_locked', true, %L)$q$, pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day3_next_step', true, %L)$q$, pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day6_ends_tomorrow', true, %L)$q$, pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('switch: all on, who and when kept',
        (SELECT bool_and(is_on AND changed_by = pg_temp.u('boss@fermi.test') AND changed_by_email = 'boss@fermi.test'
                         AND changed_at IS NOT NULL) FROM public.trial_reminder_switches));
    PERFORM pg_temp.check('switch: every change logged with what it was',
        (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'trial_reminder_switch') = 4
        AND EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'trial_reminder_switch'
                     AND details = '{"key": "day1_welcome", "on": true, "was_on": false}'::jsonb
                     AND actor_email = 'boss@fermi.test'));

    -- First run at noon.
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', _now));
    PERFORM pg_temp.check('send: eight reminders at noon', _r = '{"sent": 8}'::jsonb);
    SELECT jsonb_object_agg(t.business_name, l.key) INTO _sent
      FROM public.trial_reminder_log l JOIN public.tenants t ON t.id = l.tenant_id
     WHERE l.sent_at = _now;
    PERFORM pg_temp.check('send: each shop got the right one (' || coalesce(_sent::text, 'none') || ')',
        _sent = '{"R1": "day1_welcome", "R1b": "day1_welcome", "R3a": "day3_next_step", "R3b": "day3_next_step",
                  "R3d": "day3_next_step", "R6": "day6_ends_tomorrow", "R8": "day8_locked",
                  "Rtwo": "day6_ends_tomorrow"}'::jsonb);
    PERFORM pg_temp.check('send: day 3 names the first step not done',
        (SELECT payload FROM public.notifications WHERE tenant_id = pg_temp.id('R3a')) = '{"reminder": "day3_next_step", "step": "first_product"}'::jsonb
        AND (SELECT payload FROM public.notifications WHERE tenant_id = pg_temp.id('R3b')) = '{"reminder": "day3_next_step", "step": "first_order"}'::jsonb
        AND (SELECT payload FROM public.notifications WHERE tenant_id = pg_temp.id('R3d')) = '{"reminder": "day3_next_step", "step": "first_product"}'::jsonb
        AND (SELECT payload FROM public.notifications WHERE tenant_id = pg_temp.id('R1')) = '{"reminder": "day1_welcome", "step": null}'::jsonb);
    PERFORM pg_temp.check('send: the bell row is the owner''s billing.trial_reminder',
        (SELECT bool_and(n.type = 'billing.trial_reminder' AND n.category = 'system' AND n.audience = 'user'
                         AND n.actor_name = 'Fermi'
                         AND n.group_key = 'trial_reminder:' || n.tenant_id || ':' || (n.payload ->> 'reminder')
                         AND n.priority = CASE WHEN n.payload ->> 'reminder' IN ('day6_ends_tomorrow', 'day8_locked')
                                               THEN 'high' ELSE 'normal' END
                         AND n.recipient_id = (SELECT m.user_id FROM public.tenant_members m
                                                WHERE m.tenant_id = n.tenant_id AND m.role = 'admin' AND m.status = 'active'))
           FROM public.notifications n)
        AND (SELECT recipient_id FROM public.notifications WHERE tenant_id = pg_temp.id('R1')) = pg_temp.u('r1-owner'));
    PERFORM pg_temp.check('send: the log points at its bell row, on the Baghdad day',
        (SELECT bool_and(l.notification_id = n.id AND l.baghdad_day = _today)
           FROM public.trial_reminder_log l
           JOIN public.notifications n ON n.tenant_id = l.tenant_id AND n.payload ->> 'reminder' = l.key
          WHERE l.sent_at = _now)
        AND (SELECT count(*) FROM public.trial_reminder_log WHERE sent_at = _now AND notification_id IS NOT NULL) = 8);
    PERFORM pg_temp.check('send: no owner, demo, active shop, paid, both steps done, old lock, already reminded today: nothing',
        NOT EXISTS (SELECT 1 FROM public.notifications n JOIN public.tenants t ON t.id = n.tenant_id
                     WHERE t.business_name IN ('Rnoowner', 'Rdemo', 'Ractive', 'Rpaid', 'R3c', 'R8old', 'Rlogged')
                        OR t.business_name LIKE 'N %' OR t.business_name LIKE 'O %'));

    -- The same hour again: nothing.
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', _now + interval '1 hour'));
    PERFORM pg_temp.check('send: a second run the same day sends nothing', _r = '{"sent": 0}'::jsonb);

    -- Next day, day 1 welcome switched off: only R1b's day 3 (its day 1 one was
    -- yesterday). Rtwo's welcome is off, R1's was sent, R6's trial ends today.
    PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day1_welcome', false, %L)$q$, pg_temp.u('boss@fermi.test')));
    PERFORM pg_temp.check('switch: off logged with was_on true',
        EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'trial_reminder_switch'
                 AND details = '{"key": "day1_welcome", "on": false, "was_on": true}'::jsonb));
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', _now + interval '1 day'));
    PERFORM pg_temp.check('send: next day only R1b day 3', _r = '{"sent": 1}'::jsonb
        AND (SELECT array_agg(key ORDER BY baghdad_day) FROM public.trial_reminder_log WHERE tenant_id = pg_temp.id('R1b'))
            = ARRAY['day1_welcome', 'day3_next_step']
        AND (SELECT baghdad_day FROM public.trial_reminder_log WHERE tenant_id = pg_temp.id('R1b') AND key = 'day3_next_step') = _today + 1);
    PERFORM pg_temp.check('send: never the same reminder twice',
        NOT EXISTS (SELECT 1 FROM public.notifications GROUP BY tenant_id, payload ->> 'reminder' HAVING count(*) > 1));

    -- Switched back on: Rtwo's welcome goes out on its day 2.
    PERFORM pg_temp.svc(format($q$SELECT public.admin_set_trial_reminder('day1_welcome', true, %L)$q$, pg_temp.u('boss@fermi.test')));
    _r := pg_temp.svc(format('SELECT public.trial_reminders_send(%L)', _now + interval '1 day 1 hour'));
    PERFORM pg_temp.check('send: Rtwo welcome on day 2, nobody twice in a day (Rtwo had day 6 yesterday)',
        _r = '{"sent": 2}'::jsonb
        AND EXISTS (SELECT 1 FROM public.trial_reminder_log WHERE tenant_id = pg_temp.id('Rtwo') AND key = 'day1_welcome'
                     AND baghdad_day = _today + 1)
        AND EXISTS (SELECT 1 FROM public.trial_reminder_log WHERE tenant_id = pg_temp.id('Rlogged') AND key = 'day1_welcome'
                     AND baghdad_day = _today + 1));
    SELECT count(*) INTO _notes FROM public.notifications;
    PERFORM pg_temp.check('send: one bell row per log row', _notes = 11
        AND _notes = (SELECT count(*) FROM public.trial_reminder_log WHERE notification_id IS NOT NULL));
END $$;

-- =============================================================================
-- 6. admin_trial_reminders: sent and opened in 30 days
-- =============================================================================
INSERT INTO public.notification_user_state (notification_id, user_id, read_at)
SELECT n.id, n.recipient_id, now() FROM public.notifications n WHERE n.tenant_id = pg_temp.id('R1');
INSERT INTO public.notification_user_state (notification_id, user_id, read_at, dismissed_at)
SELECT n.id, n.recipient_id, NULL, now() FROM public.notifications n WHERE n.tenant_id = pg_temp.id('R6');
INSERT INTO public.notification_user_state (notification_id, user_id, read_at)
SELECT n.id, n.recipient_id, now() FROM public.notifications n WHERE n.tenant_id = pg_temp.id('R8');

DO $$
DECLARE
    _r jsonb;
    _e jsonb;
BEGIN
    _r := pg_temp.svc('SELECT public.admin_trial_reminders()');
    SELECT jsonb_object_agg(e ->> 'key', jsonb_build_array((e ->> 'sent_30d')::int, (e ->> 'opened_30d')::int)) INTO _e
      FROM jsonb_array_elements(_r) e;
    -- day1: R1, R1b, Rtwo, Rlogged (R8old's is 40 days old); day3: R3a, R3b,
    -- R3d, R1b and Rlogged's hand-written row; day6: R6, Rtwo; day8: R8.
    PERFORM pg_temp.check('reminders: sent and opened in 30 days (' || _e::text || ')',
        _e = '{"day1_welcome": [4, 1], "day3_next_step": [5, 0], "day6_ends_tomorrow": [2, 0], "day8_locked": [1, 1]}'::jsonb);
    PERFORM pg_temp.check('reminders: switch state and last sent',
        (SELECT bool_and((e ->> 'is_on')::boolean AND e ->> 'changed_by_email' = 'boss@fermi.test') FROM jsonb_array_elements(_r) e)
        AND (_r -> 3 ->> 'last_sent_at')::timestamptz = pg_temp.noon());
END $$;

-- =============================================================================
-- 7. push_rings
-- =============================================================================
INSERT INTO public.prime_shipments (order_id) VALUES ('20000000-0000-4000-8000-000000000001');
DO $$
BEGIN
    PERFORM pg_temp.check('push: the trial reminder rings',
        pg_temp.svc($q$SELECT to_jsonb(public.push_rings('billing.trial_reminder', 'system', 'Fermi', '{}'::jsonb, NULL))$q$) = 'true');
    PERFORM pg_temp.check('push: a support reply still rings',
        pg_temp.svc($q$SELECT to_jsonb(public.push_rings('support.reply', 'support', 'Ali', '{}'::jsonb, NULL))$q$) = 'true');
    PERFORM pg_temp.check('push: an attention kind still rings',
        pg_temp.svc($q$SELECT to_jsonb(public.push_rings('inventory.low_stock', 'inventory', NULL, '{}'::jsonb, NULL))$q$) = 'true');
    PERFORM pg_temp.check('push: another billing line stays in the bell',
        pg_temp.svc($q$SELECT to_jsonb(public.push_rings('billing.renewal_soon', 'finance', 'Fermi', '{}'::jsonb, NULL))$q$) = 'false');
    PERFORM pg_temp.check('push: an unknown type stays in the bell',
        pg_temp.svc($q$SELECT to_jsonb(public.push_rings('something.random', 'system', NULL, '{}'::jsonb, NULL))$q$) = 'false');
    PERFORM pg_temp.check('push: a Prime parcel refused rings from Prime, not the status row',
        pg_temp.svc($q$SELECT to_jsonb(public.push_rings('order.status_changed', 'orders', NULL,
                       '{"old_status": "in_transit", "new_status": "rejected"}'::jsonb, '20000000-0000-4000-8000-000000000001'))$q$) = 'false'
        AND pg_temp.svc($q$SELECT to_jsonb(public.push_rings('order.status_changed', 'orders', NULL,
                       '{"old_status": "in_transit", "new_status": "rejected"}'::jsonb, gen_random_uuid()))$q$) = 'true');
END $$;

-- =============================================================================
-- 8. Access: only the service role
-- =============================================================================
DO $$
DECLARE
    _calls text[] := ARRAY[
        'SELECT public.admin_trial_tracks()',
        'SELECT public.admin_trial_numbers(NULL)',
        format($q$SELECT public.admin_set_exit_reason(%L, 'price', NULL, %L)$q$, pg_temp.id('O recent'), pg_temp.u('boss@fermi.test')),
        'SELECT public.admin_staff_texts()',
        format($q$SELECT public.admin_save_staff_text('trial.day1', 'x', %L)$q$, pg_temp.u('boss@fermi.test')),
        'SELECT public.admin_trial_reminders()',
        format($q$SELECT public.admin_set_trial_reminder('day1_welcome', false, %L)$q$, pg_temp.u('boss@fermi.test'))];
    _call text;
    _role text;
    _got text;
BEGIN
    -- No EXECUTE for the browser roles, on every function including the
    -- sender and push_rings.
    FOREACH _call IN ARRAY _calls || ARRAY[
        format('SELECT public.trial_reminders_send(%L)', pg_temp.noon()),
        $q$SELECT public.push_rings('billing.trial_reminder', 'system', NULL, '{}'::jsonb, NULL)$q$] LOOP
        FOREACH _role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            _got := pg_temp.try_as(_role, _role, _call);
            PERFORM pg_temp.check(format('access: %s refused EXECUTE: %s (got %s)', _role, _call, _got),
                _got LIKE '42501 permission denied for function%');
        END LOOP;
    END LOOP;
    -- A service connection whose JWT is not the service role is refused by
    -- the function's own check.
    FOREACH _call IN ARRAY _calls LOOP
        _got := pg_temp.try_as('service_role', 'authenticated', _call);
        PERFORM pg_temp.check(format('access: non-service JWT refused: %s (got %s)', _call, _got),
            _got LIKE '42501 %service-role only');
    END LOOP;
    PERFORM pg_temp.check('access: the refused calls wrote nothing',
        NOT EXISTS (SELECT 1 FROM public.shop_exit_reasons WHERE tenant_id = pg_temp.id('O recent'))
        AND NOT EXISTS (SELECT 1 FROM public.staff_message_texts));
    -- The hourly job is scheduled.
    PERFORM pg_temp.check('cron: trial-reminders hourly at :52',
        EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'trial-reminders' AND schedule = '52 * * * *'
                 AND command = 'SELECT public.trial_reminders_send()'));
    -- New tables: row security on, no browser rights.
    PERFORM pg_temp.check('tables: row security on, no rights for anon or authenticated',
        (SELECT bool_and(c.relrowsecurity
                         AND NOT has_table_privilege('anon', c.oid, 'SELECT')
                         AND NOT has_table_privilege('authenticated', c.oid, 'SELECT'))
           FROM pg_class c
          WHERE c.oid IN ('public.shop_exit_reasons'::regclass, 'public.staff_message_texts'::regclass,
                          'public.trial_reminder_switches'::regclass, 'public.trial_reminder_log'::regclass)));
END $$;

-- =============================================================================
DO $$
DECLARE
    _failed text;
BEGIN
    SELECT string_agg(name, E'\n  ') INTO _failed FROM tt_fail;
    IF _failed IS NOT NULL THEN
        RAISE EXCEPTION E'admin-trial-tools FAILED:\n  %', _failed;
    END IF;
END $$;
