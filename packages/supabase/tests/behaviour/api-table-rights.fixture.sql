-- =============================================================================
-- Fixture for api-table-rights.test.sql: public tables, a view and a
-- materialized view with the API roles' rights as live (30 Nov) before
-- 20261130031600, and a copy of those rights to compare with after it.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles and changes default
-- privileges. run.sh loads it into a fresh database, then the migration
-- (api-table-rights.migrations) and the test.
--
-- As live: postgres owns every public relation, and its default privileges
-- hand every new public table to anon, authenticated and service_role with
-- every right (arwdDxtm). Some tables were narrowed since, by table or by
-- column; those shapes are here too.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL ON TABLES TO anon, authenticated, service_role;

-- Every right, from the defaults.
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    note text
);
CREATE TABLE public.wallet (
    tenant_id uuid PRIMARY KEY,
    balance_iqd numeric NOT NULL DEFAULT 0
);
-- Read only for the browser.
CREATE TABLE public.industries (
    id integer PRIMARY KEY,
    name text NOT NULL
);
REVOKE INSERT, UPDATE, DELETE ON public.industries FROM anon, authenticated;
-- No right at all for the browser (#1737's shape).
CREATE TABLE public.admin_notes (
    id integer PRIMARY KEY,
    body text
);
REVOKE ALL ON public.admin_notes FROM anon, authenticated;
-- Column rights: the shop reads its requests and writes only these columns.
CREATE TABLE public.wallet_topup_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    amount_iqd integer NOT NULL,
    credited_iqd integer
);
REVOKE ALL ON public.wallet_topup_requests FROM anon, authenticated;
GRANT SELECT ON public.wallet_topup_requests TO authenticated;
GRANT INSERT (tenant_id, amount_iqd) ON public.wallet_topup_requests TO authenticated;
GRANT UPDATE (amount_iqd) ON public.wallet_topup_requests TO authenticated;
-- A view and a materialized view, from the same defaults.
CREATE VIEW public.order_counts AS
    SELECT tenant_id, count(*) AS orders FROM public.orders GROUP BY tenant_id;
CREATE MATERIALIZED VIEW public.wallet_totals AS
    SELECT sum(balance_iqd) AS total FROM public.wallet;

-- Not public: left as it is.
CREATE SCHEMA other;
GRANT USAGE ON SCHEMA other TO anon, authenticated;
CREATE TABLE other.thing (id integer);
GRANT ALL ON other.thing TO anon, authenticated;

-- The rights before the migration, by relation, role and right.
CREATE SCHEMA tt;
CREATE TABLE tt.rights_before AS
SELECT c.relname::text AS rel, g.rolname::text AS grantee, x.privilege_type, x.is_grantable
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL aclexplode(c.relacl) x
  JOIN pg_roles g ON g.oid = x.grantee
 WHERE n.nspname IN ('public', 'other') AND c.relkind IN ('r', 'v', 'm');
CREATE TABLE tt.column_rights_before AS
SELECT c.relname::text AS rel, a.attname::text AS col, g.rolname::text AS grantee, x.privilege_type
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL aclexplode(a.attacl) x
  JOIN pg_roles g ON g.oid = x.grantee
 WHERE n.nspname = 'public' AND a.attacl IS NOT NULL;
