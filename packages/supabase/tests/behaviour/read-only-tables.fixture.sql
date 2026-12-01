-- Throwaway Postgres 16 database for read-only-tables.test.sql: the 19 tables
-- that browsers may only read, as live leaves their access (row level
-- security on, one SELECT policy each, and Supabase's default privileges,
-- which give anon and authenticated everything on a new table). Columns are
-- only what the rules need; order_merge_log comes from its own migration
-- (20260909170000) so the archive index is built on the real table.
-- NEVER run this against Supabase: it creates roles.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

-- As Supabase: every table made from here on is granted in full to the API roles.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'service_role'::text $$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;

CREATE TABLE public.abandoned_carts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.abandoned_carts ENABLE ROW LEVEL SECURITY;
CREATE POLICY abandoned_carts_read ON public.abandoned_carts FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.access_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY access_requests_read ON public.access_requests FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.chat_message_edits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.chat_message_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_message_edits_read ON public.chat_message_edits FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.customer_points (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.customer_points ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_points_read ON public.customer_points FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.customer_points_ledger (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.customer_points_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_points_ledger_read ON public.customer_points_ledger FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.customer_trust_audit_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.customer_trust_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_trust_audit_log_read ON public.customer_trust_audit_log FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.inventory_ledger (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.inventory_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY inventory_ledger_read ON public.inventory_ledger FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.order_deletion_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.order_deletion_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_deletion_log_read ON public.order_deletion_log FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.order_split_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.order_split_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_split_log_read ON public.order_split_log FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.referral_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY referral_codes_read ON public.referral_codes FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.referrals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY referrals_read ON public.referrals FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.shipping_export_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.shipping_export_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY shipping_export_log_read ON public.shipping_export_log FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.store_config_experiment_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.store_config_experiment_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_config_experiment_events_read ON public.store_config_experiment_events FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.store_performance_audits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.store_performance_audits ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_performance_audits_read ON public.store_performance_audits FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.store_visual_baselines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.store_visual_baselines ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_visual_baselines_read ON public.store_visual_baselines FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.storefront_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.storefront_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY storefront_events_read ON public.storefront_events FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.team_invites (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.team_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_invites_read ON public.team_invites FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE TABLE public.telegram_pending_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
ALTER TABLE public.telegram_pending_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY telegram_pending_orders_read ON public.telegram_pending_orders FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
