-- Throwaway Postgres database shaped like the live objects the step-up
-- migration (20261129190400_auth_step_up.sql) touches: auth.users with its
-- encrypted_password, and passkey_challenges as it is live (constraints
-- copied from the live project, 2026-11-29).
-- NEVER run this against Supabase: it creates roles and an auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    encrypted_password character varying(255)
);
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
