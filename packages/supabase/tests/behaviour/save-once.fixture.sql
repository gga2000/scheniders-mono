-- The two real create functions are stand-ins that count their runs: this
-- suite is about the *_once wrappers around them.
-- As on live, where Supabase lets the server run every new public function.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;
CREATE TABLE public.tenants (id uuid PRIMARY KEY);
INSERT INTO public.tenants VALUES ('a0000000-0000-4000-8000-000000000001'), ('a0000000-0000-4000-8000-000000000002');
CREATE TABLE public.runs (n serial PRIMARY KEY, kind text NOT NULL, tenant_id uuid NOT NULL);
CREATE TABLE public.allowed (permission text NOT NULL, tenant_id uuid NOT NULL);
INSERT INTO public.allowed VALUES
    ('products.edit', 'a0000000-0000-4000-8000-000000000001'), ('cost', 'a0000000-0000-4000-8000-000000000001'),
    ('products.edit', 'a0000000-0000-4000-8000-000000000002'), ('cost', 'a0000000-0000-4000-8000-000000000002');

CREATE FUNCTION public.has_tenant_permission(t uuid, p text) RETURNS boolean LANGUAGE sql AS
$$ SELECT EXISTS (SELECT 1 FROM public.allowed a WHERE a.tenant_id = t AND a.permission = p) $$;
CREATE FUNCTION public.can_see_product_cost(t uuid) RETURNS boolean LANGUAGE sql AS
$$ SELECT EXISTS (SELECT 1 FROM public.allowed a WHERE a.tenant_id = t AND a.permission = 'cost') $$;

CREATE FUNCTION public.create_purchase_order(p_tenant_id uuid, p_supplier_name text, p_items jsonb, p_expected_date date DEFAULT NULL, p_notes text DEFAULT NULL, p_supplier_contact text DEFAULT NULL, p_supplier_email text DEFAULT NULL)
RETURNS TABLE(id uuid, po_number text, total_cost numeric) LANGUAGE plpgsql AS $$
DECLARE v integer;
BEGIN
    IF p_supplier_name = 'refused' THEN RAISE EXCEPTION 'refused' USING ERRCODE = '22023'; END IF;
    INSERT INTO public.runs (kind, tenant_id) VALUES ('po', p_tenant_id) RETURNING n INTO v;
    RETURN QUERY SELECT gen_random_uuid(), 'PO-' || v, 100.5;
END $$;
CREATE FUNCTION public.create_after_sale_order(_tenant_id uuid, _original_order_id uuid, _kind text, _lines jsonb, _out_lines jsonb DEFAULT '[]', _fee_kept integer DEFAULT NULL, _charge_fee boolean DEFAULT true, _reason text DEFAULT NULL, _notes text DEFAULT NULL, _changed_by_name text DEFAULT NULL, _reason_id uuid DEFAULT NULL, _set_amount integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v integer;
BEGIN
    INSERT INTO public.runs (kind, tenant_id) VALUES (_kind, _tenant_id) RETURNING n INTO v;
    RETURN jsonb_build_object('id', gen_random_uuid(), 'order_id', 'RTN-' || v, 'phone', '0770', 'amount', _set_amount);
END $$;
