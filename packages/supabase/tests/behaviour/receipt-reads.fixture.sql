-- Throwaway Postgres 16 database for the receipt that reads itself
-- (20261224190200): the money desk's database.
-- NEVER run this against Supabase: it creates roles and an auth stub.

\ir money-desk.fixture.sql
