-- Six functions changed in place since they were last written out (their live
-- text patched by a migration), so the behaviour suites tested the text from
-- before the patch: every order is made by create_order_atomic and all stock
-- moves through inv_order_changed. Written out here exactly as live runs them
-- (25 Dec 2026): nothing changes in the database. From here on
-- tests/behaviour/latest-functions.mjs refuses a function patched in place.

CREATE OR REPLACE FUNCTION public.create_order_atomic(_order_data jsonb, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _source_code text; _next_sequence_number int4; _generated_order_id text; _result jsonb;
  _items_safe jsonb; _attention_safe jsonb; _idem text; _is_server boolean;
  _is_replacement boolean; _original_order_id uuid; _entered_by uuid; _slot text;
  _created_via text; _take_kind text; _taken_by text; _prime_district jsonb;
BEGIN
  -- PKG-02: every order belongs to a tenant, whoever the caller is. Without
  -- one the replay lookup and sequence_number would span all tenants.
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'create_order_atomic: tenant_id is required' USING ERRCODE = '22023';
  END IF;

  _is_server := coalesce(auth.role(), 'service_role') = 'service_role';
  IF NOT _is_server THEN
    IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
      RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Replay first, before any lock: a lost-response retry never queues.
  _idem := NULLIF(_order_data->>'idempotency_key', '');
  IF _idem IS NOT NULL THEN
    SELECT public.mask_order_margin(to_jsonb(orders.*), orders.tenant_id) INTO _result FROM public.orders
     WHERE idempotency_key = _idem AND tenant_id = _tenant_id
     LIMIT 1;
    IF _result IS NOT NULL THEN
      RETURN _result || jsonb_build_object('idempotent_replay', true);
    END IF;
  END IF;

  -- F-040: order numbers are the server's. Only the service role may pass one
  -- through (LightFunnels order names, server-built return/clone numbers).
  _generated_order_id := NULLIF(_order_data->>'order_id', '');
  IF _generated_order_id IS NOT NULL AND NOT _is_server THEN
    RAISE EXCEPTION 'order_id is assigned by the server' USING ERRCODE = '42501';
  END IF;

  -- Who typed it: the server passes the verified caller; anyone else is
  -- recorded as themselves.
  _entered_by := CASE WHEN _is_server THEN NULLIF(_order_data->>'entered_by', '')::uuid ELSE auth.uid() END;
  IF _entered_by IS NOT NULL THEN
    PERFORM 1 FROM public.user_profiles WHERE id = _entered_by;
    IF NOT FOUND THEN _entered_by := NULL; END IF;
  END IF;

  -- How it was made: only the server may say so.
  _created_via := CASE WHEN _is_server AND (_order_data->>'created_via') = 'claude' THEN 'claude' ELSE NULL END;

  -- Stock taken in person (staff, owner, friend, sample): no customer, no
  -- courier, already done. The kind is checked here; the stock trigger drops
  -- the units because the order is born completed.
  _take_kind := NULLIF(_order_data->>'take_kind', '');
  IF _take_kind IS NOT NULL THEN
    IF _take_kind NOT IN ('staff','owner','friend','sample','other') THEN
      RAISE EXCEPTION 'unknown take_kind %', _take_kind USING ERRCODE = '22023';
    END IF;
    _taken_by := NULLIF(btrim(_order_data->>'taken_by'), '');
    IF _taken_by IS NULL AND _take_kind <> 'sample' THEN
      RAISE EXCEPTION 'taken_by is required' USING ERRCODE = '22023';
    END IF;
    IF COALESCE(_order_data->>'status', '') <> 'completed' THEN
      RAISE EXCEPTION 'a take is recorded as completed' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- F-041: per-tenant, not global. It serialises only this tenant's calls,
  -- for the per-tenant sequence_number below and the replay re-check.
  PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));

  IF _idem IS NOT NULL THEN
    SELECT public.mask_order_margin(to_jsonb(orders.*), orders.tenant_id) INTO _result FROM public.orders
     WHERE idempotency_key = _idem AND tenant_id = _tenant_id
     LIMIT 1;
    IF _result IS NOT NULL THEN
      RETURN _result || jsonb_build_object('idempotent_replay', true);
    END IF;
  END IF;

  IF _generated_order_id IS NULL THEN
    _source_code := CASE
      WHEN (_order_data->>'source') = 'whatsapp' THEN '1'
      WHEN (_order_data->>'source') = 'meta'     THEN '2'
      WHEN (_order_data->>'source') = 'tiktok'   THEN '3'
      ELSE '4'
    END;
    _generated_order_id := public.next_order_number(_source_code);
  END IF;
  _order_data := jsonb_set(_order_data, '{order_id}', to_jsonb(_generated_order_id));

  SELECT COALESCE(MAX(sequence_number), 0) + 1 INTO _next_sequence_number
    FROM public.orders WHERE tenant_id = _tenant_id;
  _order_data := jsonb_set(_order_data, '{sequence_number}', to_jsonb(_next_sequence_number));
  _order_data := _order_data - 'id' - 'created_at' - 'updated_at';

  -- After-sale link: a return or replacement must point at an order of this
  -- tenant. Both used to be dropped here, leaving RTN-/RPL- orders unlinked.
  -- A return is never a replacement: split_order_atomic builds its return
  -- order from to_jsonb(original), which carries the original's own flag.
  _is_replacement := COALESCE((_order_data->>'is_replacement')::boolean, false)
                     AND NOT COALESCE((_order_data->>'is_return')::boolean, false);
  _original_order_id := NULLIF(_order_data->>'original_order_id', '')::uuid;
  IF _original_order_id IS NOT NULL THEN
    PERFORM 1 FROM public.orders WHERE id = _original_order_id AND tenant_id = _tenant_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'original order % is not an order of this tenant', _original_order_id USING ERRCODE = '23503';
    END IF;
  END IF;
  _items_safe := CASE WHEN jsonb_typeof(_order_data->'items') = 'array' THEN _order_data->'items' ELSE '[]'::jsonb END;
  _attention_safe := CASE WHEN jsonb_typeof(_order_data->'attention_reasons') = 'array' THEN _order_data->'attention_reasons' ELSE '[]'::jsonb END;

  -- A malformed slot must not abort an order creation: it is dropped instead.
  _slot := NULLIF(_order_data->>'delivery_slot', '');
  IF _slot IS NOT NULL
     AND _slot NOT IN ('morning', 'afternoon', 'evening')
     AND _slot !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    _slot := NULL;
  END IF;

  -- The Prime district from the new-order form; a malformed one is dropped
  -- rather than aborting the order (the column's CHECK holds the shape).
  _prime_district := CASE
    WHEN jsonb_typeof(_order_data->'prime_district') = 'object'
     AND jsonb_typeof(_order_data->'prime_district'->'id') = 'number'
     AND (_order_data->'prime_district'->>'id') ~ '^[0-9]{1,9}$'
     AND jsonb_typeof(_order_data->'prime_district'->'name') = 'string'
     AND length(_order_data->'prime_district'->>'name') BETWEEN 1 AND 100
     AND jsonb_typeof(_order_data->'prime_district'->'state') = 'string'
     AND (_order_data->'prime_district'->>'state') ~ '^[A-Z]{2,8}$'
    THEN jsonb_build_object(
      'id', (_order_data->'prime_district'->>'id')::int,
      'name', _order_data->'prime_district'->>'name',
      'state', _order_data->'prime_district'->>'state')
    ELSE NULL
  END;

  INSERT INTO public.orders (
    order_id, sequence_number, customer_name, phone, secondary_phone, city, address_details,
    items, price, delivery_fee, discount_amount, priority, status, payment_status, is_return,
    is_shop_order, source, governorate_code, validated_governorate_code, notes, risk_metadata,
    needs_attention, attention_reasons, last_status_changed_by_name, last_status_changed_by_avatar,
    attribution, ad_channel, is_replacement, original_order_id,
    idempotency_key, tenant_id, entered_by, delivery_slot, is_gift, take_kind, taken_by, created_via, prime_district, internal_notes
  )
  SELECT
    _order_data->>'order_id', (_order_data->>'sequence_number')::int4,
    _order_data->>'customer_name', _order_data->>'phone', _order_data->>'secondary_phone',
    _order_data->>'city', _order_data->>'address_details', _items_safe,
    (_order_data->>'price')::numeric, COALESCE((_order_data->>'delivery_fee'), '0')::numeric,
    COALESCE(_order_data->>'discount_amount', '0')::numeric, COALESCE(_order_data->>'priority', 'normal'),
    COALESCE(_order_data->>'status', 'confirmed'), COALESCE(_order_data->>'payment_status', 'cod'),
    COALESCE((_order_data->>'is_return')::boolean, false), COALESCE((_order_data->>'is_shop_order')::boolean, false),
    COALESCE(_order_data->>'source', 'manual'), _order_data->>'governorate_code',
    _order_data->>'validated_governorate_code', _order_data->>'notes', _order_data->'risk_metadata',
    COALESCE((_order_data->>'needs_attention')::boolean, false),
    ARRAY(SELECT jsonb_array_elements_text(_attention_safe)),
    _order_data->>'last_status_changed_by_name', _order_data->>'last_status_changed_by_avatar',
    -- Guard the shape: a malformed payload must not abort an order creation.
    CASE WHEN jsonb_typeof(_order_data->'attribution') = 'object' THEN _order_data->'attribution' ELSE NULL END,
    NULLIF(_order_data->>'ad_channel', ''), _is_replacement, _original_order_id,
    _idem, _tenant_id, _entered_by,
    _slot, COALESCE((_order_data->>'is_gift')::boolean, false), _take_kind, _taken_by, _created_via, _prime_district, NULLIF(btrim(_order_data->>'internal_notes'), '')
  RETURNING public.mask_order_margin(to_jsonb(orders.*), orders.tenant_id) INTO _result;
  RETURN _result;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.inv_order_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_old_counts boolean;
    v_new_counts boolean;
BEGIN
    IF coalesce(new.guide_practice, old.guide_practice) THEN
        RETURN coalesce(new, old);
    END IF;
    IF tg_op = 'INSERT' THEN
        IF NOT COALESCE(new.is_return, false) AND new.deleted_at IS NULL THEN
            PERFORM public.inv_apply(new.id, new.items, new.status, 1, new.tenant_id);
        END IF;
        RETURN new;
    ELSIF tg_op = 'DELETE' THEN
        IF NOT COALESCE(old.is_return, false) AND old.deleted_at IS NULL THEN
            PERFORM public.inv_apply(NULL, old.items, old.status, -1, old.tenant_id);
        END IF;
        RETURN old;
    ELSIF tg_op = 'UPDATE' THEN
        IF old.status IS DISTINCT FROM new.status OR old.items IS DISTINCT FROM new.items
           OR old.is_return IS DISTINCT FROM new.is_return
           OR (old.deleted_at IS NULL) IS DISTINCT FROM (new.deleted_at IS NULL) THEN
            v_old_counts := NOT COALESCE(old.is_return, false) AND old.deleted_at IS NULL;
            v_new_counts := NOT COALESCE(new.is_return, false) AND new.deleted_at IS NULL;
            IF v_old_counts THEN
                PERFORM public.inv_apply(old.id, old.items, old.status, -1, old.tenant_id);
            END IF;
            IF v_new_counts THEN
                PERFORM public.inv_apply(new.id, new.items, new.status,  1, new.tenant_id);
            END IF;
        END IF;
        RETURN new;
    END IF;
    RETURN NULL;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.till_create_sale(p_session_id uuid, p_sale jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_idem text;
    v_existing jsonb;
    v_line jsonb;
    v_pay jsonb;
    v_qty integer;
    v_pid uuid;
    v_vid uuid;
    v_prod record;
    v_var_name text;
    v_var_image text;
    v_var_price numeric;
    v_price bigint;
    v_items jsonb := '[]'::jsonb;
    v_subtotal bigint := 0;
    v_discount bigint;
    v_max_off bigint;
    v_total bigint;
    v_paid bigint := 0;
    v_change bigint := 0;
    v_pct numeric;
    v_restrictions jsonb;
    v_status text;
    v_name text;
    v_phone text;
    v_order jsonb;
    v_order_id uuid;
    v_list bigint;
    v_asked bigint;
    v_line_off bigint := 0;
    v_changed jsonb := '[]'::jsonb;
    v_mgr uuid;
    v_mgr_ok boolean := false;
BEGIN
    s := public.till_live_session(p_session_id);

    IF NOT public.till_member_can(s.tenant_id, s.cashier_id, 'till.sell') THEN
        RAISE EXCEPTION 'cashier cannot sell' USING ERRCODE = '42501';
    END IF;

    -- Admin pause on new orders applies to the till too.
    SELECT status, restrictions INTO v_status, v_restrictions FROM public.tenants WHERE id = s.tenant_id;
    IF v_status = 'limited'
       AND COALESCE((v_restrictions->'blocks'->>'new_orders')::boolean, false)
       AND (v_restrictions->>'paused_until' IS NULL OR (v_restrictions->>'paused_until')::timestamptz > now()) THEN
        RAISE EXCEPTION 'store_paused' USING ERRCODE = '42501';
    END IF;

    IF COALESCE(p_sale->>'client_sale_id', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
        RAISE EXCEPTION 'client_sale_id is required' USING ERRCODE = '22023';
    END IF;
    v_idem := 'till:' || lower(p_sale->>'client_sale_id');

    -- A retried sale returns the first one, never a second sale.
    SELECT jsonb_build_object('id', o.id, 'order_id', o.order_id, 'created_at', o.created_at, 'total', o.price::bigint)
      INTO v_existing
      FROM public.orders o WHERE o.tenant_id = s.tenant_id AND o.idempotency_key = v_idem;
    IF v_existing IS NOT NULL THEN
        -- Same lines, same total, same payments: a retry. Anything else is a
        -- sale changed after the first one was saved (its answer was lost).
        IF EXISTS (
               SELECT 1
                 FROM jsonb_array_elements((SELECT o.items FROM public.orders o WHERE o.id = (v_existing->>'id')::uuid))
                      WITH ORDINALITY AS i(item, n)
                 FULL JOIN jsonb_array_elements(COALESCE(p_sale->'lines', '[]'::jsonb)) WITH ORDINALITY AS l(line, n) USING (n)
                WHERE (i.item->>'product_id')::uuid IS DISTINCT FROM (l.line->>'product_id')::uuid
                   OR NULLIF(i.item->>'variant_id', '')::uuid IS DISTINCT FROM NULLIF(l.line->>'variant_id', '')::uuid
                   OR (i.item->>'quantity')::numeric IS DISTINCT FROM (l.line->>'quantity')::numeric
                   -- A line sent without a price sold at the catalog price of that moment.
                   OR (i.item->>'price')::numeric IS DISTINCT FROM COALESCE((l.line->>'price')::numeric, (i.item->>'list_price')::numeric)
           )
           OR (v_existing->>'total')::bigint IS DISTINCT FROM (
               SELECT COALESCE(sum((i.item->>'price')::numeric * (i.item->>'quantity')::numeric), 0)::bigint
                      - COALESCE((p_sale->>'discount')::bigint, 0)
                 FROM jsonb_array_elements((SELECT o.items FROM public.orders o WHERE o.id = (v_existing->>'id')::uuid)) AS i(item)
           )
           OR (SELECT array_agg(op.method || ':' || op.amount ORDER BY op.method, op.amount)
                 FROM public.order_payments op WHERE op.order_id = (v_existing->>'id')::uuid)
              IS DISTINCT FROM
              (SELECT array_agg((sp.pay->>'method') || ':' || (sp.pay->>'amount')::bigint ORDER BY sp.pay->>'method', (sp.pay->>'amount')::bigint)
                 FROM jsonb_array_elements(COALESCE(p_sale->'payments', '[]'::jsonb)) AS sp(pay)) THEN
            RAISE EXCEPTION 'sale_already_saved'
                USING ERRCODE = '23505',
                      DETAIL = jsonb_build_object('order_id', v_existing->>'order_id', 'total', (v_existing->>'total')::bigint)::text;
        END IF;
        RETURN jsonb_build_object('order', v_existing, 'change',
            COALESCE((SELECT sum(tendered - amount) FROM public.order_payments WHERE order_id = (v_existing->>'id')::uuid AND tendered IS NOT NULL), 0),
            'replay', true);
    END IF;

    IF jsonb_typeof(p_sale->'lines') <> 'array' OR jsonb_array_length(p_sale->'lines') NOT BETWEEN 1 AND 200 THEN
        RAISE EXCEPTION 'a sale needs 1 to 200 lines' USING ERRCODE = '22023';
    END IF;

    FOR v_line IN SELECT value FROM jsonb_array_elements(p_sale->'lines') LOOP
        v_qty := (v_line->>'quantity')::integer;
        IF v_qty IS NULL OR v_qty NOT BETWEEN 1 AND 999 THEN
            RAISE EXCEPTION 'quantity must be 1 to 999' USING ERRCODE = '22023';
        END IF;
        v_pid := (v_line->>'product_id')::uuid;
        v_vid := NULLIF(v_line->>'variant_id', '')::uuid;

        SELECT id, name, price, image_url, tag_color INTO v_prod
          FROM public.products
         WHERE id = v_pid AND tenant_id = s.tenant_id AND NOT COALESCE(is_archived, false);
        IF NOT FOUND THEN
            RAISE EXCEPTION 'product_not_found' USING ERRCODE = 'P0002';
        END IF;
        v_price := round(COALESCE(v_prod.price, 0))::bigint;
        v_var_name := NULL; v_var_image := NULL; v_var_price := NULL;
        IF v_vid IS NOT NULL THEN
            SELECT name, price, image_url INTO v_var_name, v_var_price, v_var_image
              FROM public.product_variants
             WHERE id = v_vid AND product_id = v_pid AND tenant_id = s.tenant_id AND COALESCE(is_enabled, true);
            IF NOT FOUND THEN
                RAISE EXCEPTION 'product_not_found' USING ERRCODE = 'P0002';
            END IF;
            v_price := round(COALESCE(v_var_price, v_prod.price, 0))::bigint;
        END IF;

        -- A line may be sold below the catalog price (never above); the cut counts as discount.
        v_list := v_price;
        IF v_line ? 'price' AND v_line->>'price' IS NOT NULL THEN
            v_asked := (v_line->>'price')::bigint;
            IF v_asked < 0 OR v_asked > v_list THEN
                RAISE EXCEPTION 'line price must be between 0 and the catalog price' USING ERRCODE = '22023';
            END IF;
            IF v_asked < v_list THEN
                v_price := v_asked;
                v_line_off := v_line_off + (v_list - v_asked) * v_qty;
                v_changed := v_changed || jsonb_build_array(jsonb_build_object(
                    'product_id', v_pid, 'variant_id', v_vid, 'name', v_prod.name, 'variant_name', v_var_name,
                    'quantity', v_qty, 'list_price', v_list, 'price', v_asked));
            END IF;
        END IF;

        v_subtotal := v_subtotal + v_price * v_qty;
        v_items := v_items || jsonb_build_array(jsonb_build_object(
            'name', v_prod.name,
            'price', v_price,
            'quantity', v_qty,
            'image_url', COALESCE(v_var_image, v_prod.image_url),
            'tag_color', v_prod.tag_color,
            'product_id', v_pid,
            'variant_id', v_vid,
            'variant_name', v_var_name,
            'list_price', v_list
        ));
    END LOOP;

    v_discount := COALESCE((p_sale->>'discount')::bigint, 0);
    IF v_discount < 0 OR v_discount > v_subtotal THEN
        RAISE EXCEPTION 'discount must be between 0 and the subtotal' USING ERRCODE = '22023';
    END IF;

    -- A manager allowed this sale on the till with their PIN (till_approve); each approval is used once.
    IF NULLIF(p_sale->>'approval_id', '') IS NOT NULL THEN
        UPDATE public.till_approvals
           SET used_at = now()
         WHERE id = (p_sale->>'approval_id')::uuid AND session_id = s.id
           AND used_at IS NULL AND expires_at > now()
           AND purpose = 'sale'
        RETURNING manager_id, max_off INTO v_mgr, v_max_off;
        IF v_mgr IS NULL THEN
            RAISE EXCEPTION 'approval_expired' USING ERRCODE = '42501';
        END IF;
        v_mgr_ok := true;
        -- The manager approved one amount; more off than that needs a new approval.
        IF v_max_off IS NOT NULL AND v_discount + v_line_off > v_max_off THEN
            RAISE EXCEPTION 'approval_too_small' USING ERRCODE = '42501';
        END IF;
    END IF;

    -- Line price cuts and the cart discount share one limit.
    IF v_discount + v_line_off > 0 AND NOT v_mgr_ok THEN
        IF NOT public.till_member_can(s.tenant_id, s.cashier_id, 'till.discount') THEN
            RAISE EXCEPTION 'discount_not_allowed' USING ERRCODE = '42501';
        END IF;
        SELECT cashier_discount_pct INTO v_pct FROM public.till_settings WHERE tenant_id = s.tenant_id;
        IF v_pct IS NOT NULL
           AND NOT public.till_member_can(s.tenant_id, s.cashier_id, 'shops.manage')
           AND v_discount + v_line_off > floor((v_subtotal + v_line_off) * v_pct / 100) THEN
            RAISE EXCEPTION 'discount_over_limit' USING ERRCODE = '42501';
        END IF;
    END IF;
    v_total := v_subtotal - v_discount;

    IF jsonb_typeof(COALESCE(p_sale->'payments', '[]'::jsonb)) <> 'array'
       OR jsonb_array_length(COALESCE(p_sale->'payments', '[]'::jsonb)) > 4 THEN
        RAISE EXCEPTION 'up to 4 payments' USING ERRCODE = '22023';
    END IF;
    FOR v_pay IN SELECT value FROM jsonb_array_elements(COALESCE(p_sale->'payments', '[]'::jsonb)) LOOP
        IF (v_pay->>'amount')::bigint IS NULL OR (v_pay->>'amount')::bigint <= 0 THEN
            RAISE EXCEPTION 'payment amounts are positive' USING ERRCODE = '22023';
        END IF;
        IF v_pay->>'tendered' IS NOT NULL THEN
            IF v_pay->>'method' <> 'cash' OR (v_pay->>'tendered')::bigint < (v_pay->>'amount')::bigint THEN
                RAISE EXCEPTION 'cash handed over must cover the cash amount' USING ERRCODE = '22023';
            END IF;
            v_change := v_change + (v_pay->>'tendered')::bigint - (v_pay->>'amount')::bigint;
        END IF;
        v_paid := v_paid + (v_pay->>'amount')::bigint;
    END LOOP;
    IF v_paid <> v_total THEN
        RAISE EXCEPTION 'payments_do_not_match_total' USING ERRCODE = '22023';
    END IF;

    v_name := left(btrim(COALESCE(p_sale->>'customer_name', '')), 100);
    v_phone := NULLIF(btrim(COALESCE(p_sale->>'phone', '')), '');
    IF v_phone IS NOT NULL AND v_phone !~ '^07[0-9]{9}$' THEN
        RAISE EXCEPTION 'phone must be an Iraqi mobile like 07701234567' USING ERRCODE = '22023';
    END IF;

    PERFORM set_config('app.till_session_id', s.id::text, true);
    v_order := public.create_order_atomic(jsonb_build_object(
        'customer_name', v_name,
        'phone', COALESCE(v_phone, ''),
        'items', v_items,
        'price', v_total,
        'discount_amount', v_discount,
        'delivery_fee', 0,
        'status', 'completed',
        'payment_status', 'paid',
        'is_shop_order', true,
        'source', 'shop',
        'idempotency_key', v_idem
    ), s.tenant_id);
    PERFORM set_config('app.till_session_id', '', true);
    -- The same sale sent twice at once: the other call saved it while this one
    -- waited its turn. Answer as any retry, with no second set of payments.
    IF COALESCE((v_order->>'idempotent_replay')::boolean, false) THEN
        RETURN public.till_create_sale(p_session_id, p_sale);
    END IF;
    v_order_id := (v_order->>'id')::uuid;

    -- create_order_atomic records the device account; the sale is the cashier's.
    UPDATE public.orders
       SET entered_by = s.cashier_id, shop_id = s.shop_id, till_session_id = s.id
     WHERE id = v_order_id AND tenant_id = s.tenant_id;

    INSERT INTO public.order_payments (tenant_id, order_id, method, amount, tendered, created_by)
    SELECT s.tenant_id, v_order_id, p->>'method', (p->>'amount')::bigint, (p->>'tendered')::bigint, s.cashier_id
      FROM jsonb_array_elements(COALESCE(p_sale->'payments', '[]'::jsonb)) AS p;

    IF jsonb_array_length(v_changed) > 0 THEN
        INSERT INTO public.till_events (tenant_id, shop_id, session_id, cashier_id, kind, order_id, data, approved_by)
        VALUES (s.tenant_id, s.shop_id, s.id, s.cashier_id, 'price_changed', v_order_id, jsonb_build_object('lines', v_changed), CASE WHEN v_mgr_ok THEN v_mgr END);
    END IF;
    IF v_mgr_ok THEN
        INSERT INTO public.till_events (tenant_id, shop_id, session_id, cashier_id, kind, order_id, data, approved_by)
        VALUES (s.tenant_id, s.shop_id, s.id, s.cashier_id, 'discount_approved', v_order_id,
                jsonb_build_object('discount', v_discount, 'line_off', v_line_off, 'subtotal', v_subtotal + v_line_off), v_mgr);
    END IF;

    UPDATE public.till_sessions SET last_seen_at = now() WHERE id = s.id;

    RETURN jsonb_build_object(
        'order', jsonb_build_object('id', v_order_id, 'order_id', v_order->>'order_id', 'created_at', v_order->>'created_at', 'total', v_total),
        'change', v_change,
        'replay', false
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.till_overview(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_day_start timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad')) AT TIME ZONE 'Asia/Baghdad';
    v_best jsonb;
    v_chips jsonb;
    v_today jsonb;
    v_mine jsonb;
    v_chip_ids uuid[];
BEGIN
    s := public.till_live_session(p_session_id);

    -- This shop's last 30 days first; the whole store fills the row when the shop is new.
    WITH lines AS (
        SELECT (it->>'product_id')::uuid AS product_id,
               CASE WHEN (it->>'quantity') ~ '^[0-9]{1,6}$' THEN (it->>'quantity')::int ELSE 1 END AS qty,
               (o.shop_id = s.shop_id) AS here
          FROM public.orders o
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) it
         WHERE o.tenant_id = s.tenant_id
           AND o.created_at >= now() - interval '30 days'
           AND o.deleted_at IS NULL
           AND o.is_return = false
           AND COALESCE(o.is_test, false) = false
           AND o.status NOT IN ('cancelled', 'rejected', 'pending_checkout')
           AND (it->>'product_id') ~ '^[0-9a-f-]{36}$'
    ), ranked AS (
        SELECT product_id, sum(qty) FILTER (WHERE here) AS shop_qty, sum(qty) AS all_qty
          FROM lines GROUP BY product_id
    )
    SELECT COALESCE(jsonb_agg(r.product_id ORDER BY COALESCE(r.shop_qty, 0) DESC, r.all_qty DESC), '[]'::jsonb)
      INTO v_best
      FROM (
        SELECT ranked.* FROM ranked
          JOIN public.products p ON p.id = ranked.product_id AND p.tenant_id = s.tenant_id
         WHERE COALESCE(p.is_archived, false) = false
         ORDER BY COALESCE(shop_qty, 0) DESC, all_qty DESC
         LIMIT 8
      ) r;

    SELECT chip_category_ids INTO v_chip_ids FROM public.till_settings WHERE tenant_id = s.tenant_id;

    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'product_ids', c.product_ids) ORDER BY c.ord), '[]'::jsonb)
      INTO v_chips
      FROM (
        SELECT c.id, c.name,
               CASE WHEN v_chip_ids IS NULL THEN COALESCE(c.display_order, 0)::bigint * 1000
                    ELSE array_position(v_chip_ids, c.id)::bigint END AS ord,
               (SELECT jsonb_agg(DISTINCT pc.product_id) FROM public.product_categories pc
                 WHERE pc.category_id = c.id AND pc.tenant_id = s.tenant_id) AS product_ids
          FROM public.categories c
         WHERE c.tenant_id = s.tenant_id
           AND c.archived_at IS NULL
           AND (CASE WHEN v_chip_ids IS NULL THEN COALESCE(c.is_visible, true) ELSE c.id = ANY (v_chip_ids) END)
      ) c
     WHERE c.product_ids IS NOT NULL;

    SELECT jsonb_build_object('count', count(*), 'total', COALESCE(sum(o.price), 0))
      INTO v_today
      FROM public.orders o
     WHERE o.tenant_id = s.tenant_id AND o.shop_id = s.shop_id
       AND o.created_at >= v_day_start AND o.deleted_at IS NULL AND o.is_return = false
       AND o.status = 'completed';

    SELECT jsonb_build_object('count', count(*), 'total', COALESCE(sum(o.price), 0))
      INTO v_mine
      FROM public.orders o
     WHERE o.tenant_id = s.tenant_id AND o.shop_id = s.shop_id AND o.entered_by = s.cashier_id
       AND o.created_at >= v_day_start AND o.deleted_at IS NULL AND o.is_return = false
       AND o.status = 'completed';

    RETURN jsonb_build_object('best', v_best, 'chips', v_chips, 'today', v_today, 'mine', v_mine);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.till_payout(p_session_id uuid, p_client_id uuid, p_amount bigint, p_note text, p_approval_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_note text := left(btrim(COALESCE(p_note, '')), 200);
    v_shop text;
    v_key text;
    v_id uuid;
    v_limit bigint;
    v_mgr uuid;
BEGIN
    s := public.till_live_session(p_session_id);
    IF NOT public.till_member_can(s.tenant_id, s.cashier_id, 'till.sell') THEN
        RAISE EXCEPTION 'cashier cannot use the till' USING ERRCODE = '42501';
    END IF;
    IF p_client_id IS NULL THEN
        RAISE EXCEPTION 'client id is required' USING ERRCODE = '22023';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000000 THEN
        RAISE EXCEPTION 'amount must be 1 to 10,000,000 IQD' USING ERRCODE = '22023';
    END IF;
    IF v_note = '' THEN
        RAISE EXCEPTION 'say what the money is for' USING ERRCODE = '22023';
    END IF;
    v_key := 'till:payout:' || p_client_id::text;

    -- A retry of a payout already saved returns it, before any manager's OK is asked for or used.
    SELECT id INTO v_id FROM public.expenses WHERE tenant_id = s.tenant_id AND external_key = v_key;
    IF v_id IS NOT NULL THEN
        RETURN jsonb_build_object('expense_id', v_id, 'replay', true);
    END IF;

    SELECT payout_pin_above INTO v_limit FROM public.till_settings WHERE tenant_id = s.tenant_id;
    v_limit := COALESCE(v_limit, 25000);
    IF p_amount > v_limit AND NOT public.till_member_can(s.tenant_id, s.cashier_id, 'shops.manage') THEN
        IF p_approval_id IS NULL THEN
            RETURN jsonb_build_object('error', 'needs_manager', 'limit', v_limit);
        END IF;
        -- The OK covers this amount on this till session, once, while it lasts.
        UPDATE public.till_approvals
           SET used_at = now()
         WHERE id = p_approval_id AND tenant_id = s.tenant_id AND session_id = s.id
           AND used_at IS NULL AND expires_at > now() AND max_off IS NOT NULL AND max_off >= p_amount
           AND purpose = 'payout'
        RETURNING manager_id INTO v_mgr;
        IF v_mgr IS NULL THEN
            RETURN jsonb_build_object('error', 'needs_manager', 'limit', v_limit);
        END IF;
    END IF;

    SELECT name INTO v_shop FROM public.shops WHERE id = s.shop_id;
    INSERT INTO public.expenses (tenant_id, expense_date, category, description, amount, notes, source, external_key)
    VALUES (s.tenant_id, (now() AT TIME ZONE 'Asia/Baghdad')::date, 'other', v_shop || ': ' || v_note, p_amount,
            'Paid from the shop till', 'till', v_key)
    RETURNING id INTO v_id;

    INSERT INTO public.till_events (tenant_id, shop_id, session_id, cashier_id, kind, data)
    VALUES (s.tenant_id, s.shop_id, s.id, s.cashier_id, 'payout',
            jsonb_build_object('amount', p_amount, 'note', v_note, 'expense_id', v_id, 'approved_by', v_mgr));

    UPDATE public.till_sessions SET last_seen_at = now() WHERE id = s.id;
    RETURN jsonb_build_object('expense_id', v_id, 'replay', false);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.till_tester_open(p_session_id uuid, p_client_id uuid, p_product_id uuid, p_variant_id uuid, p_approval_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_id uuid;
    v_free integer;
    v_mgr uuid;
BEGIN
    s := public.till_live_session(p_session_id);
    IF NOT public.till_member_can(s.tenant_id, s.cashier_id, 'till.sell') THEN
        RAISE EXCEPTION 'cashier cannot use the till' USING ERRCODE = '42501';
    END IF;
    IF p_client_id IS NULL THEN
        RAISE EXCEPTION 'client id is required' USING ERRCODE = '22023';
    END IF;
    SELECT id INTO v_id FROM public.till_testers WHERE tenant_id = s.tenant_id AND client_id = p_client_id;
    IF v_id IS NOT NULL THEN
        RETURN jsonb_build_object('tester_id', v_id, 'replay', true);
    END IF;

    -- Lock the stock row so two tills cannot open the same last bottle.
    IF p_variant_id IS NOT NULL THEN
        SELECT COALESCE(v.stock_quantity, 0) - COALESCE(v.reserved_quantity, 0) INTO v_free
          FROM public.product_variants v
         WHERE v.id = p_variant_id AND v.product_id = p_product_id AND v.tenant_id = s.tenant_id
         FOR UPDATE;
    ELSE
        SELECT COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0) INTO v_free
          FROM public.products p
         WHERE p.id = p_product_id AND p.tenant_id = s.tenant_id AND NOT p.is_archived
         FOR UPDATE;
    END IF;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_free < 1 THEN
        RETURN jsonb_build_object('error', 'not_enough');
    END IF;

    -- Checked after stock, so a manager's OK is not used up on a bottle that is not there.
    IF NOT public.till_member_can(s.tenant_id, s.cashier_id, 'shops.manage') THEN
        IF p_approval_id IS NULL THEN
            RETURN jsonb_build_object('error', 'needs_manager');
        END IF;
        UPDATE public.till_approvals
           SET used_at = now()
         WHERE id = p_approval_id AND session_id = s.id AND used_at IS NULL AND expires_at > now()
           AND purpose = 'tester'
        RETURNING manager_id INTO v_mgr;
        IF v_mgr IS NULL THEN
            RETURN jsonb_build_object('error', 'needs_manager');
        END IF;
    END IF;

    IF p_variant_id IS NOT NULL THEN
        UPDATE public.product_variants SET stock_quantity = stock_quantity - 1
         WHERE id = p_variant_id AND tenant_id = s.tenant_id;
    ELSE
        UPDATE public.products SET stock_quantity = stock_quantity - 1
         WHERE id = p_product_id AND tenant_id = s.tenant_id;
    END IF;

    INSERT INTO public.till_testers (tenant_id, shop_id, client_id, product_id, variant_id, opened_by, approved_by)
    VALUES (s.tenant_id, s.shop_id, p_client_id, p_product_id, p_variant_id, s.cashier_id, v_mgr)
    RETURNING id INTO v_id;
    INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
    VALUES (s.tenant_id, CASE WHEN p_variant_id IS NULL THEN p_product_id END, p_variant_id, NULL, 0, -1, 0, 'till_tester:open');

    UPDATE public.till_sessions SET last_seen_at = now() WHERE id = s.id;
    RETURN jsonb_build_object('tester_id', v_id, 'replay', false);
END;
$function$
;


-- Refuses to finish if one letter differs from what live ran before.
DO $check$
BEGIN
    IF (SELECT count(*) FROM pg_catalog.pg_proc p
         WHERE p.pronamespace = 'public'::regnamespace
           AND (p.proname, md5(p.prosrc)) IN (
               ('create_order_atomic', '62ee0ab946fa283464b9410a5ddd54f5'),
               ('inv_order_changed', '2afcb651346e7782b21f6819f66578dc'),
               ('till_create_sale', '5e9f9a537e98c5e99ae20649ca691bc0'),
               ('till_overview', '3826bc69d002b3ebb5bd499c11f8ac4a'),
               ('till_payout', 'f569d07dd6a1364cd118ba1796bd77ac'),
               ('till_tester_open', '270c4f3dba974623c75539a9f7af2798'))) <> 6 THEN
        RAISE EXCEPTION 'functions_written_out: a function is not the text live ran';
    END IF;
END;
$check$;
