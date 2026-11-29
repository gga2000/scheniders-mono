-- Security week (29 Nov), B-03, part 9 of 10: one form of the service-role
-- check everywhere. The why, the guard and what is not changed are in part 1
-- (service_role_check_one_form_1_of_10). This part first checks its own
-- 6 functions' live definitions and grants, then states them in full.

DO $before$
DECLARE
    _want record;
    _def text;
    _acl text;
    _wrong text[] := '{}';
BEGIN
    FOR _want IN
        SELECT * FROM (VALUES
        ('public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb)', '5fe979ee7c9b269221114b07fcd03c0e', 'efd2c33dbfa6bdb2b59f89fe16f02425', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.split_order_atomic(uuid,jsonb,jsonb,uuid)', '8f419c28411c5b738e812eda8870d18d', 'ab004ca2336f40ce0bbd73999c40528b', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.start_qi_auto_refill(uuid)', 'ea73fccadd83cbaced3e903d6e178b14', 'f1690af9bca2ceb1d18a3ab5041327c4', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.team_seats(uuid)', 'c610680bbdf520e0c07b5fe97faaa9f0', '6d9ff53d221e028dcf20afaa44218682', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.tenants_is_demo_guard()', '0030d86979770d979c5fc0e7e5e0a04a', 'f67345079adfa2082f28f5c43adfc461', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.undo_return(uuid,uuid)', 'b39469a2f9e1b144350e63cf049d7d44', '6c856f966ab853e458fc99a26857f392', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}')
        ) AS w(fn, live_md5, strict_md5, acl)
    LOOP
        SELECT md5(pg_get_functiondef(p.oid)),
               (SELECT array_agg(a::text ORDER BY a::text COLLATE "C") FROM unnest(p.proacl) a)::text
          INTO _def, _acl
          FROM pg_proc p WHERE p.oid = to_regprocedure(_want.fn);
        IF _def IS NULL OR _def NOT IN (_want.live_md5, _want.strict_md5) OR _acl IS DISTINCT FROM _want.acl THEN
            _wrong := _wrong || format('%s (definition %s, grants %s)', _want.fn, coalesce(_def, 'missing'), coalesce(_acl, 'default'));
        END IF;
    END LOOP;
    IF cardinality(_wrong) > 0 THEN
        RAISE EXCEPTION 'B-03: % function(s) do not match what this migration was written from, so nothing was changed: %',
            cardinality(_wrong), array_to_string(_wrong, ', ');
    END IF;
END;
$before$;

CREATE OR REPLACE FUNCTION public.settle_qi_payment(_id uuid, _qi_payment_id text, _qi_status text, _amount numeric, _confirmed_amount numeric, _canceled boolean, _masked_pan text, _card jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.qi_payments%ROWTYPE;
    _topup jsonb;
    _new_status text;
    _pan text := CASE WHEN _masked_pan ~ '^[0-9*]{8,19}$' THEN _masked_pan END;
    _card_saved boolean;
    _old_token text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'settle_qi_payment is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO _row FROM public.qi_payments WHERE id = _id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _row.qi_payment_id IS DISTINCT FROM _qi_payment_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'payment_id_mismatch');
    END IF;
    IF _row.status <> 'created' THEN
        RETURN jsonb_build_object('success', true, 'status', _row.status, 'duplicate', true, 'card_saved', _row.card_saved);
    END IF;

    _new_status := CASE
        WHEN _canceled THEN 'canceled'
        WHEN _qi_status = 'SUCCESS' THEN 'success'
        WHEN _qi_status IN ('FAILED', 'AUTHENTICATION_FAILED', 'ERROR', 'EXPIRED') THEN 'failed'
        ELSE NULL
    END;
    IF _new_status IS NULL THEN
        RETURN jsonb_build_object('success', true, 'status', 'created');
    END IF;

    IF _new_status = 'success' THEN
        IF _amount IS DISTINCT FROM _row.amount_iqd::numeric THEN
            RETURN jsonb_build_object('success', false, 'error', 'amount_mismatch');
        END IF;
        IF _confirmed_amount IS NOT NULL AND _confirmed_amount <> _row.amount_iqd::numeric THEN
            -- Held but not taken yet: stays open; the cron cancels it if it never completes.
            RETURN jsonb_build_object('success', true, 'status', 'created', 'unconfirmed', true);
        END IF;
        _topup := public.admin_topup_wallet(
            _row.tenant_id, _row.amount_iqd,
            CASE _row.kind WHEN 'auto_refill' THEN 'Auto refill by Qi card' ELSE 'Top-up by Qi card' END,
            _row.requested_by, 'qi_card', 'qi_payment:' || _row.id::text);
        IF coalesce((_topup->>'success')::boolean, false) IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', coalesce(_topup->>'error', 'topup_failed'));
        END IF;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'wallet.topup_approved', 'finance', 'tenant', NULL,
                jsonb_build_object('amount', _row.amount_iqd), 'high', 'wallet.topup:qi:' || _row.id::text);

        IF _row.kind = 'topup' AND _row.save_card THEN
            _card_saved := _card IS NOT NULL AND _row.requested_by IS NOT NULL;
            IF _card_saved THEN
                SELECT token INTO _old_token FROM public.qi_saved_cards WHERE tenant_id = _row.tenant_id FOR UPDATE;
                INSERT INTO public.qi_saved_cards
                    (tenant_id, token, token_type, masked_pan, payment_system, valid_to, saved_by, saved_at)
                VALUES (_row.tenant_id, _card->>'token', 'AUTH', _pan,
                        nullif(_card->>'payment_system', ''), (nullif(_card->>'valid_to', ''))::timestamptz,
                        _row.requested_by, now())
                ON CONFLICT (tenant_id) DO UPDATE
                    SET token = EXCLUDED.token, token_type = EXCLUDED.token_type, masked_pan = EXCLUDED.masked_pan,
                        payment_system = EXCLUDED.payment_system, valid_to = EXCLUDED.valid_to,
                        saved_by = EXCLUDED.saved_by, saved_at = EXCLUDED.saved_at,
                        auto_refill = true, failures = 0, last_attempt_at = NULL, updated_at = now();
            END IF;
        END IF;
    END IF;

    IF _row.kind = 'auto_refill' THEN
        PERFORM public.note_qi_auto_refill(_row, CASE WHEN _new_status = 'success' THEN 'paid' ELSE 'failed' END);
    END IF;

    UPDATE public.qi_payments
       SET status = _new_status, settled_at = now(), masked_pan = _pan, card_saved = _card_saved
     WHERE id = _row.id;

    RETURN jsonb_build_object('success', true, 'status', _new_status, 'new_balance', _topup->'new_balance',
                              'card_saved', _card_saved, 'replaced_token', _old_token);
END;
$function$;
REVOKE ALL ON FUNCTION public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.split_order_atomic(_original_order_id uuid, _kept_items jsonb, _returned_items jsonb, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _original_order record;
    _kept_total numeric := 0;
    _returned_total numeric := 0;
    _total_original numeric;
    _kept_ratio numeric;
    _new_discount numeric;
    _return_discount numeric;
    _new_price numeric;
    _return_price numeric;
    _return_order_data jsonb;
    _item jsonb;
    _created_return_order jsonb;
    _split_log_id uuid;
    _mismatch boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _original_order
    FROM public.orders
    WHERE id = _original_order_id
      AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original order not found';
    END IF;

    -- F10: the states the order details offer a split in. Delivered stays in:
    -- a courier often marks a partial delivery delivered before the merchant
    -- records which pieces came back.
    IF _original_order.deleted_at IS NOT NULL
       OR _original_order.status NOT IN ('confirmed', 'in_transit', 'delivered') THEN
        RAISE EXCEPTION 'Only a confirmed, in-transit or delivered order can be split (this one is %)', _original_order.status
            USING ERRCODE = '22023';
    END IF;
    -- One split per order until it is undone: a second one would split the
    -- kept part again and make a second return order.
    IF EXISTS (
        SELECT 1 FROM public.order_split_log l
         WHERE l.original_order_id = _original_order_id AND l.undone_at IS NULL
    ) THEN
        RAISE EXCEPTION 'This order was already split; undo that split first' USING ERRCODE = '22023';
    END IF;

    IF jsonb_typeof(_kept_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_kept_items) = 0
       OR jsonb_typeof(_returned_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_returned_items) = 0 THEN
        RAISE EXCEPTION 'A split needs at least one kept and one returned item' USING ERRCODE = '22023';
    END IF;

    -- F10: the kept and returned lines must add up to exactly the order's own
    -- lines, piece for piece and at the order's own prices. A request cannot
    -- change a price or invent a piece.
    WITH original AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty
        FROM jsonb_array_elements(coalesce(_original_order.items, '[]'::jsonb)) i
        GROUP BY 1, 2, 3, 4, 5
    ), requested AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty,
               bool_or((i->>'quantity')::numeric <= 0 OR (i->>'quantity')::numeric <> trunc((i->>'quantity')::numeric)) bad_qty
        FROM jsonb_array_elements(_kept_items || _returned_items) i
        GROUP BY 1, 2, 3, 4, 5
    )
    SELECT EXISTS (
        SELECT 1 FROM original o
        FULL JOIN requested r USING (pid, vid, nm, sku, price)
        WHERE o.qty IS DISTINCT FROM r.qty OR coalesce(r.bad_qty, false)
    ) INTO _mismatch;
    IF _mismatch THEN
        RAISE EXCEPTION 'Kept and returned items do not match the order''s items' USING ERRCODE = '22023';
    END IF;

    FOR _item IN SELECT * FROM jsonb_array_elements(_kept_items)
    LOOP
        _kept_total := _kept_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;
    FOR _item IN SELECT * FROM jsonb_array_elements(_returned_items)
    LOOP
        _returned_total := _returned_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;

    _total_original := _kept_total + _returned_total;
    IF _total_original > 0 THEN
        _kept_ratio := _kept_total / _total_original;
    ELSE
        _kept_ratio := 1;
    END IF;

    _new_discount := ROUND(COALESCE(_original_order.discount_amount, 0) * _kept_ratio);
    _return_discount := COALESCE(_original_order.discount_amount, 0) - _new_discount;
    -- COR-9: delivery is NOT part of `price` (it stays in delivery_fee).
    _new_price := _kept_total - _new_discount;
    _return_price := _returned_total - _return_discount;

    UPDATE public.orders
    SET items = _kept_items,
        price = _new_price,
        discount_amount = _new_discount,
        status = 'delivered',
        -- An order already delivered keeps its delivery day (money reports
        -- count revenue on it); one still on its way is delivered now.
        delivered_at = coalesce(_original_order.delivered_at, NOW())
    WHERE id = _original_order_id;

    _return_order_data := (to_jsonb(_original_order)
        || jsonb_build_object(
            'items', _returned_items,
            'price', _return_price,
            'discount_amount', _return_discount,
            'status', 'rejected',
            'is_return', true,
            'original_order_id', _original_order.id,
            'rejection_reason', 'Partial Return'
        ))
        - 'id' - 'created_at' - 'updated_at' - 'order_id'
        - 'last_batch_id' - 'delivery_order_id' - 'sequence_number'
        - 'delivered_at' - 'cancelled_at' - 'printed_at' - 'print_count'
        - 'tenant_id' - 'idempotency_key';

    -- PKG-02: the return order belongs to the original's tenant (equal to
    -- _tenant_id when one was given; the only tenant there is when not).
    _created_return_order := create_order_atomic(_return_order_data, _original_order.tenant_id);

    -- WF-2: record exactly what this rewrote on the original, plus which return
    -- order it created, so the split can be reversed while that return is
    -- still untouched.
    INSERT INTO public.order_split_log
        (tenant_id, original_order_id, return_order_id, original_before)
    VALUES (
        _original_order.tenant_id,
        _original_order_id,
        (_created_return_order->>'id')::uuid,
        jsonb_build_object(
            'items', _original_order.items,
            'price', _original_order.price,
            'discount_amount', _original_order.discount_amount,
            'status', _original_order.status,
            'delivered_at', _original_order.delivered_at
        )
    )
    RETURNING id INTO _split_log_id;

    RETURN _created_return_order || jsonb_build_object('split_log_id', _split_log_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.split_order_atomic(uuid,jsonb,jsonb,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_order_atomic(uuid,jsonb,jsonb,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.start_qi_auto_refill(_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _due record;
    _row public.qi_payments%ROWTYPE;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'start_qi_auto_refill is service-role only' USING ERRCODE = '42501';
    END IF;

    PERFORM 1 FROM public.qi_saved_cards WHERE tenant_id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_card');
    END IF;
    SELECT * INTO _due FROM public.qi_auto_refill_due() d WHERE d.tenant_id = _tenant_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_due');
    END IF;

    BEGIN
        INSERT INTO public.qi_payments (tenant_id, requested_by, amount_iqd, kind)
        VALUES (_tenant_id, _due.requested_by, _due.amount_iqd, 'auto_refill')
        RETURNING * INTO _row;
    EXCEPTION
        WHEN unique_violation THEN
            RETURN jsonb_build_object('success', false, 'error', 'busy');
        WHEN raise_exception THEN
            IF SQLERRM = 'qi_payment_open_limit' THEN
                RETURN jsonb_build_object('success', false, 'error', 'busy');
            END IF;
            RAISE;
    END;

    RETURN jsonb_build_object('success', true, 'row', to_jsonb(_row), 'token', _due.token);
END;
$function$;
REVOKE ALL ON FUNCTION public.start_qi_auto_refill(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_qi_auto_refill(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.team_seats(_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _members integer;
    _pending integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (_tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    SELECT count(*) INTO _members FROM public.tenant_members
     WHERE tenant_id = _tenant_id AND status = 'active';
    SELECT count(*) INTO _pending FROM public.team_invites
     WHERE tenant_id = _tenant_id AND status = 'pending' AND expires_at > now();
    RETURN jsonb_build_object(
        'limit', public.team_seat_limit(_tenant_id),
        'used', _members + _pending,
        'members', _members,
        'pending', _pending);
END;
$function$;
REVOKE ALL ON FUNCTION public.team_seats(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.team_seats(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.tenants_is_demo_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF ((TG_OP = 'INSERT' AND NEW.is_demo)
        OR (TG_OP = 'UPDATE' AND NEW.is_demo IS DISTINCT FROM OLD.is_demo))
       AND (auth.role() IS DISTINCT FROM 'service_role'
            OR current_user IN ('anon', 'authenticated')) THEN
        RAISE EXCEPTION 'Only the platform marks the demo store' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.tenants_is_demo_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenants_is_demo_guard() TO service_role;

CREATE OR REPLACE FUNCTION public.undo_return(_order_id uuid, _tenant_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    v_cutoff timestamptz;
    r RECORD;
BEGIN
    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD

    SELECT status, tenant_id INTO v_prev_status, v_order_tenant
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    IF v_prev_status <> 'rejected' THEN
        RAISE EXCEPTION 'undo_return: order % is not in rejected state (status=%)', _order_id, v_prev_status;
    END IF;

    SELECT MAX(created_at) INTO v_cutoff
      FROM public.inventory_ledger
     WHERE order_id = _order_id
       AND tenant_id = _tenant_id
       AND reason LIKE 'return:%';

    IF v_cutoff IS NULL THEN
        UPDATE public.orders SET status = 'confirmed', rejection_reason = NULL, updated_at = now() WHERE id = _order_id;
        RETURN;
    END IF;

    FOR r IN
        SELECT product_id, variant_id, delta_stock, delta_open_box, reason
          FROM public.inventory_ledger
         WHERE order_id = _order_id
           AND tenant_id = _tenant_id
           AND reason LIKE 'return:%'
           AND created_at >= v_cutoff - INTERVAL '1 second'
    LOOP
        -- F-001: a ledger row written before this fix may name another
        -- tenant's product; never move it, and record nothing for it.
        IF r.variant_id IS NOT NULL THEN
            PERFORM 1 FROM public.product_variants WHERE id = r.variant_id AND tenant_id = _tenant_id;
            IF NOT FOUND THEN CONTINUE; END IF;
        ELSIF r.product_id IS NOT NULL THEN
            PERFORM 1 FROM public.products WHERE id = r.product_id AND tenant_id = _tenant_id;
            IF NOT FOUND THEN CONTINUE; END IF;
        END IF;

        IF r.reason = 'return:write_off' THEN
            IF r.variant_id IS NOT NULL THEN
                UPDATE public.product_variants SET stock_quantity = stock_quantity + (-r.delta_stock)
                 WHERE id = r.variant_id AND tenant_id = _tenant_id;
            ELSIF r.product_id IS NOT NULL THEN
                UPDATE public.products         SET stock_quantity = stock_quantity + (-r.delta_stock)
                 WHERE id = r.product_id AND tenant_id = _tenant_id;
            END IF;
        ELSIF r.reason = 'return:open_box' THEN
            IF r.variant_id IS NOT NULL THEN
                UPDATE public.product_variants
                   SET stock_quantity    = stock_quantity + (-r.delta_stock),
                       open_box_quantity = GREATEST(0, open_box_quantity - r.delta_open_box)
                 WHERE id = r.variant_id AND tenant_id = _tenant_id;
            ELSIF r.product_id IS NOT NULL THEN
                UPDATE public.products
                   SET stock_quantity    = stock_quantity + (-r.delta_stock),
                       open_box_quantity = GREATEST(0, open_box_quantity - r.delta_open_box)
                 WHERE id = r.product_id AND tenant_id = _tenant_id;
            END IF;
        END IF;

        INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
        VALUES (_tenant_id, r.product_id, r.variant_id, _order_id, 0, -r.delta_stock, -r.delta_open_box, 'undo_return:' || r.reason);
    END LOOP;

    UPDATE public.orders
       SET status = 'confirmed',
           rejection_reason = NULL,
           updated_at = now()
     WHERE id = _order_id;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, 'rejected', 'confirmed', now(), 'undo_return', NULL, _tenant_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.undo_return(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.undo_return(uuid,uuid) TO authenticated, service_role;
