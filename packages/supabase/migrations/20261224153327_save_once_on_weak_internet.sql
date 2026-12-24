-- Saves that are safe to send twice (weak internet, 24 Dec 2026).
--
-- On a bad line a save can land while its answer is lost, and staff press the
-- button again. Two saves then doubled: "add to the supplier's draft" added
-- the quantities a second time, and a refund or replacement of part of a line
-- could make a second order. Each now has a *_once form that takes the
-- request's own id: a repeat returns what the first one made.
--
-- write_requests holds one row per finished request. Only these functions and
-- the server read it: RLS is on with no policy, and the browser roles have no
-- rights on it. Rows older than 30 days go when the same shop saves again.

CREATE TABLE public.write_requests (
    tenant_id  uuid        NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    request_id uuid        NOT NULL,
    kind       text        NOT NULL,
    result     jsonb       NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, kind, request_id)
);
ALTER TABLE public.write_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.write_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.write_requests TO service_role;
COMMENT ON TABLE public.write_requests IS
    'Finished saves by their request id, so a save sent twice on a weak line is made once. Written only by the *_once functions.';

CREATE FUNCTION public.create_purchase_order_once(
    p_request_id uuid,
    p_tenant_id uuid,
    p_supplier_name text,
    p_items jsonb,
    p_expected_date date DEFAULT NULL::date,
    p_notes text DEFAULT NULL::text,
    p_supplier_contact text DEFAULT NULL::text,
    p_supplier_email text DEFAULT NULL::text
)
 RETURNS TABLE(id uuid, po_number text, total_cost numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_result jsonb;
BEGIN
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'a request id is required' USING ERRCODE = '22023';
    END IF;
    -- The same two rules as create_purchase_order, checked before a repeat is
    -- answered from the stored result.
    IF NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'not allowed to create purchase orders' USING ERRCODE = '42501';
    END IF;
    IF NOT public.can_see_product_cost(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to set costs' USING ERRCODE = '42501';
    END IF;

    -- A repeat sent while the first is still running waits for it here.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant_id::text || ':write:' || p_request_id::text, 0));
    SELECT w.result INTO v_result
      FROM public.write_requests w
     WHERE w.tenant_id = p_tenant_id AND w.request_id = p_request_id AND w.kind = 'purchase_order';

    IF v_result IS NULL THEN
        SELECT to_jsonb(c) INTO v_result
          FROM public.create_purchase_order(
                   p_tenant_id, p_supplier_name, p_items, p_expected_date, p_notes, p_supplier_contact, p_supplier_email
               ) c;
        DELETE FROM public.write_requests w
         WHERE w.tenant_id = p_tenant_id AND w.created_at < now() - interval '30 days';
        INSERT INTO public.write_requests (tenant_id, request_id, kind, result)
        VALUES (p_tenant_id, p_request_id, 'purchase_order', v_result);
    END IF;

    RETURN QUERY SELECT (v_result->>'id')::uuid, v_result->>'po_number', (v_result->>'total_cost')::numeric;
END
$function$;
REVOKE ALL ON FUNCTION public.create_purchase_order_once(uuid, uuid, text, jsonb, date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_purchase_order_once(uuid, uuid, text, jsonb, date, text, text, text) TO authenticated;

CREATE FUNCTION public.create_after_sale_order_once(
    _request_id uuid,
    _tenant_id uuid,
    _original_order_id uuid,
    _kind text,
    _lines jsonb,
    _out_lines jsonb DEFAULT '[]'::jsonb,
    _fee_kept integer DEFAULT NULL::integer,
    _charge_fee boolean DEFAULT true,
    _reason text DEFAULT NULL::text,
    _notes text DEFAULT NULL::text,
    _changed_by_name text DEFAULT NULL::text,
    _reason_id uuid DEFAULT NULL::uuid,
    _set_amount integer DEFAULT NULL::integer
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_result jsonb;
    v_order  jsonb;
BEGIN
    IF _request_id IS NULL THEN
        RAISE EXCEPTION 'a request id is required' USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(_tenant_id::text || ':write:' || _request_id::text, 0));
    SELECT w.result INTO v_result
      FROM public.write_requests w
     WHERE w.tenant_id = _tenant_id AND w.request_id = _request_id AND w.kind = 'after_sale_order';

    IF v_result IS NULL THEN
        v_order := public.create_after_sale_order(
            _tenant_id, _original_order_id, _kind, _lines, _out_lines, _fee_kept, _charge_fee,
            _reason, _notes, _changed_by_name, _reason_id, _set_amount
        );
        -- Only what the app reads back: no customer details are kept here.
        v_result := jsonb_build_object('id', v_order->'id', 'order_id', v_order->'order_id');
        DELETE FROM public.write_requests w
         WHERE w.tenant_id = _tenant_id AND w.created_at < now() - interval '30 days';
        INSERT INTO public.write_requests (tenant_id, request_id, kind, result)
        VALUES (_tenant_id, _request_id, 'after_sale_order', v_result);
    END IF;

    RETURN v_result;
END
$function$;
REVOKE ALL ON FUNCTION public.create_after_sale_order_once(uuid,uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_after_sale_order_once(uuid,uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid,integer) TO service_role;
