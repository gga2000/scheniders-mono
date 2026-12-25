-- =============================================================================
-- Fixture for shop-window.test.sql: what the shop window's new parts read and
-- write (package 3, 16 Dec): shops, members and their logins, the wallet and
-- its ledger, the income view, receipts, support questions and messages, the
-- app's own logs, support tasks and calls, staff and the staff log.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates an auth schema and tables.
-- run.sh loads it into a fresh database, then the migrations and the test.
--
-- Column names, types, checks and indexes are copied from the live project
-- (information_schema and pg_constraint, 2026-12-16). Tables carry only the
-- columns the functions and the test use.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
-- Live: the service role may not read auth.users (the 14 Dec outage).
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email text,
    last_sign_in_at timestamptz
);
REVOKE ALL ON auth.users FROM service_role, anon, authenticated;
-- What admin_clear_other_sign_ins ends when the owner's login email moves.
CREATE TABLE auth.identities (user_id uuid NOT NULL, provider text NOT NULL);
CREATE TABLE auth.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL);
CREATE TABLE auth.one_time_tokens (user_id uuid NOT NULL, token_hash text NOT NULL);
CREATE TABLE public.user_passkeys (user_id uuid NOT NULL, credential_id text NOT NULL);
CREATE TABLE public.admin_push_subscriptions (admin_user_id uuid NOT NULL, endpoint text NOT NULL);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TYPE public.member_status AS ENUM ('active', 'invited', 'removed');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    display_id bigint,
    business_name text NOT NULL,
    status text NOT NULL DEFAULT 'active',
    plan text NOT NULL DEFAULT 'starter',
    contact_phone text,
    contact_email text,
    contact_phone_verified_at timestamptz,
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false,
    trial_ends_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    role text NOT NULL,
    invited_at timestamptz NOT NULL DEFAULT now(),
    joined_at timestamptz,
    status public.member_status NOT NULL DEFAULT 'active'
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    email varchar NOT NULL
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.support_viewer_users (
    user_id uuid PRIMARY KEY,
    admin_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants (id) ON DELETE CASCADE,
    balance_iqd numeric NOT NULL DEFAULT 0,
    total_charged_iqd numeric NOT NULL DEFAULT 0,
    total_topped_up_iqd numeric NOT NULL DEFAULT 0,
    updated_at timestamptz DEFAULT now()
);

CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    type text NOT NULL CHECK (type = ANY (ARRAY['topup', 'charge', 'refund', 'adjustment', 'gift'])),
    amount_iqd numeric NOT NULL,
    balance_after_iqd numeric NOT NULL,
    description text,
    reference_id text,
    payment_method text CHECK (payment_method = ANY (ARRAY['zain_cash', 'qi_card', 'bank_transfer', 'manual'])),
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- As live (pg_get_viewdef, 2026-12-16).
CREATE VIEW public.admin_income_facts AS
SELECT id, tenant_id, created_at,
       (created_at AT TIME ZONE 'Asia/Baghdad') AS created_local,
       (- amount_iqd) AS amount_iqd,
       CASE
           WHEN reference_id LIKE 'subscription:%' OR reference_id LIKE 'plan_change:%' OR reference_id LIKE 'addon:%' THEN 'subscription'
           WHEN reference_id LIKE 'delivered:%' THEN 'orders'
           WHEN reference_id LIKE 'whatsapp:%' THEN 'whatsapp'
           ELSE 'other'
       END AS kind
  FROM public.wallet_transactions wt
 WHERE type = ANY (ARRAY['charge', 'refund']);

CREATE TABLE public.wallet_topup_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    amount_iqd integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz
);

CREATE TABLE public.support_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    status text NOT NULL,
    waiting_since timestamptz,
    last_message_at timestamptz,
    last_message_preview text,
    last_sender_kind text
);

CREATE TABLE public.support_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id uuid,
    tenant_id uuid NOT NULL,
    sender_kind text NOT NULL,
    body text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid,
    action text NOT NULL,
    tenant_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.order_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    kind text NOT NULL,
    actor_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Support tasks and calls, with the live checks and indexes the call
-- migration (20261216030500) replaces.
CREATE TABLE public.support_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    kind text NOT NULL,
    due_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    done_at timestamptz,
    done_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    phone text CHECK (phone ~ '^07[0-9]{9}$'),
    requested_by_name text,
    topic text,
    CONSTRAINT support_tasks_kind_check CHECK (kind = ANY (ARRAY['welcome_call', 'store_check', 'first_order', 'trial_end', 'call_back'])),
    CONSTRAINT support_tasks_call_back_has_phone CHECK ((kind = 'call_back') = (phone IS NOT NULL)),
    CONSTRAINT support_tasks_topic_check CHECK (topic = 'setup'),
    CONSTRAINT support_tasks_topic_on_call_back CHECK (topic IS NULL OR kind = 'call_back')
);
-- What 20261224190000 hangs its trigger on; its own suite is shop-renewal.
CREATE TABLE public.subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, auto_renew boolean NOT NULL DEFAULT true);
CREATE UNIQUE INDEX support_tasks_one_kind ON public.support_tasks USING btree (tenant_id, kind) WHERE kind <> 'call_back';
CREATE UNIQUE INDEX support_tasks_one_open_call_back ON public.support_tasks USING btree (tenant_id) WHERE kind = 'call_back' AND done_at IS NULL;

CREATE TABLE public.support_calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    task_id uuid REFERENCES public.support_tasks (id) ON DELETE SET NULL,
    admin_id uuid NOT NULL,
    admin_name text NOT NULL CHECK (char_length(admin_name) BETWEEN 1 AND 120),
    outcome text NOT NULL CHECK (outcome = ANY (ARRAY['done', 'no_answer', 'later'])),
    note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.support_shop_owners (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE CASCADE,
    admin_id uuid NOT NULL,
    assigned_at timestamptz NOT NULL DEFAULT now(),
    assigned_by uuid
);

CREATE TABLE public.support_staff_requests (
    request_id uuid PRIMARY KEY,
    step text NOT NULL,
    admin_id uuid,
    result jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    target_id uuid
);

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    admin_label text,
    actor_email text,
    tenant_id uuid,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- As live: the service role holds every public table.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- 20261224190000 is loaded whole: check bodies only when they run.
DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET check_function_bodies = off', current_database()); END $$;
