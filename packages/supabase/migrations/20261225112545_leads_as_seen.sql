-- Order path round 4: leads that went missing or misled.
--
-- L3. A shopper who corrects their number left a live lead, with consent, on
--     the wrong one. A cart now remembers the browser it came from
--     (visitor_key, the store's own visitor cookie), and a new number or an
--     order from the same browser within the hour lets the older carts go.
-- L4. A cart keeps the shop's basket offer: subtotal_iqd is what the shopper
--     saw (goods after the offer) and discount_iqd what the offer took off, as
--     orders.price and orders.discount_amount are.
-- L5. An unfinished checkout wrote order.created, so the bell counted it and
--     rang it like a sale. It is now order.lead.

ALTER TABLE public.abandoned_carts
    ADD COLUMN IF NOT EXISTS discount_iqd integer NOT NULL DEFAULT 0
        CONSTRAINT abandoned_carts_discount_nonneg CHECK (discount_iqd >= 0),
    ADD COLUMN IF NOT EXISTS visitor_key text;
COMMENT ON COLUMN public.abandoned_carts.discount_iqd IS
    'What the shop''s basket offers took off this cart, already out of subtotal_iqd. Whole IQD.';
COMMENT ON COLUMN public.abandoned_carts.visitor_key IS
    'The store''s visitor cookie the cart came with: ties a corrected number to the first one.';
CREATE INDEX IF NOT EXISTS abandoned_carts_visitor_idx
    ON public.abandoned_carts (tenant_id, visitor_key) WHERE visitor_key IS NOT NULL AND recovered_at IS NULL;

-- 1 ---------------------------------------------------------------------------
-- Let go of the carts one browser left under other numbers in the last hour,
-- and trash their cards unless staff already worked on them.
CREATE FUNCTION public.drop_visit_carts(_tenant_id uuid, _visitor_key text, _keep_phone text)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
    _cards uuid[];
    _dropped integer;
BEGIN
    IF _tenant_id IS NULL OR NULLIF(btrim(_visitor_key), '') IS NULL OR _keep_phone IS NULL THEN
        RETURN 0;
    END IF;

    WITH gone AS (
        DELETE FROM public.abandoned_carts c
         WHERE c.tenant_id = _tenant_id
           AND c.visitor_key = _visitor_key
           AND c.recovered_at IS NULL
           AND c.updated_at > now() - interval '1 hour'
           AND public.normalize_phone(c.phone) IS DISTINCT FROM public.normalize_phone(_keep_phone)
        RETURNING c.order_id
    )
    SELECT count(*)::integer, array_agg(g.order_id) FILTER (WHERE g.order_id IS NOT NULL)
      INTO _dropped, _cards
      FROM gone g;

    IF _cards IS NOT NULL THEN
        PERFORM set_config('app.abandoned_cart_internal', 'on', true);
        UPDATE public.orders o
           SET deleted_at = now(),
               abandoned_cart_at = coalesce(o.abandoned_cart_at, o.created_at),
               abandoned_cart_outcome = 'junk_phone',
               abandoned_cart_resolved_at = now()
         WHERE o.id = ANY (_cards)
           AND o.tenant_id = _tenant_id
           AND o.status = 'pending_checkout'
           AND o.deleted_at IS NULL
           AND coalesce(o.contact_count, 0) = 0
           AND o.last_contacted_at IS NULL;
        PERFORM set_config('app.abandoned_cart_internal', 'off', true);
    END IF;

    RETURN _dropped;
END;
$function$;
REVOKE ALL ON FUNCTION public.drop_visit_carts(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.drop_visit_carts(uuid, text, text) TO service_role;

-- 2 ---------------------------------------------------------------------------
DROP FUNCTION public.capture_storefront_cart(uuid, text, jsonb, integer, integer, text, text, text, text, text, text, integer);
CREATE OR REPLACE FUNCTION public.capture_storefront_cart(
    _tenant_id uuid,
    _phone text,
    _items jsonb,
    _subtotal_iqd integer,
    _reopen_after_seconds integer,
    _governorate text DEFAULT NULL,
    _locale text DEFAULT NULL,
    _consent_text_version text DEFAULT NULL,
    _customer_name text DEFAULT NULL,
    _city text DEFAULT NULL,
    _address text DEFAULT NULL,
    _delivery_fee_iqd integer DEFAULT NULL,
    _discount_iqd integer DEFAULT 0,
    _visitor_key text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
    _now timestamptz := now();
    _written uuid;
    _name text := NULLIF(btrim(_customer_name), '');
    _town text := NULLIF(btrim(_city), '');
    _addr text := NULLIF(btrim(_address), '');
BEGIN
    IF _tenant_id IS NULL OR _phone IS NULL OR _items IS NULL OR _subtotal_iqd IS NULL THEN
        RAISE EXCEPTION 'capture_storefront_cart: tenant, phone, items and subtotal are required'
            USING ERRCODE = '22004';
    END IF;
    IF _reopen_after_seconds IS NULL OR _reopen_after_seconds <= 0 THEN
        RAISE EXCEPTION 'capture_storefront_cart: _reopen_after_seconds must be positive'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.abandoned_carts AS c (
        tenant_id, phone, items, subtotal_iqd, governorate, locale,
        consent_at, consent_text_version, customer_name, city, address,
        delivery_fee_iqd, discount_iqd, visitor_key, created_at, updated_at
    )
    VALUES (
        _tenant_id, _phone, _items, _subtotal_iqd, _governorate, _locale,
        CASE WHEN _consent_text_version IS NULL THEN NULL ELSE _now END,
        _consent_text_version, _name, _town, _addr,
        _delivery_fee_iqd, coalesce(_discount_iqd, 0), NULLIF(btrim(_visitor_key), ''), _now, _now
    )
    ON CONFLICT (tenant_id, phone) DO UPDATE SET
        items = EXCLUDED.items,
        subtotal_iqd = EXCLUDED.subtotal_iqd,
        updated_at = EXCLUDED.updated_at,
        -- The fee belongs to the lines and the governorate sent with it.
        delivery_fee_iqd = EXCLUDED.delivery_fee_iqd,
        discount_iqd = EXCLUDED.discount_iqd,
        visitor_key = coalesce(EXCLUDED.visitor_key, c.visitor_key),
        governorate = CASE
            WHEN c.recovered_at IS NULL THEN coalesce(EXCLUDED.governorate, c.governorate)
            ELSE EXCLUDED.governorate
        END,
        locale = CASE
            WHEN c.recovered_at IS NULL THEN coalesce(EXCLUDED.locale, c.locale)
            ELSE EXCLUDED.locale
        END,
        customer_name = CASE
            WHEN c.recovered_at IS NULL THEN coalesce(EXCLUDED.customer_name, c.customer_name)
            ELSE EXCLUDED.customer_name
        END,
        city = CASE
            WHEN c.recovered_at IS NULL THEN coalesce(EXCLUDED.city, c.city)
            ELSE EXCLUDED.city
        END,
        address = CASE
            WHEN c.recovered_at IS NULL THEN coalesce(EXCLUDED.address, c.address)
            ELSE EXCLUDED.address
        END,
        -- The pair moves together (abandoned_carts_consent_pair).
        consent_at = CASE
            WHEN EXCLUDED.consent_at IS NOT NULL THEN EXCLUDED.consent_at
            WHEN c.recovered_at IS NULL THEN c.consent_at
            ELSE NULL
        END,
        consent_text_version = CASE
            WHEN EXCLUDED.consent_at IS NOT NULL THEN EXCLUDED.consent_text_version
            WHEN c.recovered_at IS NULL THEN c.consent_text_version
            ELSE NULL
        END,
        created_at = CASE WHEN c.recovered_at IS NULL THEN c.created_at ELSE EXCLUDED.created_at END,
        reminded_at = CASE WHEN c.recovered_at IS NULL THEN c.reminded_at ELSE NULL END,
        -- Only an open card is still this cart's: once it was swept, trashed or
        -- worked, coming back is a new lead.
        order_id = CASE
            WHEN c.recovered_at IS NULL THEN (
                SELECT o.id FROM public.orders o
                 WHERE o.id = c.order_id AND o.status = 'pending_checkout' AND o.deleted_at IS NULL)
            ELSE NULL
        END,
        recovered_at = NULL
    WHERE c.recovered_at IS NULL
       OR c.recovered_at <= _now - make_interval(secs => _reopen_after_seconds)
    RETURNING c.id INTO _written;

    -- The same visit under another number: the shopper corrected it.
    PERFORM public.drop_visit_carts(_tenant_id, _visitor_key, _phone);

    RETURN _written IS NOT NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.capture_storefront_cart(uuid, text, jsonb, integer, integer, text, text, text, text, text, text, integer, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_storefront_cart(uuid, text, jsonb, integer, integer, text, text, text, text, text, text, integer, integer, text) TO service_role;

-- 3 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.promote_abandoned_carts(_idle_minutes integer DEFAULT 5)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _cart record;
    _existing uuid;
    _items jsonb;
    _order jsonb;
    _linked integer := 0;
BEGIN
    IF _idle_minutes IS NULL OR _idle_minutes < 1 THEN
        RAISE EXCEPTION 'promote_abandoned_carts: _idle_minutes must be at least 1'
            USING ERRCODE = '22023';
    END IF;

    FOR _cart IN
        SELECT c.*
          FROM public.abandoned_carts c
         WHERE c.recovered_at IS NULL
           AND c.order_id IS NULL
           AND c.updated_at <= now() - make_interval(mins => _idle_minutes)
           -- An old cart is not a new lead: its card was swept or trashed, and
           -- the purge that deleted the card emptied order_id.
           AND c.updated_at > now() - interval '14 days'
           -- A shop that takes no orders now (enforce_order_tenant_lifecycle)
           -- keeps its carts until it does.
           AND EXISTS (
               SELECT 1 FROM public.tenants t
                WHERE t.id = c.tenant_id
                  AND (t.plan::text = 'internal'
                       OR (t.status::text NOT IN ('suspended', 'cancelled')
                           AND NOT public.tenant_block_active(t.id, 'new_orders')))
           )
           AND jsonb_typeof(c.items) = 'array'
           AND jsonb_array_length(c.items) > 0
         ORDER BY c.updated_at
         LIMIT 50
         FOR UPDATE SKIP LOCKED
    LOOP
        BEGIN
            -- One live card per phone: a capture whose customer already has an
            -- open abandoned checkout joins it instead of adding a second card.
            SELECT o.id INTO _existing
              FROM public.orders o
             WHERE o.tenant_id = _cart.tenant_id
               AND o.status = 'pending_checkout'
               AND o.deleted_at IS NULL
               AND public.normalize_phone(o.phone) = public.normalize_phone(_cart.phone)
             ORDER BY o.created_at DESC
             LIMIT 1;

            IF _existing IS NULL THEN
                _items := public.abandoned_cart_order_items(_cart.tenant_id, _cart.items);

                _order := public.create_order_atomic(
                    jsonb_build_object(
                        -- orders.customer_name is required; a shopper who left
                        -- before typing a name is shown as such.
                        'customer_name', coalesce(_cart.customer_name, 'بدون اسم'),
                        'phone', _cart.phone,
                        'governorate_code', _cart.governorate,
                        'city', _cart.city,
                        'address_details', _cart.address,
                        'items', _items,
                        'price', _cart.subtotal_iqd,
                        'discount_amount', _cart.discount_iqd,
                        'delivery_fee', coalesce(_cart.delivery_fee_iqd, 0),
                        'status', 'pending_checkout',
                        'payment_status', 'cod',
                        'priority', 'normal',
                        'source', 'storefront',
                        'notes', '[سلة متروكة]'
                    ),
                    _cart.tenant_id
                );
                _existing := (_order->>'id')::uuid;
            END IF;

            UPDATE public.abandoned_carts SET order_id = _existing WHERE id = _cart.id;
            _linked := _linked + 1;
        EXCEPTION WHEN OTHERS THEN
            -- One bad cart must not hold up every other shop's leads.
            RAISE WARNING 'promote_abandoned_carts: cart % skipped: %', _cart.id, SQLERRM;
        END;
    END LOOP;

    -- The shopper came back and typed more after the card was made: an open
    -- card nobody has worked on follows the cart. A card staff edited, called
    -- or moved is theirs and stays as they left it.
    FOR _cart IN
        SELECT c.id, c.order_id, c.subtotal_iqd, c.discount_iqd, c.delivery_fee_iqd, c.governorate, c.customer_name, c.city, c.address,
               public.abandoned_cart_order_items(c.tenant_id, c.items) AS lines
          FROM public.abandoned_carts c
          JOIN public.orders o ON o.id = c.order_id AND o.tenant_id = c.tenant_id
         WHERE c.recovered_at IS NULL
           AND c.updated_at <= now() - make_interval(mins => _idle_minutes)
           AND c.updated_at > o.updated_at
           AND jsonb_typeof(c.items) = 'array'
           AND jsonb_array_length(c.items) > 0
           AND o.status = 'pending_checkout'
           AND o.source = 'storefront'
           AND o.deleted_at IS NULL
           AND coalesce(o.contact_count, 0) = 0
           AND o.last_contacted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM public.order_events e
                            WHERE e.order_id = o.id AND e.kind = 'edit' AND e.actor_id IS NOT NULL)
         ORDER BY c.updated_at
         LIMIT 50
         FOR UPDATE OF c, o SKIP LOCKED
    LOOP
        BEGIN
            UPDATE public.orders o
               SET items            = _cart.lines,
                   price            = _cart.subtotal_iqd,
                   discount_amount  = _cart.discount_iqd,
                   delivery_fee     = coalesce(_cart.delivery_fee_iqd, o.delivery_fee),
                   customer_name    = coalesce(_cart.customer_name, o.customer_name),
                   governorate_code = coalesce(_cart.governorate, o.governorate_code),
                   city             = coalesce(_cart.city, o.city),
                   address_details  = coalesce(_cart.address, o.address_details)
             WHERE o.id = _cart.order_id;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'promote_abandoned_carts: card of cart % not refreshed: %', _cart.id, SQLERRM;
        END;
    END LOOP;

    RETURN _linked;
END;
$function$;
REVOKE ALL ON FUNCTION public.promote_abandoned_carts(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_abandoned_carts(integer) TO service_role;

-- 4 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_order_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_name TEXT; v_avatar TEXT;
BEGIN
    IF NEW.tenant_id IS NULL THEN RETURN NEW; END IF;
    IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
    IF NEW.guide_practice IS TRUE THEN RETURN NEW; END IF;

    SELECT actor_name, actor_avatar INTO v_name, v_avatar
    FROM public.resolve_order_creation_actor(NEW);

    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name, actor_avatar,
        entity_type, entity_id, entity_label, payload, group_key
    ) VALUES (
        NEW.tenant_id,
        -- An unfinished checkout is a lead: its own line, no new-order count or sound.
        CASE WHEN NEW.status = 'pending_checkout' THEN 'order.lead' ELSE 'order.created' END,
        'orders', 'tenant', v_name, v_avatar,
        'order', NEW.id, '#' || NEW.order_id,
        jsonb_build_object('new_status', NEW.status),
        'order:' || NEW.id::text
    );

    RETURN NEW;
END;
$function$;
