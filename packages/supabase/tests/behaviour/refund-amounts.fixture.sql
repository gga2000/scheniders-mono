-- Fixture for refund-amounts.test.sql: the columns orders_after_sale_amount_guard
-- reads, as live (2026-12-24). NEVER run this against Supabase.
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role') $$;

CREATE TABLE public.orders (
    id int PRIMARY KEY,
    tenant_id int NOT NULL DEFAULT 1,
    price numeric,
    delivery_fee numeric DEFAULT 0,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    original_order_id int
);
CREATE TABLE public.after_sale_items (order_id int, tenant_id int, direction text, amount integer);
