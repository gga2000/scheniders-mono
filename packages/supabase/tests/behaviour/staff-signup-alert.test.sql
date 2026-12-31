-- Behaviour test for the sign-up alert to the staff phone app
-- (staff_signup_alert, a trigger on tenant_members), run against the newest
-- definition (run.sh). Every check raises on a wrong result.
--
-- Rules under test:
--   a shop that signed itself up rings active super admins with alerts on, once,
--   on the owner's membership, with its name, number, city, trades and door;
--   support staff, switched-off staff and super admins without alerts are not
--   named; shops staff make, demo and prospect stores, a later team member and
--   an old shop ring nobody; a broken sender never stops the membership.

BEGIN;

INSERT INTO public.admin_users (user_id, admin_role, is_active) VALUES
    ('a0000000-0000-4000-8000-000000000001', 'super_admin', true),
    ('a0000000-0000-4000-8000-000000000002', 'support_staff', true),
    ('a0000000-0000-4000-8000-000000000003', 'super_admin', false),
    ('a0000000-0000-4000-8000-000000000004', 'super_admin', true);
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint)
SELECT user_id, 'https://fcm.example.test/' || user_id FROM public.admin_users
 WHERE user_id <> 'a0000000-0000-4000-8000-000000000004';

INSERT INTO public.tenants (id, display_id, business_name, business_types, city, signup_source, is_demo, is_prospect, created_at) VALUES
    ('b0000000-0000-4000-8000-000000000001', 100201, 'عطور دجلة', '{perfume}', 'بغداد', 'ad', false, false, now()),
    ('b0000000-0000-4000-8000-000000000002', 100202, 'Staff made', '{}', NULL, NULL, false, false, now()),
    ('b0000000-0000-4000-8000-000000000003', 100203, 'Demo', '{}', NULL, 'direct', true, false, now()),
    ('b0000000-0000-4000-8000-000000000004', 100204, 'Prospect', '{}', NULL, 'direct', false, true, now()),
    ('b0000000-0000-4000-8000-000000000005', 100205, 'Old shop', '{}', NULL, 'direct', false, false, now() - interval '1 day'),
    ('b0000000-0000-4000-8000-000000000006', 100206, 'Sender down', '{}', NULL, 'direct', false, false, now());

DO $test$
DECLARE
    v_sent int;
    v_body jsonb;
BEGIN
    INSERT INTO public.tenant_members (tenant_id, user_id, role)
    VALUES ('b0000000-0000-4000-8000-000000000001', gen_random_uuid(), 'admin');
    SELECT count(*), (array_agg(body))[1] INTO v_sent, v_body FROM public.test_alerts;
    IF v_sent <> 1 THEN RAISE EXCEPTION 'a sign-up rang % times, not once', v_sent; END IF;
    IF v_body <> jsonb_build_object(
        'kind', 'signup', 'tenant_id', 'b0000000-0000-4000-8000-000000000001', 'shop', 'عطور دجلة',
        'code', '100201', 'city', 'بغداد', 'trades', jsonb_build_array('perfume'), 'door', 'ad',
        'recipients', jsonb_build_array('a0000000-0000-4000-8000-000000000001')) THEN
        RAISE EXCEPTION 'wrong alert: %', v_body;
    END IF;

    -- A second admin of the same shop, and a teammate, ring nobody.
    INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES
        ('b0000000-0000-4000-8000-000000000001', gen_random_uuid(), 'admin'),
        ('b0000000-0000-4000-8000-000000000001', gen_random_uuid(), 'employee');
    -- Shops that are not a sign-up, and one opened long ago.
    INSERT INTO public.tenant_members (tenant_id, user_id, role)
    SELECT id, gen_random_uuid(), 'admin' FROM public.tenants WHERE display_id BETWEEN 100202 AND 100205;
    SELECT count(*) INTO v_sent FROM public.test_alerts;
    IF v_sent <> 1 THEN RAISE EXCEPTION 'something rang that should not: % alerts', v_sent; END IF;
END;
$test$;

-- The sender breaking must not stop the owner joining their shop.
CREATE OR REPLACE FUNCTION net.http_post(
    url text, body jsonb DEFAULT '{}'::jsonb, params jsonb DEFAULT '{}'::jsonb,
    headers jsonb DEFAULT '{}'::jsonb, timeout_milliseconds integer DEFAULT 5000
) RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'sender is down';
END;
$$;

DO $test$
BEGIN
    INSERT INTO public.tenant_members (tenant_id, user_id, role)
    VALUES ('b0000000-0000-4000-8000-000000000006', gen_random_uuid(), 'admin');
    IF NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = 'b0000000-0000-4000-8000-000000000006') THEN
        RAISE EXCEPTION 'the membership was lost with the alert';
    END IF;
END;
$test$;

ROLLBACK;
