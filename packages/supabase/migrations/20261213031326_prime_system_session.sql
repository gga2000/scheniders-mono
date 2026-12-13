-- The Prime token every platform server instance shares.
-- Prime keeps one live token per system account: every sign-in ends the one
-- before it. Each instance used to sign in for itself, so instances kept
-- ending each other's token (about 150 sign-ins and 100 refused calls a day;
-- SCHENIDERS-37). Now an instance takes the token saved here and signs in
-- only when it is missing, expiring, or refused.
-- RLS on with no policies: only the service role (the platform server) reads
-- or writes it. The row is keyed by a hash of the Prime host and system code.

CREATE TABLE IF NOT EXISTS public.prime_system_session (
  account_key text PRIMARY KEY CHECK (account_key ~ '^[0-9a-f]{64}$'),
  access_token text NOT NULL CHECK (length(access_token) BETWEEN 20 AND 8192),
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.prime_system_session ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prime_system_session FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.prime_system_session TO service_role;

-- Saves the token a sign-in just got. Two instances that sign in at the same
-- moment both save; the token that expires later (the later sign-in, the one
-- Prime still honours) wins whatever order the saves land in.
CREATE OR REPLACE FUNCTION public.save_prime_system_session(_account_key text, _access_token text, _expires_at timestamptz)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  INSERT INTO public.prime_system_session AS s (account_key, access_token, expires_at, updated_at)
  VALUES (_account_key, _access_token, _expires_at, now())
  ON CONFLICT (account_key) DO UPDATE
    SET access_token = excluded.access_token,
        expires_at = excluded.expires_at,
        updated_at = now()
    WHERE s.expires_at <= excluded.expires_at;
$$;

REVOKE ALL ON FUNCTION public.save_prime_system_session(text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_prime_system_session(text, text, timestamptz) TO service_role;
