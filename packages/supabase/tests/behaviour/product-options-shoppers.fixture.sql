-- product_options as live before the migration: row security on, and only the
-- shop's own members may read. products and tenants carry what its rule asks.
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended');
CREATE TABLE public.tenants (id uuid PRIMARY KEY, status public.tenant_status NOT NULL);
CREATE TABLE public.products (
  id integer PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  is_visible boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  is_supply boolean
);
CREATE TABLE public.product_options (
  product_id integer NOT NULL REFERENCES public.products (id),
  tenant_id uuid,
  name text NOT NULL,
  values_metadata jsonb
);
ALTER TABLE public.product_options ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS
  $$ SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
CREATE POLICY tenant_isolation_select ON public.product_options FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;

INSERT INTO public.tenants VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'trial'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'suspended');
INSERT INTO public.products VALUES
  (1, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true, false, NULL),
  (2, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true, false, false),
  (3, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', false, false, false),
  (4, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true, true, false),
  (5, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true, false, true),
  (6, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', true, false, false),
  (7, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true, false, false);
INSERT INTO public.product_options
  SELECT id, tenant_id, 'اللون', '[{"label": "كريمي", "hex": "#efe2c6"}]' FROM public.products WHERE id < 7;
-- A row that names another shop than its product's.
INSERT INTO public.product_options VALUES (7, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'اللون', NULL);
