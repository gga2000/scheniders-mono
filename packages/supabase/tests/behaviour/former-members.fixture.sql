-- Fixture for former-members.test.sql: only the columns the functions and
-- triggers of 20261224144117 read, shaped like live (24 Dec 2026).
-- NEVER run this against Supabase: run.sh loads it into a throwaway database.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid);

CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, is_active boolean DEFAULT true);
CREATE TABLE public.tenant_members (
    tenant_id uuid, user_id uuid, role text DEFAULT 'employee', status text DEFAULT 'active');
CREATE TABLE public.support_view_sessions (
    tenant_id uuid, viewer_user_id uuid, started_at timestamptz, ended_at timestamptz, expires_at timestamptz);
CREATE TABLE public.chat_conversations (id uuid PRIMARY KEY, tenant_id uuid, kind text);
CREATE TABLE public.chat_members (
    conversation_id uuid REFERENCES public.chat_conversations ON DELETE CASCADE,
    user_id uuid, role text, last_read_at timestamptz);

CREATE TABLE public.categories (id uuid PRIMARY KEY, tenant_id uuid);
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid, box_category_id uuid);
CREATE TABLE public.booking_staff (id uuid PRIMARY KEY, tenant_id uuid);
CREATE TABLE public.bookings (id uuid PRIMARY KEY, tenant_id uuid, staff_id uuid);

-- The migration's SQL function names it; the real one is loaded afterwards.
CREATE FUNCTION public.chat_is_member(p_conversation_id uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
-- As live (20261107152520).
CREATE FUNCTION public.enforce_parent_same_tenant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_ref text := to_jsonb(NEW) ->> TG_ARGV[0];
    v_parent uuid;
BEGIN
    IF v_ref IS NULL THEN RETURN NEW; END IF;
    EXECUTE format('SELECT tenant_id FROM public.%I WHERE %I = $1::%s', TG_ARGV[1], TG_ARGV[2], TG_ARGV[3])
        INTO v_parent USING v_ref;
    IF NEW.tenant_id IS NULL THEN
        NEW.tenant_id := v_parent;
    ELSIF v_parent IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'linked record belongs to another store' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END $$;
