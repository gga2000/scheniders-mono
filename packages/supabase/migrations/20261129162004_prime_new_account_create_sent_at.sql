-- Security audit 29 Nov 2026 (C-03): a store asking for a NEW Prime account
-- with a login that already exists at Prime (someone else's) was linked to
-- that account, because "already listed" and "login taken" were read as
-- "our own earlier try made it". create_sent_at marks when the cron sent the
-- create call; only then can a listed login be ours. Server-only: no grant to
-- anon or authenticated (the table's grants are per column).

ALTER TABLE public.prime_link_requests
    ADD COLUMN IF NOT EXISTS create_sent_at timestamptz;

COMMENT ON COLUMN public.prime_link_requests.create_sent_at IS
    'When the prime-sync cron sent the create-merchant call for this new-account request; null until then, reset when the store changes the request.';
