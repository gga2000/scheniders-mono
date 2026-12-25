-- The order path's tables, with the staff role able to reach the catalogue.
-- LOCAL THROWAWAY POSTGRES ONLY.
\ir order-path-server.fixture.sql
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz, ADD COLUMN IF NOT EXISTS scheduled_date date;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, DELETE ON public.products, public.product_variants TO authenticated;
GRANT SELECT ON public.orders TO authenticated;
