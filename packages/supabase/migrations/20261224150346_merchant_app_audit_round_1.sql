-- Merchant app security audit, 24 Dec 2026, round 1: the database part.
-- Every function here starts from the text that was live that day.
SET LOCAL lock_timeout = '3s';

-- 1. A refund or replacement is made by the server only (create_after_sale_order
--    and the split action); its amount stays inside what was sold, and no
--    ordinary order or delivery fee goes below zero. The courier pays out
--    price + delivery_fee, so both are held here.

CREATE OR REPLACE FUNCTION public.orders_after_sale_amount_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_credit    integer;
    v_out_total integer;
    v_has_lines boolean;
    v_price     numeric := coalesce(NEW.price, 0);
    v_fee       numeric := coalesce(NEW.delivery_fee, 0);
BEGIN
    -- auth.role(), not current_user: this function runs as its owner.
    IF auth.role() IS DISTINCT FROM 'authenticated' THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF coalesce(NEW.is_return, false) OR coalesce(NEW.is_replacement, false) THEN
            RAISE EXCEPTION 'A refund or replacement is made from its original order' USING ERRCODE = '42501';
        END IF;
        IF v_price < 0 OR v_fee < 0 THEN
            RAISE EXCEPTION 'An order amount cannot be below zero' USING ERRCODE = '22023';
        END IF;
        RETURN NEW;
    END IF;

    IF coalesce(NEW.is_return, false) IS DISTINCT FROM coalesce(OLD.is_return, false)
       OR coalesce(NEW.is_replacement, false) IS DISTINCT FROM coalesce(OLD.is_replacement, false)
       OR NEW.original_order_id IS DISTINCT FROM OLD.original_order_id THEN
        RAISE EXCEPTION 'What an order returns or replaces is set by the server' USING ERRCODE = '42501';
    END IF;
    IF NEW.price IS NOT DISTINCT FROM OLD.price AND NEW.delivery_fee IS NOT DISTINCT FROM OLD.delivery_fee THEN
        RETURN NEW;
    END IF;
    IF v_fee < 0 AND NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee THEN
        RAISE EXCEPTION 'A delivery fee cannot be below zero' USING ERRCODE = '22023';
    END IF;
    IF NOT (coalesce(NEW.is_return, false) OR coalesce(NEW.is_replacement, false)) THEN
        IF v_price < 0 AND NEW.price IS DISTINCT FROM OLD.price THEN
            RAISE EXCEPTION 'An order amount cannot be below zero' USING ERRCODE = '22023';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.price IS NOT DISTINCT FROM OLD.price THEN
        -- Only the fee moved: it may not turn a refund into a collection.
        IF coalesce(NEW.is_return, false) AND v_price + v_fee > 0 THEN
            RAISE EXCEPTION 'The delivery fee is more than the refund' USING ERRCODE = '22023';
        END IF;
        RETURN NEW;
    END IF;
    IF v_price <> round(v_price) THEN
        RAISE EXCEPTION 'The amount must be whole dinars' USING ERRCODE = '22023';
    END IF;

    SELECT count(*) > 0,
           coalesce(sum(amount) FILTER (WHERE direction = 'back'), 0),
           coalesce(sum(amount) FILTER (WHERE direction = 'out'), 0)
      INTO v_has_lines, v_credit, v_out_total
      FROM public.after_sale_items
     WHERE order_id = NEW.id AND tenant_id = NEW.tenant_id;
    IF NOT v_has_lines THEN
        -- Made before after_sale_items: what the customer paid for the original.
        SELECT greatest(0, round(coalesce(o.price, 0)))::integer INTO v_credit
          FROM public.orders o
         WHERE o.id = NEW.original_order_id AND o.tenant_id = NEW.tenant_id;
        v_credit := coalesce(v_credit, greatest(0, round(-coalesce(OLD.price, 0)))::integer);
        v_out_total := NULL;
    END IF;

    IF coalesce(NEW.is_return, false) THEN
        -- The customer gets -(price + fee): between 0 and what was paid.
        IF v_price + v_fee > 0 OR -v_price > v_credit THEN
            RAISE EXCEPTION 'A refund pays back between 0 and % IQD', greatest(0, v_credit - v_fee)::bigint
                USING ERRCODE = '22023';
        END IF;
    ELSE
        IF v_price < -v_credit OR (v_out_total IS NOT NULL AND v_price > v_out_total) THEN
            RAISE EXCEPTION 'A replacement collects between % and % IQD',
                (v_fee - v_credit)::bigint, coalesce(v_out_total + v_fee, NULL)::bigint
                USING ERRCODE = '22023';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE TRIGGER trg_orders_after_sale_amount_guard
    BEFORE INSERT OR UPDATE OF price, delivery_fee, is_return, is_replacement, original_order_id ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_after_sale_amount_guard();

-- 2. The reply of a new or merged order also carried what each item cost.

CREATE OR REPLACE FUNCTION public.mask_order_margin(p_order jsonb, p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE
        WHEN p_order IS NULL THEN NULL
        WHEN coalesce(auth.role(), 'service_role') = 'service_role' THEN p_order
        WHEN public.is_tenant_admin(p_tenant_id) THEN p_order
        ELSE p_order - ARRAY['product_cost', 'net_profit', 'item_unit_costs', 'shield_excused', 'waseet_merchant_price', 'waseet_company_price']
    END;
$function$;

-- 3. The returns desk takes in only what was on the order, and writes down
--    what it really took off the shelf, so taking it back never adds stock.

CREATE OR REPLACE FUNCTION public.process_return(_order_id uuid, _tenant_id uuid, _reason_label text, _changed_by_name text, _changed_by_avatar text, _destinations jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    d    jsonb;
    pid  uuid;
    vid  uuid;
    qty  integer;
    dest text;
    v_items jsonb;
    v_ordered integer;
    v_routed jsonb := '{}'::jsonb;
    v_key text;
    v_taken integer;
BEGIN

    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD
    SELECT status, tenant_id, items INTO v_prev_status, v_order_tenant, v_items
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    -- Already processed? The order row is locked above, so a concurrent second call
    -- waits here and then sees the first call's ledger rows. Judged by the ledger, not
    -- by status: an order can be 'rejected' for other reasons, and undo_return leaves
    -- the original return:% rows in place and adds undo_return:% rows after them.
    IF coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'return:%'),
           '-infinity'::timestamptz
       ) > coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'undo_return:%'),
           '-infinity'::timestamptz
       ) THEN
        RAISE EXCEPTION 'process_return: order % already processed', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.orders
       SET status = 'rejected',
           rejection_reason = _reason_label,
           last_status_changed_by_name = _changed_by_name,
           last_status_changed_by_avatar = _changed_by_avatar,
           updated_at = now()
     WHERE id = _order_id;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, v_prev_status, 'rejected', now(), _reason_label, _changed_by_name, _tenant_id);

    IF _destinations IS NOT NULL AND jsonb_typeof(_destinations) = 'array' THEN
        FOR d IN SELECT value FROM jsonb_array_elements(_destinations)
        LOOP
            qty  := COALESCE(round((d->>'quantity')::numeric)::integer, 0);
            dest := d->>'dest';
            IF qty <= 0 THEN CONTINUE; END IF;

            vid := NULL; pid := NULL;
            IF nullif(d->>'variant_id','') IS NOT NULL
               AND (d->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                vid := (d->>'variant_id')::uuid;
            ELSIF nullif(d->>'product_id','') IS NOT NULL
                  AND (d->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                pid := (d->>'product_id')::uuid;
            ELSE
                CONTINUE;
            END IF;

            -- F-001: the goods being routed must be this tenant's. Raising
            -- rolls back the whole return, status change included.
            IF vid IS NOT NULL THEN
                PERFORM 1 FROM public.product_variants WHERE id = vid AND tenant_id = _tenant_id;
            ELSE
                PERFORM 1 FROM public.products WHERE id = pid AND tenant_id = _tenant_id;
            END IF;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'process_return: % % does not belong to tenant %',
                    CASE WHEN vid IS NOT NULL THEN 'variant' ELSE 'product' END,
                    coalesce(vid, pid), _tenant_id
                    USING ERRCODE = '42501';
            END IF;

            -- No more pieces than the order holds of it, all lines together.
            -- A line with a variant counts for the variant, as in inv_apply.
            v_key := coalesce(vid, pid)::text;
            SELECT coalesce(sum(round((it->>'quantity')::numeric)), 0)::integer INTO v_ordered
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_items) = 'array' THEN v_items ELSE '[]'::jsonb END) it
             WHERE lower(coalesce(nullif(it->>'variant_id', ''), it->>'product_id')) = v_key;
            v_routed := jsonb_set(v_routed, ARRAY[v_key], to_jsonb(coalesce((v_routed->>v_key)::integer, 0) + qty));
            IF (v_routed->>v_key)::integer > v_ordered THEN
                RAISE EXCEPTION 'process_return: more pieces came back than order % holds', _order_id
                    USING ERRCODE = '22023';
            END IF;

            -- What the shelf can really give: the count never goes below zero.
            v_taken := 0;
            IF dest IN ('write_off', 'open_box') THEN
                IF vid IS NOT NULL THEN
                    SELECT least(qty, greatest(0, coalesce(stock_quantity, 0))) INTO v_taken
                      FROM public.product_variants WHERE id = vid AND tenant_id = _tenant_id FOR UPDATE;
                ELSE
                    SELECT least(qty, greatest(0, coalesce(stock_quantity, 0))) INTO v_taken
                      FROM public.products WHERE id = pid AND tenant_id = _tenant_id FOR UPDATE;
                END IF;
            END IF;

            IF dest = 'write_off' THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants SET stock_quantity = GREATEST(0, stock_quantity - qty)
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products         SET stock_quantity = GREATEST(0, stock_quantity - qty)
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, -v_taken, 0, 'return:write_off');

            ELSIF dest = 'open_box' THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = GREATEST(0, stock_quantity - qty),
                           open_box_quantity = COALESCE(open_box_quantity,0) + qty
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products
                       SET stock_quantity    = GREATEST(0, stock_quantity - qty),
                           open_box_quantity = COALESCE(open_box_quantity,0) + qty
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, -v_taken, qty, 'return:open_box');

            ELSE
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, 0, 0, 'return:restock');
            END IF;
        END LOOP;
    END IF;
END;
$function$;

-- 4. Pausing an admin shuts them out like removing them does, so it needs the
--    same proof (tenant_members_admin_loss_needs_grant, 20261130151323). The
--    app writes the grant in /api/team/member-active.

CREATE OR REPLACE FUNCTION public.set_team_member_active(p_user_id uuid, p_is_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_tenant uuid;
    v_limit integer;
    v_used integer;
    v_grant uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_is_active IS NULL THEN
        RAISE EXCEPTION 'user id and status are required' USING ERRCODE = '22023';
    END IF;
    IF p_user_id = v_uid THEN
        RAISE EXCEPTION 'you cannot change your own active status' USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.user_id = p_user_id
           AND public.is_tenant_admin(tm.tenant_id)
           AND tm.status = 'active'
    ) THEN
        RAISE EXCEPTION 'forbidden: not an admin of this user''s tenant' USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.user_id = p_user_id
           AND NOT public.is_tenant_admin(tm.tenant_id)
    ) THEN
        RAISE EXCEPTION 'forbidden: this user also belongs to a tenant you do not administer'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_profiles up
         WHERE up.id = p_user_id AND up.role = 'super_admin'
    ) THEN
        RAISE EXCEPTION 'forbidden: platform administrators cannot be deactivated here'
            USING ERRCODE = '42501';
    END IF;

    IF NOT p_is_active AND auth.role() IS DISTINCT FROM 'service_role' AND EXISTS (
        SELECT 1 FROM public.tenant_members tm
          JOIN public.user_profiles up ON up.id = tm.user_id
         WHERE tm.user_id = p_user_id AND tm.role = 'admin' AND tm.status = 'active'
           AND coalesce(up.is_active, true)
    ) THEN
        SELECT g.id INTO v_grant
          FROM public.team_admin_grants g
          JOIN public.tenant_members tm
            ON tm.tenant_id = g.tenant_id AND tm.user_id = g.user_id AND tm.role = 'admin' AND tm.status = 'active'
         WHERE g.user_id = p_user_id AND g.granted_by = v_uid AND g.expires_at > now()
         ORDER BY g.created_at
         LIMIT 1
           FOR UPDATE OF g SKIP LOCKED;
        IF v_grant IS NULL THEN
            RAISE EXCEPTION 'pausing a store admin needs the app to check it is you first'
                USING ERRCODE = '42501', HINT = 'ADMIN_NEEDS_STEP_UP';
        END IF;
        DELETE FROM public.team_admin_grants WHERE id = v_grant;
    END IF;

    -- A paused person holds no seat (team_seats_used): bringing one back
    -- needs a free seat on every team they are on.
    IF p_is_active AND EXISTS (
        SELECT 1 FROM public.user_profiles up
         WHERE up.id = p_user_id AND NOT coalesce(up.is_active, true)
    ) THEN
        FOR v_tenant IN
            SELECT tm.tenant_id FROM public.tenant_members tm
             WHERE tm.user_id = p_user_id AND tm.status = 'active'
             ORDER BY tm.tenant_id
        LOOP
            v_limit := public.team_seat_limit(v_tenant);
            CONTINUE WHEN v_limit IS NULL;
            PERFORM pg_advisory_xact_lock(hashtext('team_seats:' || v_tenant::text));
            v_used := public.team_seats_used(v_tenant, p_user_id);
            IF v_used >= v_limit THEN
                RAISE EXCEPTION 'team is full: % of % seats used', v_used, v_limit
                    USING ERRCODE = 'PT402', HINT = 'TEAM_LIMIT';
            END IF;
        END LOOP;
    END IF;

    UPDATE public.user_profiles
       SET is_active = p_is_active,
           updated_at = now()
     WHERE id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'user profile not found' USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

-- 5. Product photos: every member may read the file rows, only someone who
--    may edit products may add, replace or delete a file.

CREATE OR REPLACE FUNCTION public.storage_object_readable(p_bucket text, p_name text, p_owner_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
    v_parts   text[] := string_to_array(p_name, '/');
    v_depth   int    := coalesce(array_length(string_to_array(p_name, '/'), 1), 0);
    v_ref     text;
    v_tenant  uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;

    IF p_bucket = 'product-images' THEN
        IF v_parts[1] IN ('gallery', 'digital', 'note-cards') AND v_depth >= 3 THEN
            v_ref := v_parts[2];
        ELSIF v_parts[1] = 'products' AND v_depth = 2 THEN
            -- products/<productId>-<ts>.<ext> or products/temp-<ts>.<ext>
            v_ref := CASE WHEN v_parts[2] LIKE 'temp-%' THEN 'temp' ELSE left(v_parts[2], 36) END;
        ELSE
            RETURN false;
        END IF;

        IF v_ref = 'temp' THEN
            RETURN p_owner_id IS NOT NULL
               AND p_owner_id = auth.uid()::text
               AND EXISTS (SELECT 1 FROM public.get_user_tenant_ids());
        END IF;
        IF v_ref !~ v_uuid_re THEN
            RETURN false;
        END IF;
        SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = v_ref::uuid;

    ELSE
        RETURN false;
    END IF;

    RETURN v_tenant IS NOT NULL
       AND v_tenant IN (SELECT public.get_user_tenant_ids());
END;
$function$;
REVOKE ALL ON FUNCTION public.storage_object_readable(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.storage_object_readable(text, text, text) TO authenticated, service_role;

ALTER POLICY "Public Read Access for Product Images" ON storage.objects
    USING (bucket_id = 'product-images' AND public.storage_object_readable(bucket_id, name, owner_id));


CREATE OR REPLACE FUNCTION public.storage_object_writable(p_bucket text, p_name text, p_owner_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
    v_parts   text[] := string_to_array(p_name, '/');
    v_depth   int    := coalesce(array_length(string_to_array(p_name, '/'), 1), 0);
    v_ref     text;
    v_tenant  uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;

    IF p_bucket = 'product-images' THEN
        IF v_parts[1] IN ('gallery', 'digital', 'note-cards') AND v_depth >= 3 THEN
            v_ref := v_parts[2];
        ELSIF v_parts[1] = 'products' AND v_depth = 2 THEN
            -- products/<productId>-<ts>.<ext> or products/temp-<ts>.<ext>
            v_ref := CASE WHEN v_parts[2] LIKE 'temp-%' THEN 'temp' ELSE left(v_parts[2], 36) END;
        ELSE
            RETURN false;
        END IF;

        IF v_ref = 'temp' THEN
            RETURN p_owner_id IS NOT NULL
               AND p_owner_id = auth.uid()::text
               AND EXISTS (SELECT 1 FROM public.get_user_tenant_ids() AS t(id)
                            WHERE public.has_tenant_permission(t.id, 'products.edit'));
        END IF;
        IF v_ref !~ v_uuid_re THEN
            RETURN false;
        END IF;
        SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = v_ref::uuid;

    ELSE
        RETURN false;
    END IF;

    RETURN v_tenant IS NOT NULL
       AND v_tenant IN (SELECT public.get_user_tenant_ids())
       AND public.has_tenant_permission(v_tenant, 'products.edit');
END;
$function$;

-- 6. Team chat: nobody joins a channel as its owner, and only its owner or a
--    shop admin changes the channel itself. The app does both through functions.
ALTER POLICY chat_members_self_insert ON public.chat_members
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND role = 'member'
        AND conversation_id IN (
            SELECT c.id FROM public.chat_conversations c
             WHERE c.tenant_id IN (SELECT public.get_user_tenant_ids())
               AND (c.created_by = (SELECT auth.uid()) OR (c.kind = 'channel' AND c.is_private = false))
        )
    );
ALTER POLICY chat_conversations_member_update ON public.chat_conversations
    USING (public.chat_is_member(id) AND public.chat_is_conversation_admin(id))
    WITH CHECK (tenant_id IN (SELECT public.get_user_tenant_ids()));

-- 7. The courier-file log alerts the whole team, so only someone who may make
--    that file writes it.

CREATE OR REPLACE FUNCTION public.log_shipping_export(p_tenant_id uuid, p_company text, p_order_count integer, p_succeeded boolean, p_failure_stage text DEFAULT NULL::text, p_error_message text DEFAULT NULL::text, p_order_ids uuid[] DEFAULT NULL::uuid[], p_courier_name text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF auth.role() = 'service_role' THEN
    RAISE EXCEPTION 'log_shipping_export records what a signed-in operator did; call it as that operator';
  END IF;

  IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT get_user_tenant_ids()) THEN
    RAISE EXCEPTION 'not a member of tenant %', p_tenant_id;
  END IF;

  IF NOT public.has_tenant_permission(p_tenant_id, 'orders.export')
     AND NOT public.has_tenant_permission(p_tenant_id, 'orders.edit') THEN
    RAISE EXCEPTION 'your role cannot export orders' USING ERRCODE = '42501';
  END IF;

  IF public.tenant_is_demo(p_tenant_id) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.shipping_export_log (
    tenant_id, exported_by, company, order_count, succeeded, failure_stage, error_message,
    order_ids, courier_name
  ) VALUES (
    p_tenant_id, auth.uid(), p_company, p_order_count, p_succeeded, p_failure_stage,
    -- A provider message can be long and is not worth storing in full.
    left(p_error_message, 500),
    -- Only orders of this store are remembered, so the history never names
    -- another store's order.
    (SELECT array_agg(DISTINCT o.id)
       FROM public.orders o
      WHERE o.tenant_id = p_tenant_id AND o.id = ANY (p_order_ids)),
    nullif(left(btrim(p_courier_name), 60), '')
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

-- 8. Tables the browser never writes: the server routes do, with their own key.
--    tenant_integrations holds the secret that proves a WhatsApp reply is real.
REVOKE INSERT, UPDATE, DELETE ON public.tenant_integrations FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.delivery_imports, public.delivery_import_items FROM anon, authenticated;
REVOKE DELETE ON public.user_passkeys FROM anon, authenticated;

-- 9. The product limit also sees Restore from the editor, which changes only
--    the status. It runs after trg_products_sync_archive_state (name order),
--    which turns that status into is_archived.
ALTER TRIGGER trg_plan_product_cap ON public.products RENAME TO trg_products_uu_plan_cap;
CREATE OR REPLACE TRIGGER trg_products_uu_plan_cap
    BEFORE INSERT OR UPDATE OF is_archived, is_supply, status ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_product_cap();

-- 10. A till sale is free of the delivered-order fee, but the fee trigger ran
--     before the sale was marked as the till's. Now it is born marked.

CREATE OR REPLACE FUNCTION public.orders_till_server_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND (
       (TG_OP = 'INSERT' AND (NEW.shop_id IS NOT NULL OR NEW.till_session_id IS NOT NULL))
    OR (TG_OP = 'UPDATE' AND (NEW.shop_id IS DISTINCT FROM OLD.shop_id OR NEW.till_session_id IS DISTINCT FROM OLD.till_session_id))
  ) THEN
    RAISE EXCEPTION 'shop_id is set by the till' USING ERRCODE = '42501';
  END IF;
  -- till_create_sale names its session for the one order it is making.
  IF TG_OP = 'INSERT' AND current_user NOT IN ('anon', 'authenticated')
     AND nullif(current_setting('app.till_session_id', true), '') IS NOT NULL THEN
    NEW.till_session_id := current_setting('app.till_session_id', true)::uuid;
  END IF;
  RETURN NEW;
END;
$function$;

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
$function$;
