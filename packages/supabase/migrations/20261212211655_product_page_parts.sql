-- Product page parts: one list per shop that the owner edits (Ali, 12 Dec 2026:
-- "a hybrid of by product and one list, the shop owner can add and remove stuff
-- as he sees fit").
--
-- product_page_parts: the shop's list of what a product page holds, in order.
--   Four built-in parts read the product's own columns and tables (description,
--   feature_cards, product_attribute_values, product_variants); at most one row
--   each. Custom parts (text, list, table, fixed text) are added by the owner,
--   as many as he wants. Every part has a scope: category_ids NULL = every
--   product, else only products in those categories. Removing a part sets
--   removed_at, so its content stays and comes back with it.
--   A shop with no rows has the four built-ins for every product, as before,
--   so nothing changes for any shop until its owner edits the list.
--
-- products.part_values: one product's content for the custom parts, keyed by
--   part id. text = string, list = string[], table = string[][] (first row =
--   headings). A fixed-text part's text is the part's own body, the same on
--   every product.
--
-- product_attribute_defs.category_ids: the same scope for one spec field.
--
-- Row access follows product_attribute_defs: members read, products.edit
-- writes, the storefront reads the parts of an active store.

BEGIN;

CREATE TABLE IF NOT EXISTS public.product_page_parts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('description', 'cards', 'specs', 'choices', 'text', 'list', 'table', 'fixed')),
  name         text CHECK (name IS NULL OR char_length(btrim(name)) BETWEEN 1 AND 60),
  body         text CHECK (body IS NULL OR char_length(body) <= 2000),
  category_ids uuid[],
  position     smallint NOT NULL DEFAULT 0,
  removed_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  -- A part the owner adds is his own: it needs a name. Built-ins fall back to theirs.
  CONSTRAINT product_page_parts_custom_named CHECK (kind IN ('description', 'cards', 'specs', 'choices') OR name IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS product_page_parts_one_builtin
  ON public.product_page_parts (tenant_id, kind)
  WHERE kind IN ('description', 'cards', 'specs', 'choices');
CREATE INDEX IF NOT EXISTS product_page_parts_tenant_position
  ON public.product_page_parts (tenant_id, position);

DROP TRIGGER IF EXISTS trg_product_page_parts_updated_at ON public.product_page_parts;
CREATE TRIGGER trg_product_page_parts_updated_at
  BEFORE UPDATE ON public.product_page_parts
  FOR EACH ROW EXECUTE FUNCTION public.tg_product_attribute_defs_updated_at(); -- same body: updated_at := now()

ALTER TABLE public.product_page_parts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_select ON public.product_page_parts;
CREATE POLICY tenant_isolation_select ON public.product_page_parts
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY IF EXISTS product_page_parts_insert ON public.product_page_parts;
CREATE POLICY product_page_parts_insert ON public.product_page_parts
  FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS product_page_parts_update ON public.product_page_parts;
CREATE POLICY product_page_parts_update ON public.product_page_parts
  FOR UPDATE TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'products.edit'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS product_page_parts_delete ON public.product_page_parts;
CREATE POLICY product_page_parts_delete ON public.product_page_parts
  FOR DELETE TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS public_storefront_read ON public.product_page_parts;
CREATE POLICY public_storefront_read ON public.product_page_parts
  FOR SELECT TO anon, authenticated
  USING (tenant_id IN (SELECT id FROM public.tenants WHERE status IN ('trial', 'active')));

REVOKE ALL ON public.product_page_parts FROM anon;
GRANT SELECT ON public.product_page_parts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_page_parts TO authenticated;

-- One product's content for the custom parts.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS part_values jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_part_values_chk;
ALTER TABLE public.products ADD CONSTRAINT products_part_values_chk CHECK (
  jsonb_typeof(part_values) = 'object' AND pg_column_size(part_values) <= 32768
);
COMMENT ON COLUMN public.products.part_values IS
  'Content of the shop''s custom product page parts, keyed by product_page_parts.id: text = string, list = string[], table = string[][].';

GRANT SELECT (part_values) ON public.products TO anon, authenticated;
GRANT INSERT (part_values), UPDATE (part_values) ON public.products TO authenticated;

-- Which products a spec field belongs to. NULL = every product.
ALTER TABLE public.product_attribute_defs
  ADD COLUMN IF NOT EXISTS category_ids uuid[];
COMMENT ON COLUMN public.product_attribute_defs.category_ids IS
  'Categories whose products show this spec field; NULL = every product.';

COMMIT;
