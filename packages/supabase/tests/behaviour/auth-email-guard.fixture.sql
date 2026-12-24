-- Throwaway Postgres database shaped like the live objects
-- 20261129215356_auth_step_up.sql and
-- 20261129224828_auth_email_identity_guard.sql touch: auth.users with the
-- columns they read (email, phone), auth.identities with its generated email column (as
-- live, 2026-11-29), auth.sessions and auth.refresh_tokens (for
-- 20261129215420), the auth server's role, and passkey_challenges as live.
-- NEVER run this against Supabase: it creates roles and an auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email character varying(255),
    phone text,
    encrypted_password character varying(255),
    invited_at timestamptz,
    email_confirmed_at timestamptz,
    phone_confirmed_at timestamptz,
    deleted_at timestamptz
);
CREATE TABLE auth.identities (
    provider_id text NOT NULL,
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    identity_data jsonb NOT NULL,
    provider text NOT NULL,
    last_sign_in_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz,
    email text GENERATED ALWAYS AS (lower((identity_data ->> 'email'::text))) STORED,
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    UNIQUE (provider_id, provider)
);
-- Sessions and their refresh tokens, which go with them (ON DELETE CASCADE, as live).
CREATE TABLE auth.sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE
);
CREATE TABLE auth.refresh_tokens (
    id bigserial PRIMARY KEY,
    token character varying(255),
    user_id character varying(255),
    session_id uuid REFERENCES auth.sessions (id) ON DELETE CASCADE
);
-- Mailed sign-in and reset links not used yet, and staff phone alerts
-- (admin_clear_other_sign_ins, 20261224145058), as live.
CREATE TABLE auth.one_time_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    token_hash text NOT NULL
);
CREATE TABLE public.admin_push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    endpoint text NOT NULL UNIQUE
);
GRANT USAGE ON SCHEMA auth TO supabase_auth_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.users, auth.identities, auth.sessions, auth.refresh_tokens TO supabase_auth_admin;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TABLE public.passkey_challenges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge text NOT NULL,
    purpose text NOT NULL,
    user_id uuid REFERENCES auth.users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
    CONSTRAINT passkey_challenges_purpose_check CHECK (purpose = ANY (ARRAY['register'::text, 'signin'::text])),
    CONSTRAINT passkey_challenges_register_has_user CHECK (purpose <> 'register' OR user_id IS NOT NULL)
);
ALTER TABLE public.passkey_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.passkey_challenges FROM anon, authenticated;
GRANT ALL ON public.passkey_challenges TO service_role;

-- The columns of the live user_passkeys that 20261129215420 deletes by.
CREATE TABLE public.user_passkeys (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    credential_id text NOT NULL UNIQUE
);
ALTER TABLE public.user_passkeys ENABLE ROW LEVEL SECURITY;
