-- Fixture for shopper-finding.test.sql: only what 20261225073756 reads, shaped
-- like live (24 Dec 2026).
-- NEVER run this against Supabase: run.sh loads it into a throwaway database.
CREATE TABLE public.tenants (id uuid PRIMARY KEY, status text DEFAULT 'active');
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid REFERENCES public.tenants ON DELETE CASCADE, name text);
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, type text, category text, audience text,
    actor_name text, entity_type text, entity_id uuid, entity_label text, payload jsonb, group_key text);
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.tenants, public.products TO anon, authenticated;

-- The signed-in person's shop and right, set by the test.
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.shop', true), '')::uuid $$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id::text = current_setting('test.shop', true)
       AND p_permission = current_setting('test.right', true) $$;

-- As live (20261107152520).
CREATE FUNCTION public.enforce_parent_same_tenant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_ref text := to_jsonb(NEW) ->> TG_ARGV[0];
    v_parent uuid;
BEGIN
    IF v_ref IS NULL THEN RETURN NEW; END IF;
    EXECUTE format('SELECT tenant_id FROM public.%I WHERE %I = $1::%s', TG_ARGV[1], TG_ARGV[2], TG_ARGV[3])
        INTO v_parent USING v_ref;
    IF NEW.tenant_id IS NULL THEN
        NEW.tenant_id := v_parent;
    ELSIF v_parent IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'linked record belongs to another store' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END $$;
