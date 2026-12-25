-- An order added to a supplier's open draft now updates the draft itself too.
-- Only its lines were added: the arrival day, the supplier's phone and the note
-- typed with the new order were dropped, so a draft made in October and sent
-- today read weeks late the moment it left. Same function as in
-- 20261103193946_po_latest_price_and_public_categories.sql, plus the ELSE
-- branch. create_purchase_order_once calls it and stays as it is.
CREATE OR REPLACE FUNCTION public.create_purchase_order(p_tenant_id uuid, p_supplier_name text, p_items jsonb, p_expected_date date DEFAULT NULL::date, p_notes text DEFAULT NULL::text, p_supplier_contact text DEFAULT NULL::text, p_supplier_email text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, po_number text, total_cost numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_year   text := to_char(now() AT TIME ZONE 'Asia/Baghdad', 'YYYY');
    v_seq    integer;
    v_number text;
    v_id     uuid;
    v_total  numeric;
    v_count  integer;
BEGIN
    IF NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'not allowed to create purchase orders' USING ERRCODE = '42501';
    END IF;
    -- Receiving re-averages product cost with the PO's prices, so only people
    -- who may set cost may write a PO.
    IF NOT public.can_see_product_cost(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to set costs' USING ERRCODE = '42501';
    END IF;
    IF coalesce(btrim(p_supplier_name), '') = '' THEN
        RAISE EXCEPTION 'supplier name is required' USING ERRCODE = '22023';
    END IF;
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'a purchase order needs at least one line' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM jsonb_to_recordset(p_items) AS l(
              product_id uuid, variant_id uuid, quantity_ordered integer, unit_cost numeric
          )
         WHERE l.product_id IS NULL
            OR l.quantity_ordered IS NULL OR l.quantity_ordered <= 0
            OR l.unit_cost IS NULL OR l.unit_cost <= 0 OR l.unit_cost <> trunc(l.unit_cost)
    ) THEN
        RAISE EXCEPTION 'every line needs a product, a quantity above zero and a whole-number cost above zero' USING ERRCODE = '22023';
    END IF;

    -- Every product must belong to this store (the insert policy only checks the PO).
    SELECT count(*) INTO v_count
      FROM jsonb_to_recordset(p_items) AS l(product_id uuid)
      JOIN public.products p ON p.id = l.product_id AND p.tenant_id = p_tenant_id;
    IF v_count <> jsonb_array_length(p_items) THEN
        RAISE EXCEPTION 'a line points at a product that is not in this store' USING ERRCODE = '22023';
    END IF;

    -- A variant, when given, must belong to the line's product in this store: a
    -- foreign variant would make the PO impossible to receive.
    IF EXISTS (
        SELECT 1
          FROM jsonb_to_recordset(p_items) AS l(product_id uuid, variant_id uuid)
         WHERE l.variant_id IS NOT NULL
           AND NOT EXISTS (
               SELECT 1 FROM public.product_variants v
                WHERE v.id = l.variant_id AND v.product_id = l.product_id AND v.tenant_id = p_tenant_id
           )
    ) THEN
        RAISE EXCEPTION 'a line points at a variant that does not belong to its product' USING ERRCODE = '22023';
    END IF;

    -- Serialise PO writes per store: numbering, and the one-draft-per-supplier check.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant_id::text || ':purchase_order', 0));

    SELECT po.id, po.po_number INTO v_id, v_number
      FROM public.purchase_orders po
     WHERE po.tenant_id = p_tenant_id
       AND po.status = 'draft'
       AND lower(btrim(po.supplier_name)) = lower(btrim(p_supplier_name))
     FOR UPDATE;

    IF v_id IS NULL THEN
        SELECT coalesce(max(((regexp_match(po.po_number, '^PO-' || v_year || '-(\d+)$'))[1])::integer), 0) + 1
          INTO v_seq
          FROM public.purchase_orders po
         WHERE po.tenant_id = p_tenant_id;
        v_number := 'PO-' || v_year || '-' || lpad(v_seq::text, 3, '0');

        INSERT INTO public.purchase_orders (
            tenant_id, po_number, supplier_name, supplier_contact, supplier_email,
            status, total_cost, notes, expected_date, created_by
        )
        VALUES (
            p_tenant_id, v_number, btrim(p_supplier_name), p_supplier_contact, p_supplier_email,
            'draft', 0, p_notes, p_expected_date, auth.uid()::text
        )
        RETURNING purchase_orders.id INTO v_id;
    ELSE
        -- What this order says about the whole draft: the day it comes, where
        -- the supplier answers, and one more note. What it leaves out stays.
        UPDATE public.purchase_orders po
           SET expected_date    = coalesce(p_expected_date, po.expected_date),
               supplier_contact = coalesce(nullif(btrim(p_supplier_contact), ''), po.supplier_contact),
               supplier_email   = coalesce(nullif(btrim(p_supplier_email), ''), po.supplier_email),
               notes = CASE
                           WHEN coalesce(btrim(p_notes), '') = '' THEN po.notes
                           WHEN coalesce(btrim(po.notes), '') = '' THEN btrim(p_notes)
                           WHEN btrim(p_notes) = ANY (string_to_array(po.notes, chr(10))) THEN po.notes
                           ELSE po.notes || chr(10) || btrim(p_notes)
                       END
         WHERE po.id = v_id;
    END IF;

    -- The same product (and variant) twice adds up on one line, in the request
    -- and against what the draft already lists; the latest price wins.
    WITH incoming AS (
        SELECT l.product_id, l.variant_id, sum(l.quantity_ordered)::integer AS qty, max(l.unit_cost) AS unit_cost
          FROM jsonb_to_recordset(p_items) AS l(
                   product_id uuid, variant_id uuid, quantity_ordered integer, unit_cost numeric
               )
         GROUP BY l.product_id, l.variant_id
    ), bumped AS (
        UPDATE public.purchase_order_items i
           SET quantity_ordered = i.quantity_ordered + inc.qty,
               unit_cost = inc.unit_cost
          FROM incoming inc
         WHERE i.po_id = v_id
           AND i.product_id = inc.product_id
           AND i.variant_id IS NOT DISTINCT FROM inc.variant_id
        RETURNING inc.product_id, inc.variant_id
    )
    INSERT INTO public.purchase_order_items (
        po_id, product_id, variant_id, product_name, variant_name, sku,
        quantity_ordered, unit_cost
    )
    SELECT v_id, inc.product_id, inc.variant_id, p.name, v.name, coalesce(v.sku, p.sku),
           inc.qty, inc.unit_cost
      FROM incoming inc
      JOIN public.products p ON p.id = inc.product_id
      LEFT JOIN public.product_variants v ON v.id = inc.variant_id AND v.product_id = inc.product_id
     WHERE NOT EXISTS (
         SELECT 1 FROM bumped b
          WHERE b.product_id = inc.product_id AND b.variant_id IS NOT DISTINCT FROM inc.variant_id
     );

    SELECT coalesce(sum(i.quantity_ordered * i.unit_cost), 0) INTO v_total
      FROM public.purchase_order_items i
     WHERE i.po_id = v_id;
    UPDATE public.purchase_orders po SET total_cost = v_total WHERE po.id = v_id;

    RETURN QUERY SELECT v_id, v_number, v_total;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_purchase_order(uuid, text, jsonb, date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_purchase_order(uuid, text, jsonb, date, text, text, text) TO authenticated;
