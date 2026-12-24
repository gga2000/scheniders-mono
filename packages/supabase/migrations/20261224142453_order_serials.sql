-- Serial number per piece (many-item board, idea 20).
--
-- A shop that sells phones or electronics has to know which exact piece went
-- to which customer: a warranty claim or a return is about one piece, not one
-- product. The shop switches it on per product (products.track_serials); the
-- packing station and the order window then take one number per piece, and
-- order search and the returns desk find the order by it.
--
-- One row per piece in its own table, not a key on orders.items: packing must
-- not rewrite the order while someone edits it, and a lookup by number needs
-- an index. Nothing here blocks an order: a missing number is only missing.

ALTER TABLE public.products
    ADD COLUMN track_serials boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.track_serials IS
    'Every piece sold gets its serial number written on the order (order_serials). Pieces only, never a product sold by kg, metre or litre.';

GRANT SELECT (track_serials), INSERT (track_serials), UPDATE (track_serials) ON public.products TO authenticated;

-- How two spellings of one number are the same number: Arabic digits, letter
-- case, spaces and separators do not count. Mirrors serialKey in
-- apps/platform/lib/serials/serials.ts.
CREATE FUNCTION public.serial_fold(_serial text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO ''
AS $function$
    SELECT upper(regexp_replace(translate(_serial, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[[:space:]._:/-]', '', 'g'));
$function$;

REVOKE ALL ON FUNCTION public.serial_fold(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.serial_fold(text) TO authenticated, service_role;

CREATE TABLE public.order_serials (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    order_id    uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    -- The order line it belongs to, as orders.items names it. No foreign key,
    -- like orders.items: the number must outlive a deleted product.
    product_id  uuid NOT NULL,
    variant_id  uuid,
    serial      text NOT NULL CHECK (char_length(serial) BETWEEN 1 AND 64 AND serial = btrim(serial)),
    serial_key  text NOT NULL GENERATED ALWAYS AS (public.serial_fold(serial)) STORED CHECK (serial_key <> ''),
    added_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    added_at    timestamptz NOT NULL DEFAULT now(),
    -- One piece is in a parcel once. The same number on another order is
    -- allowed (it came back and was sold again); the app says so.
    CONSTRAINT order_serials_once_per_order UNIQUE (order_id, serial_key)
);

COMMENT ON TABLE public.order_serials IS
    'Serial numbers of the pieces that went out on an order, one row per piece, with who wrote it and when. Written at the packing station or in the order window.';

-- Search by number: whole, or its first characters.
CREATE INDEX order_serials_lookup_idx ON public.order_serials (tenant_id, serial_key text_pattern_ops);
CREATE INDEX order_serials_added_by_idx ON public.order_serials (added_by);

-- Who and when come from the session; the shop comes from the order, never
-- from the browser, so a row can never sit under another shop's order.
CREATE FUNCTION public.order_serials_stamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid;
BEGIN
    SELECT o.tenant_id INTO v_tenant FROM public.orders o WHERE o.id = NEW.order_id;
    IF v_tenant IS NULL OR v_tenant <> NEW.tenant_id THEN
        RAISE EXCEPTION 'order_serial_wrong_shop' USING ERRCODE = 'P0001';
    END IF;
    NEW.added_by := auth.uid();
    NEW.added_at := now();
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.order_serials_stamp() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER order_serials_stamp
    BEFORE INSERT ON public.order_serials
    FOR EACH ROW EXECUTE FUNCTION public.order_serials_stamp();

ALTER TABLE public.order_serials ENABLE ROW LEVEL SECURITY;

-- Whoever sees the shop's orders sees the numbers on them; whoever may edit
-- an order writes them. No update: a wrong number is taken off and added.
CREATE POLICY "order_serials_select" ON public.order_serials
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY "order_serials_insert" ON public.order_serials
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.edit'));
CREATE POLICY "order_serials_delete" ON public.order_serials
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.edit'));

REVOKE ALL ON public.order_serials FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.order_serials TO authenticated;
GRANT INSERT (tenant_id, order_id, product_id, variant_id, serial) ON public.order_serials TO authenticated;
GRANT ALL ON public.order_serials TO service_role;

-- Saves one line's numbers as a whole: what is not in the list goes, what is
-- new is added, what stays keeps who wrote it. Runs as the caller, so the
-- policies above decide. A number already on another line of the same order
-- is refused by order_serials_once_per_order.
CREATE FUNCTION public.save_order_serials(
    p_tenant_id uuid,
    p_order_id uuid,
    p_product_id uuid,
    p_variant_id uuid,
    p_serials text[]
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NOT public.has_tenant_permission(p_tenant_id, 'orders.edit')
       AND coalesce(auth.role(), '') <> 'service_role' THEN
        RAISE EXCEPTION 'not allowed to edit this shop''s orders' USING ERRCODE = '42501';
    END IF;
    IF p_serials IS NULL OR cardinality(p_serials) > 500 THEN
        RAISE EXCEPTION 'a line takes 0 to 500 serial numbers' USING ERRCODE = '22023';
    END IF;

    DELETE FROM public.order_serials s
     WHERE s.order_id = p_order_id
       AND s.tenant_id = p_tenant_id
       AND s.product_id = p_product_id
       AND s.variant_id IS NOT DISTINCT FROM p_variant_id
       AND NOT EXISTS (SELECT 1 FROM unnest(p_serials) AS w(serial) WHERE btrim(w.serial) = s.serial);

    INSERT INTO public.order_serials (tenant_id, order_id, product_id, variant_id, serial)
    SELECT p_tenant_id, p_order_id, p_product_id, p_variant_id, btrim(w.serial)
      FROM unnest(p_serials) WITH ORDINALITY AS w(serial, place)
     WHERE btrim(w.serial) <> ''
       AND NOT EXISTS (
            SELECT 1 FROM public.order_serials s
             WHERE s.order_id = p_order_id
               AND s.product_id = p_product_id
               AND s.variant_id IS NOT DISTINCT FROM p_variant_id
               AND s.serial = btrim(w.serial))
     ORDER BY w.place;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_order_serials(uuid, uuid, uuid, uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_order_serials(uuid, uuid, uuid, uuid, text[]) TO authenticated, service_role;

-- Orders search finds an order by a piece's number: the whole number ranks
-- like an order number, its first 5+ characters like any other partial match.
-- The body is the live one with the v_serial parts added.
CREATE OR REPLACE FUNCTION public.search_orders_v2(p_tenant_id uuid, p_term text, p_limit integer DEFAULT 20)
 RETURNS SETOF orders
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
    v_text  text;
    v_lower text;
    v_like  text;
    v_phone text;
    v_name  text;
    v_seq   integer;
    v_serial text;
    v_serial_orders uuid[];
    v_serial_exact  uuid[];
    v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 200);
    v_row   public.orders;
    v_mask  jsonb;
BEGIN
    v_text := btrim(translate(COALESCE(p_term, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'));
    v_text := btrim(regexp_replace(v_text, '^#+', ''));
    IF p_tenant_id IS NULL OR char_length(v_text) < 2 THEN
        RETURN;
    END IF;

    IF auth.role() IS DISTINCT FROM 'service_role'
       AND p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RETURN;
    END IF;

    -- Every column hidden from signed-in users by column grants is hidden here too.
    SELECT coalesce(jsonb_object_agg(a.attname, NULL), '{}'::jsonb)
      INTO v_mask
      FROM pg_attribute a
     WHERE a.attrelid = 'public.orders'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND NOT has_column_privilege('authenticated', 'public.orders', a.attname, 'SELECT');

    v_lower := lower(v_text);
    v_like := replace(replace(replace(v_lower, '\', '\\'), '%', '\%'), '_', '\_');

    IF v_text ~ '^[+0-9\s().-]+$' THEN
        v_phone := public.search_fold_phone(v_text);
        IF char_length(v_phone) < 4 THEN
            v_phone := NULL;
        END IF;
    END IF;

    IF v_text ~ '^-?[0-9]{1,9}$' THEN
        v_seq := v_text::integer;
    END IF;

    IF v_text ~ '[^0-9\s+().#-]' THEN
        v_name := replace(replace(replace(public.search_fold_arabic(v_text), '\', '\\'), '%', '\%'), '_', '\_');
    END IF;

    v_serial := public.serial_fold(v_text);
    IF v_serial <> '' THEN
        SELECT array_agg(s.order_id), array_agg(s.order_id) FILTER (WHERE s.serial_key = v_serial)
          INTO v_serial_orders, v_serial_exact
          FROM (
            SELECT os.order_id, os.serial_key
              FROM public.order_serials os
             WHERE os.tenant_id = p_tenant_id
               AND (os.serial_key = v_serial
                    OR (char_length(v_serial) >= 5
                        AND os.serial_key LIKE replace(replace(replace(v_serial, '\', '\\'), '%', '\%'), '_', '\_') || '%'))
             ORDER BY (os.serial_key = v_serial) DESC, os.added_at DESC
             LIMIT 200
          ) s;
    END IF;

    FOR v_row IN
        SELECT o.*
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND (o.sequence_number = v_seq
           OR lower(o.order_id) LIKE '%' || v_like || '%'
           OR lower(o.delivery_order_id) LIKE '%' || v_like || '%'
           OR o.waseet_qr_id = v_text
           OR public.search_fold_phone(o.phone) LIKE '%' || v_phone || '%'
           OR public.search_fold_phone(o.secondary_phone) LIKE '%' || v_phone || '%'
           OR public.search_fold_arabic(o.customer_name) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.city) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.address_details) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.notes) LIKE '%' || v_name || '%'
           OR o.id = ANY (v_serial_orders)
           OR o.original_order_id IN (
                SELECT p.id FROM public.orders p
                WHERE p.tenant_id = p_tenant_id
                  AND (p.sequence_number = v_seq OR lower(p.order_id) LIKE '%' || v_like || '%')))
        ORDER BY
            CASE
                WHEN o.sequence_number = v_seq
                  OR lower(o.order_id) = v_lower
                  OR lower(o.order_id) LIKE 'lf-' || v_like || '-%'
                  OR lower(o.order_id) LIKE 'cln-lf-' || v_like || '-%'
                  OR o.delivery_order_id = v_text
                  OR o.waseet_qr_id = v_text
                  OR o.id = ANY (v_serial_exact)
                    THEN 0
                WHEN public.search_fold_phone(o.phone) = v_phone
                  OR public.search_fold_phone(o.secondary_phone) = v_phone
                    THEN 1
                WHEN lower(o.order_id) LIKE '%' || v_like || '%'
                  OR public.search_fold_phone(o.phone) LIKE '%' || v_phone || '%'
                  OR public.search_fold_phone(o.secondary_phone) LIKE '%' || v_phone || '%'
                  OR public.search_fold_arabic(o.customer_name) LIKE '%' || v_name || '%'
                    THEN 2
                ELSE 3
            END,
            o.created_at DESC,
            o.id DESC
        LIMIT v_limit
    LOOP
        v_row := jsonb_populate_record(v_row, v_mask);
        RETURN NEXT v_row;
    END LOOP;
END;
$function$;
