-- Throwaway Postgres 16 database for free days as gift rows (money desk g3,
-- g4, r2, r4: 20261129225951_free_days_gift_rows). The money-check database
-- (shops, plans, add-ons, wallet and ledger as live before the gift rows,
-- staff log, subscriptions, receipts) plus what the four staff steps write:
-- trial end, renewal, updated_at, usage and the staff label. Columns copied
-- from the live project (information_schema, 2026-11-29).
-- gift-rows.migrations loads the request ids (staff_action_requests and the
-- *_once wrappers) and the gift rows migration whole, so its constraints,
-- index and backfill are the ones under test. Before it runs, the staff log
-- already holds earlier free-days steps for the backfill to write.
-- NEVER run this against Supabase: it creates roles and an auth stub.

\ir money-check.fixture.sql

ALTER TABLE public.tenants
    ADD COLUMN trial_ends_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.subscriptions
    ADD COLUMN pending_plan public.plan_tier,
    ADD COLUMN auto_renew boolean NOT NULL DEFAULT true,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.admin_activity_logs ADD COLUMN admin_label text;
-- As live: a ledger row's shop key takes KEY SHARE on the tenant row, which
-- is how a fee charge's ledger row meets a staff step holding that row.
ALTER TABLE public.wallet_transactions
    ADD CONSTRAINT wallet_transactions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- A free unlock starts the month's usage, as renewal does.
CREATE TABLE public.usage_tracking (
    tenant_id uuid NOT NULL,
    year integer NOT NULL,
    month integer NOT NULL,
    orders_count integer NOT NULL DEFAULT 0,
    orders_charged integer NOT NULL DEFAULT 0,
    last_updated_at timestamptz,
    PRIMARY KEY (tenant_id, year, month)
);

-- ---------------------------------------------------------------------------
-- Before the migration: earlier staff steps, for the backfill.
-- ---------------------------------------------------------------------------
INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, extra_member_price_iqd, whatsapp_message_price_iqd, whatsapp_marketing_price_iqd, trial_whatsapp_cap) VALUES
  ('starter', 9000, 55, NULL, 30, 80, 2),
  ('growth', 25000, 55, 5000, 30, 80, 2),
  ('internal', 0, 0, NULL, 0, 0, 2);

-- Staff member S (a real login) and B, a starter shop staff helped before.
INSERT INTO auth.users (id) VALUES ('e1000000-0000-4000-8000-000000000001');
INSERT INTO public.tenants (id, display_id, business_name, plan, status) VALUES
  ('f1000000-0000-4000-8000-000000000001', 201, 'B', 'starter', 'active');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES ('f1000000-0000-4000-8000-000000000001', 4000);
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at) VALUES
  ('f1000000-0000-4000-8000-000000000001', 'topup', 5000, 5000, 'seed', now() - interval '20 days'),
  ('f1000000-0000-4000-8000-000000000001', 'charge', -1000, 4000, 'seed-charge', now() - interval '5 days');

INSERT INTO public.admin_activity_logs (id, admin_user_id, actor_email, tenant_id, action, details, created_at) VALUES
  -- A trial extension by S: 7 days at the starter price.
  ('a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 's@fermi.test',
   'f1000000-0000-4000-8000-000000000001', 'extend_trial',
   jsonb_build_object('days', 7, 'reason', 'Owner was ill', 'new_trial_ends_at', now() + interval '5 days'),
   now() - interval '10 days'),
  -- A conversion to growth by a login that is gone: priced at growth, no staff on the row.
  ('a1000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-0000000000ff', NULL,
   'f1000000-0000-4000-8000-000000000001', 'convert_trial',
   jsonb_build_object('days', 30, 'reason', 'Signed up at the fair', 'plan', 'growth', 'current_period_end', now() + interval '22 days'),
   now() - interval '8 days'),
  -- Unreadable days, too many days, no end date: no gift row can be written.
  ('a1000000-0000-4000-8000-000000000003', NULL, NULL, 'f1000000-0000-4000-8000-000000000001', 'force_unlock',
   jsonb_build_object('days', 'abc', 'period_end', '2026-11-13 10:00+00'), '2026-11-10 10:00+00'),
  ('a1000000-0000-4000-8000-000000000004', NULL, NULL, 'f1000000-0000-4000-8000-000000000001', 'extend_subscription',
   jsonb_build_object('days', 400, 'current_period_end', '2027-12-15 10:00+00'), '2026-11-10 10:00+00'),
  ('a1000000-0000-4000-8000-000000000005', NULL, NULL, 'f1000000-0000-4000-8000-000000000001', 'extend_subscription',
   jsonb_build_object('days', 5), '2026-11-10 10:00+00'),
  -- Not a free-days step.
  ('a1000000-0000-4000-8000-000000000006', NULL, NULL, 'f1000000-0000-4000-8000-000000000001', 'add_lock_orders',
   jsonb_build_object('days', 5, 'orders', 50), now() - interval '9 days'),
  -- One more trial day, as the one step live had then.
  ('a1000000-0000-4000-8000-000000000007', NULL, 'x@fermi.test', 'f1000000-0000-4000-8000-000000000001', 'extend_trial',
   jsonb_build_object('days', 1, 'reason', 'One more day to set up', 'new_trial_ends_at', now() + interval '6 days'),
   now() - interval '9 days');

-- Staff, as live (information_schema 2026-11-29): convert trial and extend
-- subscription take the staff member's email from here (staff_actor_email,
-- 20261129213657, security week B-02) and refuse anyone else.
-- e1: super admin. e2: support staff. e3: a super admin who left the team.
CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);
INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email) VALUES
    ('e1000000-0000-4000-8000-000000000001', 'super_admin', true, 'Sara', 's@fermi.test'),
    ('e1000000-0000-4000-8000-000000000002', 'support_staff', true, 'Karrar', 'k@fermi.test'),
    ('e1000000-0000-4000-8000-000000000003', 'super_admin', false, 'Gone', 'g@fermi.test');
