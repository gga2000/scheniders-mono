-- Throwaway Postgres database shaped like the live objects the step-up
-- migrations (20261129215356_auth_step_up.sql and
-- 20261129224752_auth_password_write_guard.sql) touch: auth.users with the
-- columns they read, auth.sessions, the auth server's role, and
-- passkey_challenges as it is live (constraints copied from the live
-- project, 2026-11-29).
-- NEVER run this against Supabase: it creates roles and an auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
    -- The auth server's own role: it owns auth.users and writes it.
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
-- The columns of the live auth.users that the step-up migrations read.
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email character varying(255),
    encrypted_password character varying(255),
    invited_at timestamptz,
    email_confirmed_at timestamptz,
    phone_confirmed_at timestamptz,
    confirmation_token character varying(255),
    confirmation_sent_at timestamptz,
    raw_app_meta_data jsonb,
    updated_at timestamptz
);
-- The auth server's sessions: the password guard checks at COMMIT that the
-- session a change was allowed for is still there.
CREATE TABLE auth.sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE
);
GRANT USAGE ON SCHEMA auth TO supabase_auth_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.users, auth.sessions TO supabase_auth_admin;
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
