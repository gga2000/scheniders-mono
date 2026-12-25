-- The order path's tables, with the staff role able to reach the catalogue.
-- LOCAL THROWAWAY POSTGRES ONLY.
\ir order-path-server.fixture.sql
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz, ADD COLUMN IF NOT EXISTS scheduled_date date;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, DELETE ON public.products, public.product_variants TO authenticated;
GRANT SELECT ON public.orders TO authenticated;
ALTER TABLE public.after_sale_items
    ADD COLUMN IF NOT EXISTS id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ADD COLUMN IF NOT EXISTS original_order_id uuid,
    ADD COLUMN IF NOT EXISTS original_line_index integer, ADD COLUMN IF NOT EXISTS expects_back boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS product_id uuid, ADD COLUMN IF NOT EXISTS variant_id uuid, ADD COLUMN IF NOT EXISTS name text,
    ADD COLUMN IF NOT EXISTS variant_name text, ADD COLUMN IF NOT EXISTS received_at timestamptz, ADD COLUMN IF NOT EXISTS received_by text,
    ADD COLUMN IF NOT EXISTS condition text, ADD COLUMN IF NOT EXISTS disposition text, ADD COLUMN IF NOT EXISTS inspected_note text;
CREATE FUNCTION public.order_was_delivered(_id uuid, _at timestamptz) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT _at IS NOT NULL $$;
