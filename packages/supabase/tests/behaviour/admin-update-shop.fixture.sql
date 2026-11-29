-- =============================================================================
-- Fixture for admin-update-shop.test.sql: the tenant-pause fixture (shops,
-- subscriptions, restrictions, the demo store flag, a billing lock stand-in)
-- plus the subscription columns the function reads and the staff log.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles and tables. run.sh loads
-- it into a fresh database, then the migrations and the test.
--
-- Column names, types and nullability are copied from the live project
-- (information_schema, 2026-11-16).
-- =============================================================================

\ir tenant-pause.fixture.sql

ALTER TABLE public.subscriptions
    ADD COLUMN pending_plan public.plan_tier,
    ADD COLUMN auto_renew boolean NOT NULL DEFAULT true,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

-- admin_extend_subscription checks its caller; tests run as the service role.
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;

-- public.admin_activity_logs (the staff log) comes from admin-merchant-list.fixture.sql.

-- Free days on a paid month write a gift row worth the month's price
-- (20261129223000_free_days_gift_rows): the price list and add-ons
-- subscription_price_iqd reads. The wallet comes from
-- staff-list-filters.fixture.sql and the ledger from
-- admin-console-stats.fixture.sql.
CREATE TABLE public.plan_limits (
    plan public.plan_tier PRIMARY KEY,
    base_price_iqd integer NOT NULL DEFAULT 0,
    extra_member_price_iqd integer,
    pos_branch_price_iqd integer,
    extra_brand_price_iqd integer
);
CREATE TABLE public.tenant_addons (
    tenant_id uuid NOT NULL,
    kind text NOT NULL,
    quantity integer NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, kind)
);

-- Staff: admin_users comes from admin-merchant-list.fixture.sql; email as
-- live (information_schema 2026-11-29). staff_actor_email (20261129213657)
-- checks the staff member and takes the email from here.
-- a: super admin. b: support staff. c: a super admin who left the team.
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS email text;
INSERT INTO public.admin_users (user_id, admin_role, is_active, email) VALUES
    ('aaaaaaaa-1111-4222-8333-444444444444', 'super_admin', true, 'boss@example.com'),
    ('aaaaaaaa-2222-4222-8333-444444444444', 'support_staff', true, 'agent@example.com'),
    ('aaaaaaaa-3333-4222-8333-444444444444', 'super_admin', false, 'gone@example.com')
ON CONFLICT (user_id) DO UPDATE
   SET admin_role = EXCLUDED.admin_role, is_active = EXCLUDED.is_active, email = EXCLUDED.email;
