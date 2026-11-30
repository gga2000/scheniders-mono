-- Throwaway Postgres 16 database with the tenants columns and the version
-- table that publish_store_config_v2 and seed_store_config_v2_draft read
-- and write (live types, 2026-11-29; the publish also writes the shop's
-- name and logo columns). auth.uid, auth.users and the
-- membership checks are stubs, set per test.
-- NEVER run this against Supabase: it creates an auth schema.

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email text,
    raw_user_meta_data jsonb
);

CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(p_tenant_id = nullif(current_setting('test.admin_of', true), '')::uuid, false)
$$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.admin_of', true), '')::uuid
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(p_tenant_id = nullif(current_setting('test.admin_of', true), '')::uuid, false)
$$;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    business_name text NOT NULL DEFAULT 'shop',
    branding jsonb NOT NULL DEFAULT '{"logo_url": null, "primary_color": "#3b82f6", "secondary_color": "#8b5cf6"}'::jsonb,
    store_config_v2 jsonb,
    store_config_v2_draft jsonb,
    config_version integer,
    store_config_rev bigint NOT NULL DEFAULT 0,
    updated_at timestamptz DEFAULT now()
);

CREATE TABLE public.store_config_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    label text,
    is_named boolean NOT NULL DEFAULT false,
    config jsonb NOT NULL,
    created_by uuid,
    author_name text,
    diff_summary jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
