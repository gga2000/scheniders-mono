-- =============================================================================
-- Fixture for chat-presence.test.sql: shops, members, a support look, and a
-- stand-in for Supabase Realtime's realtime.messages with the two shop
-- presence policies and the two order presence policies as they are live
-- (30 Nov, pg_policies) before 20261130031305 and 20261130031621.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles and the auth and
-- realtime schemas. run.sh loads it into a fresh database, then the migration
-- (chat-presence.migrations), the newest look functions and the test.
--
-- Columns are copied from the live tables (30 Nov). Tables carry only the
-- columns the policies and the functions read.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb
$$;
-- Sign-ins: a look reads only through the token of its own (F-02).
CREATE TABLE auth.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL
);

-- Realtime sets realtime.topic for the channel it checks, then reads or
-- writes realtime.messages as the user: a row seen is a join allowed, an
-- insert refused is a broadcast refused.
CREATE SCHEMA realtime;
GRANT USAGE ON SCHEMA realtime TO anon, authenticated, service_role;
CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('realtime.topic', true), '')::text
$$;
CREATE TABLE realtime.messages (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    topic text NOT NULL,
    extension text NOT NULL,
    payload jsonb,
    event text,
    private boolean DEFAULT false,
    inserted_at timestamp without time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (id, inserted_at)
);
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON realtime.messages TO authenticated;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    business_name text NOT NULL
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    is_active boolean DEFAULT true
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL,
    status text NOT NULL DEFAULT 'active'
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL
);

CREATE TABLE public.support_view_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    viewer_user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    ended_at timestamptz
);

-- The look functions come from the migrations (chat-presence.functions);
-- the policies below name get_user_tenant_ids, so it exists first.
CREATE FUNCTION public.support_view_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;

-- As live before 20261130031305 (20260621100000_chat_audit_hardening.sql).
CREATE POLICY chat_realtime_presence_read ON realtime.messages
    FOR SELECT TO authenticated
    USING (
        realtime.topic() LIKE 'chat:tenant:%:presence'
        AND substring(realtime.topic() from '^chat:tenant:([0-9a-fA-F-]{36}):presence$')::uuid IN (SELECT get_user_tenant_ids())
    );
CREATE POLICY chat_realtime_presence_write ON realtime.messages
    FOR INSERT TO authenticated
    WITH CHECK (
        realtime.topic() LIKE 'chat:tenant:%:presence'
        AND substring(realtime.topic() from '^chat:tenant:([0-9a-fA-F-]{36}):presence$')::uuid IN (SELECT get_user_tenant_ids())
    );

-- As live before 20261130031621 (20261107154945_realtime_order_presence_private.sql).
CREATE FUNCTION public.realtime_order_presence_allowed(p_topic text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.orders o
     WHERE o.id = (substring(p_topic FROM '^presence:([0-9a-fA-F-]{36})$'))::uuid
       AND o.tenant_id IN (SELECT public.get_user_tenant_ids())
  );
$function$;
REVOKE EXECUTE ON FUNCTION public.realtime_order_presence_allowed(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realtime_order_presence_allowed(text) TO authenticated;
CREATE POLICY order_presence_read ON realtime.messages
  FOR SELECT TO authenticated
  USING (realtime.topic() ~ '^presence:[0-9a-fA-F-]{36}$' AND public.realtime_order_presence_allowed(realtime.topic()));
CREATE POLICY order_presence_write ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (realtime.topic() ~ '^presence:[0-9a-fA-F-]{36}$' AND public.realtime_order_presence_allowed(realtime.topic()));
