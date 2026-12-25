-- The tables of the after-sale tests plus the columns refunds write.
-- LOCAL THROWAWAY POSTGRES ONLY.
\ir order-path-server.fixture.sql
ALTER TABLE public.products ADD COLUMN sell_unit text, ADD COLUMN unit_step numeric(4, 2);
ALTER TABLE public.after_sale_items ADD COLUMN received_at timestamptz;
