-- Abandoned carts keep every lead (order path audit round 1: A1, A2, A3, A4, A11).
--
-- A1. A store capture with a phone and no location was kept on purpose by the
--     insert trigger and then trashed within 10 minutes by the sweep, which
--     had no such exemption (32 leads, 3 to 12 Dec). The rule now lives in one
--     place: abandoned_cart_junk_reason takes the order's source.
-- A2. The 30-day purge of trashed cards empties abandoned_carts.order_id, so
--     the cart read as new and came back as a fresh lead a month late. A cart
--     untouched for 14 days (the sweep's own limit) is no longer promoted.
-- A3. A shopper who came back after the card was closed never made a new one,
--     and what was typed after the card was made never reached it. A capture
--     now lets go of a closed card, and the minute job brings an open card
--     that staff have not touched up to what the shopper typed last.
-- A4. The cart keeps the delivery fee checkout would charge, and the card
--     carries it (null = not known yet: the card says 0, as before).
-- A11. One cart that cannot become a card no longer stops the others, and a
--     shop that takes no orders keeps its carts waiting.

ALTER TABLE public.abandoned_carts ADD COLUMN IF NOT EXISTS delivery_fee_iqd integer
    CONSTRAINT abandoned_carts_delivery_fee_nonneg CHECK (delivery_fee_iqd >= 0);
COMMENT ON COLUMN public.abandoned_carts.delivery_fee_iqd IS
    'Delivery fee checkout would charge for this cart, whole IQD. Null: no governorate known yet.';

DROP FUNCTION public.abandoned_cart_junk_reason(text, text, text, text);
CREATE OR REPLACE FUNCTION public.abandoned_cart_junk_reason(
    _phone text, _governorate_code text, _city text, _address text, _source text DEFAULT NULL
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
    SELECT CASE
        WHEN coalesce(public.normalize_phone(_phone), '') !~ '^7[0-9]{9}$' THEN 'junk_phone'
        -- A store capture is a phone typed on the store's own form: kept
        -- without a location, so staff can call and ask.
        WHEN _source IS DISTINCT FROM 'storefront'
             AND _governorate_code IS NULL
             AND coalesce(btrim(_city), '') = ''
             AND coalesce(btrim(_address), '') = '' THEN 'junk_location'
        ELSE NULL
    END;
$function$;
REVOKE ALL ON FUNCTION public.abandoned_cart_junk_reason(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.abandoned_cart_junk_reason(text, text, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.orders_abandoned_cart_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _junk text;
    _real uuid;
BEGIN
    -- Never trust caller-supplied values for these columns.
    NEW.abandoned_cart_at := NULL;
    NEW.abandoned_cart_outcome := NULL;
    NEW.abandoned_cart_resolved_at := NULL;
    NEW.abandoned_cart_resolved_by_name := NULL;
    NEW.abandoned_cart_order_id := NULL;

    IF NEW.status IS DISTINCT FROM 'pending_checkout' OR NEW.tenant_id IS NULL THEN
        RETURN NEW;
    END IF;

    NEW.abandoned_cart_at := coalesce(NEW.created_at, now());
    IF NEW.deleted_at IS NOT NULL THEN
        RETURN NEW;
    END IF;

    _junk := public.abandoned_cart_junk_reason(
        NEW.phone, NEW.governorate_code, NEW.city, NEW.address_details, NEW.source);
    IF _junk IS NOT NULL THEN
        NEW.deleted_at := now();
        NEW.abandoned_cart_outcome := _junk;
        NEW.abandoned_cart_resolved_at := now();
        RETURN NEW;
    END IF;

    -- The customer ordered within 24 h of this checkout: it is the leftover
    -- of that order, not a lead. Measured from the checkout's own time, so a
    -- LightFunnels sync importing old checkouts applies the same rule.
    SELECT o.id INTO _real
    FROM public.orders o
    WHERE o.tenant_id = NEW.tenant_id
      AND o.deleted_at IS NULL
      AND public.normalize_phone(o.phone) = public.normalize_phone(NEW.phone)
      AND o.status <> 'pending_checkout'
      AND o.created_at BETWEEN NEW.abandoned_cart_at - interval '24 hours'
                           AND NEW.abandoned_cart_at + interval '24 hours'
    ORDER BY o.created_at DESC
    LIMIT 1;

    IF _real IS NOT NULL THEN
        NEW.deleted_at := now();
        NEW.abandoned_cart_outcome := 'already_ordered';
        NEW.abandoned_cart_resolved_at := now();
        NEW.abandoned_cart_order_id := _real;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sweep_abandoned_carts(
    _expire_after interval DEFAULT interval '14 days'
)
RETURNS TABLE (tenant_id uuid, outcome text, removed integer)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF _expire_after IS NULL OR _expire_after <= interval '0' THEN
        RAISE EXCEPTION 'sweep_abandoned_carts: _expire_after must be positive'
            USING ERRCODE = '22023';
    END IF;

    PERFORM set_config('app.abandoned_cart_internal', 'on', true);

    RETURN QUERY
    WITH swept AS (
        UPDATE public.orders o
        SET deleted_at = now(),
            abandoned_cart_at = coalesce(o.abandoned_cart_at, o.created_at),
            abandoned_cart_outcome = coalesce(
                public.abandoned_cart_junk_reason(o.phone, o.governorate_code, o.city, o.address_details, o.source),
                'expired'),
            abandoned_cart_resolved_at = now()
        WHERE o.status = 'pending_checkout'
          AND o.deleted_at IS NULL
          AND o.abandoned_cart_outcome IS NULL
          AND coalesce(o.contact_count, 0) = 0
          AND o.last_contacted_at IS NULL
          AND (
              public.abandoned_cart_junk_reason(o.phone, o.governorate_code, o.city, o.address_details, o.source) IS NOT NULL
              OR coalesce(o.abandoned_cart_at, o.created_at) < now() - _expire_after
          )
        RETURNING o.tenant_id, o.abandoned_cart_outcome
    )
    SELECT s.tenant_id, s.abandoned_cart_outcome, count(*)::integer
    FROM swept s
    GROUP BY s.tenant_id, s.abandoned_cart_outcome;

    PERFORM set_config('app.abandoned_cart_internal', 'off', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.sweep_abandoned_carts(interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sweep_abandoned_carts(interval) TO service_role;

-- A cart's lines as the storefront checkout writes them on an order: the price
-- the capture carries, the product's short name, plus the picture, tag colour
-- and option name the order cards show.
CREATE OR REPLACE FUNCTION public.abandoned_cart_order_items(_tenant_id uuid, _lines jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT coalesce(jsonb_agg(
               jsonb_build_object(
                   'product_id', line->>'product_id',
                   'variant_id', NULLIF(line->>'variant_id', ''),
                   -- The merchant's ops name, as a real order snapshots it.
                   'name', coalesce(NULLIF(btrim(p.short_name), ''), p.name, line->>'name'),
                   'variant_name', v.name,
                   'quantity', (line->>'quantity')::integer,
                   'price', (line->>'price')::numeric
               )
               || CASE WHEN p.image_url IS NOT NULL
                       THEN jsonb_build_object('image_url', p.image_url) ELSE '{}'::jsonb END
               || CASE WHEN p.tag_color IS NOT NULL
                       THEN jsonb_build_object('tag_color', p.tag_color) ELSE '{}'::jsonb END
               ORDER BY ord), '[]'::jsonb)
      FROM jsonb_array_elements(_lines) WITH ORDINALITY AS l(line, ord)
      LEFT JOIN public.products p
             ON p.tenant_id = _tenant_id
            AND p.id::text = l.line->>'product_id'
      LEFT JOIN public.product_variants v
             ON v.tenant_id = _tenant_id
            AND v.id::text = NULLIF(l.line->>'variant_id', '');
$function$;
REVOKE ALL ON FUNCTION public.abandoned_cart_order_items(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.abandoned_cart_order_items(uuid, jsonb) TO service_role;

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
        SELECT c.id, c.order_id, c.subtotal_iqd, c.delivery_fee_iqd, c.governorate, c.customer_name, c.city, c.address,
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

DROP FUNCTION public.capture_storefront_cart(uuid, text, jsonb, integer, integer, text, text, text, text, text, text);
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
    _delivery_fee_iqd integer DEFAULT NULL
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
        delivery_fee_iqd, created_at, updated_at
    )
    VALUES (
        _tenant_id, _phone, _items, _subtotal_iqd, _governorate, _locale,
        CASE WHEN _consent_text_version IS NULL THEN NULL ELSE _now END,
        _consent_text_version, _name, _town, _addr,
        _delivery_fee_iqd, _now, _now
    )
    ON CONFLICT (tenant_id, phone) DO UPDATE SET
        items = EXCLUDED.items,
        subtotal_iqd = EXCLUDED.subtotal_iqd,
        updated_at = EXCLUDED.updated_at,
        -- The fee belongs to the lines and the governorate sent with it.
        delivery_fee_iqd = EXCLUDED.delivery_fee_iqd,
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

    RETURN _written IS NOT NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.capture_storefront_cart(uuid, text, jsonb, integer, integer, text, text, text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_storefront_cart(uuid, text, jsonb, integer, integer, text, text, text, text, text, text, integer) TO service_role;
