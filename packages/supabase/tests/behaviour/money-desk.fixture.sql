-- Throwaway Postgres 16 database for the staff money desk (q1-q6, n1, n2, r1:
-- 20261129230113_money_desk_receipts_and_needs_money): the topup database
-- (the billing-lock wallet and ledger with gift rows, receipts, staff, their
-- phones, the staff push settings, and stand-ins for pg_net and pg_cron).
-- money-desk.migrations loads the transfer migrations and the money desk
-- migration whole, so its tables, grants, trigger and schedule are the ones
-- under test.
-- NEVER run this against Supabase: it creates roles and an auth stub.

\ir topup.fixture.sql

-- Supabase grants every new table and function in public to the API roles;
-- the migration must take that back itself.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

-- As live: the admin app reads these with the service role.
GRANT SELECT ON public.tenants, public.wallet_transactions, public.wallet_topup_requests TO service_role;

-- Live since 20261116; the close names who closed the day by it.
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS display_name text;
