-- Throwaway Postgres 16 database shaped like the live objects run_payroll and
-- void_payroll touch. Columns copied from the live project
-- (information_schema, 2026-11-14); tables carry only what the functions read.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
-- support_view_tenant() checks the token's sign-in here (20261129211707); no look exists in this suite.
CREATE TABLE auth.sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    current_tenant_id uuid,
    is_active boolean DEFAULT true
);

CREATE TABLE public.tenant_members (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL,
    status text NOT NULL DEFAULT 'active',
    invited_at timestamptz NOT NULL DEFAULT '2026-01-01',
    joined_at timestamptz,
    PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE public.payroll_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    base_salary numeric NOT NULL DEFAULT 0,
    completed_orders_count integer NOT NULL DEFAULT 0,
    order_bonus numeric NOT NULL DEFAULT 0,
    performance_bonuses_total numeric NOT NULL DEFAULT 0,
    advances_deducted numeric NOT NULL DEFAULT 0,
    penalties_deducted numeric NOT NULL DEFAULT 0,
    absence_days integer NOT NULL DEFAULT 0,
    absence_deduction numeric NOT NULL DEFAULT 0,
    gross_salary numeric NOT NULL DEFAULT 0,
    net_salary numeric NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'paid',
    paid_at timestamptz,
    paid_by uuid,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    payment_method text DEFAULT 'cash',
    tenant_id uuid,
    amount_paid numeric,
    carried_in numeric NOT NULL DEFAULT 0
);

CREATE TABLE public.salary_advances (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL,
    amount numeric NOT NULL,
    reason text,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    payroll_id uuid,
    is_deducted boolean NOT NULL DEFAULT false,
    tenant_id uuid,
    carried_from_payroll_id uuid
);

CREATE TABLE public.salary_penalties (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL,
    amount numeric NOT NULL,
    reason text NOT NULL,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    payroll_id uuid,
    is_applied boolean NOT NULL DEFAULT false,
    tenant_id uuid
);

CREATE TABLE public.performance_bonuses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL,
    amount numeric NOT NULL,
    reason text,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    payroll_id uuid,
    is_applied boolean NOT NULL DEFAULT false,
    tenant_id uuid,
    carried_from_payroll_id uuid
);

-- get_user_tenant_ids() also reads live look-only support sessions
-- (20261116112543_support_view_as); none exist here.
CREATE TABLE public.support_view_sessions (
    viewer_user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    ended_at timestamptz
);

-- What payroll_order_facts and the order list of run_payroll read.
CREATE TABLE public.user_permissions (tenant_id uuid, user_id uuid, permission text, is_granted boolean);
CREATE TABLE public.role_permissions (role text, permission text);
INSERT INTO public.role_permissions VALUES ('viewer', 'system.financials.view');
CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TYPE public.refund_status AS ENUM ('none', 'pending', 'partially_refunded', 'refunded');
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'completed',
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    is_test boolean NOT NULL DEFAULT false,
    is_return boolean DEFAULT false,
    is_replacement boolean NOT NULL DEFAULT false,
    original_order_id uuid,
    take_kind text,
    refund_status public.refund_status NOT NULL DEFAULT 'none',
    till_session_id uuid,
    entered_by uuid
);
CREATE TABLE public.order_status_history (
    order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    from_status text,
    to_status text NOT NULL,
    changed_by text,
    changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.till_clock (tenant_id uuid, user_id uuid, clock_in timestamptz, clock_out timestamptz);

-- run_payroll as it was before the order list, for the migration to replace.
CREATE FUNCTION public.run_payroll(uuid, date, date, numeric, integer, numeric, integer, numeric, text, text, numeric)
RETURNS public.payroll_records LANGUAGE sql AS $$ SELECT NULL::public.payroll_records $$;

-- The shop's plan and unpaid lock: a paying Team shop unless a check says otherwise.
CREATE FUNCTION public.tenant_billing_lock(p_tenant_id uuid) RETURNS TABLE (reason text) LANGUAGE sql STABLE AS $$
    SELECT 'past_due' WHERE current_setting('test.locked', true) = 'yes'
$$;
CREATE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_key text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_key = 'payroll' AND coalesce(current_setting('test.plan', true), '') <> 'starter'
$$;
