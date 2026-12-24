-- create_storefront_order: order path audit round 1 (A5, A6, A7).
--
-- 1. Duplicate guard (A7): a second order from one phone inside the window is
--    the same order only when its paid lines (product, variant, quantity, box
--    pieces) and its governorate are the same. It compared product ids only,
--    so a corrected colour, count or governorate was answered with the old
--    order and lost.
-- 2. Points (A5): _order_data.redeem_points is taken in the transaction that
--    places the order. The checkout took them in a call of its own before,
--    so a lost answer could take the points and still charge full price.
-- 3. Follow-ups (A6): the delivery day, the gift and the test mark
--    (_order_data.on_create) and the referral row (_order_data.referral
--    .discount_iqd) are saved in the same transaction. The checkout wrote
--    them after the order, so an order whose answer was lost kept none.
--
-- Backward compatible: the checkout deployed today sends none of the new
-- keys and is served as before, with the narrower guard. Apply BEFORE the
-- storefront that sends them deploys. Body from the repo's newest migration
-- (20261130031716): compare with pg_get_functiondef on LIVE before applying.

-- An order's lines as the shopper chose them, for "is this the same order?".
-- Order of lines does not matter. Left out: a free gift the server added, and
-- an add-on taken after the order.
CREATE OR REPLACE FUNCTION public.storefront_order_lines_key(_items jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(k.line ORDER BY k.line), '[]'::jsonb)
    FROM (
      SELECT jsonb_build_array(
               item->>'product_id',
               NULLIF(item->>'variant_id', ''),
               item->>'quantity',
               (SELECT jsonb_agg(piece->>'product_id' ORDER BY piece->>'product_id')
                  FROM jsonb_array_elements(
                         CASE WHEN jsonb_typeof(item->'box_pieces') = 'array' THEN item->'box_pieces' ELSE '[]'::jsonb END
                       ) AS p(piece))
             ) AS line
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_items) = 'array' THEN _items ELSE '[]'::jsonb END) AS l(item)
       WHERE coalesce(item->>'price', '') <> '0'
         AND NOT (item ? 'added_after_order')
    ) k
$function$;

REVOKE ALL ON FUNCTION public.storefront_order_lines_key(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_order_lines_key(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.create_storefront_order(_order_data jsonb, _tenant_id uuid, _paid_product_ids uuid[], _duplicate_window_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _idem text := NULLIF(_order_data->>'idempotency_key', '');
  _phone_key text := public.loyalty_phone_key(_order_data->>'phone');
  _existing jsonb;
  -- The applied coupon and its limits, from the server's published config
  -- (discountRedemption in packages/shared/src/discount.ts). Absent = no coupon.
  _coupon jsonb := NULLIF(_order_data->'coupon', 'null'::jsonb);
  _coupon_code text;
  _coupon_once boolean;
  _coupon_max integer;
  _coupon_used integer;
  -- The friend's code the checkout priced in ({code}), when it gave one.
  -- Absent = no referral.
  _referral jsonb := NULLIF(_order_data->'referral', 'null'::jsonb);
  _referral_ok boolean;
  _referrer_phone text;
  -- The points the checkout's discount cost, taken with the order.
  _points jsonb := NULLIF(_order_data->'redeem_points', 'null'::jsonb);
  -- What create_order_atomic does not save itself: {scheduled_date, gift,
  -- is_test}, each optional.
  _on_create jsonb := NULLIF(_order_data->'on_create', 'null'::jsonb);
  _paid_lines jsonb;
  _result jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: storefront checkout only' USING ERRCODE = '42501';
  END IF;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'create_storefront_order: _tenant_id is required' USING ERRCODE = '22004';
  END IF;
  IF _duplicate_window_minutes IS NULL OR _duplicate_window_minutes <= 0 THEN
    RAISE EXCEPTION 'create_storefront_order: _duplicate_window_minutes must be positive' USING ERRCODE = '22023';
  END IF;

  -- These are this function's to check and record; create_order_atomic has
  -- no place for them.
  _order_data := _order_data - 'coupon' - 'referral' - 'redeem_points' - 'on_create';
  IF _coupon IS NOT NULL THEN
    IF jsonb_typeof(_coupon) <> 'object'
       OR jsonb_typeof(_coupon->'code_lower') IS DISTINCT FROM 'string'
       OR jsonb_typeof(_coupon->'once_per_phone') IS DISTINCT FROM 'boolean'
       OR coalesce(jsonb_typeof(_coupon->'max_uses'), 'null') NOT IN ('null', 'number') THEN
      RAISE EXCEPTION 'create_storefront_order: coupon must be {code_lower, once_per_phone, max_uses}'
        USING ERRCODE = '22023';
    END IF;
    _coupon_code := _coupon->>'code_lower';
    IF _coupon_code = '' OR length(_coupon_code) > 64 OR _coupon_code <> btrim(_coupon_code) THEN
      RAISE EXCEPTION 'create_storefront_order: coupon code_lower must be a trimmed code' USING ERRCODE = '22023';
    END IF;
    _coupon_once := (_coupon->>'once_per_phone')::boolean;
    IF jsonb_typeof(_coupon->'max_uses') = 'number' THEN
      IF (_coupon->>'max_uses') !~ '^[0-9]{1,9}$' THEN
        RAISE EXCEPTION 'create_storefront_order: coupon max_uses must be a whole number up to 999999999' USING ERRCODE = '22023';
      END IF;
      _coupon_max := (_coupon->>'max_uses')::integer;
    END IF;
    -- Every use is recorded against the buyer's phone, so a coupon order needs
    -- one (the storefront only sends Iraqi mobiles).
    IF _phone_key IS NULL THEN
      RAISE EXCEPTION 'create_storefront_order: a coupon order needs an Iraqi mobile number' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF _referral IS NOT NULL THEN
    IF jsonb_typeof(_referral) <> 'object'
       OR jsonb_typeof(_referral->'code') IS DISTINCT FROM 'string'
       OR btrim(_referral->>'code') = '' THEN
      RAISE EXCEPTION 'create_storefront_order: referral must be {code}' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF _points IS NOT NULL AND (jsonb_typeof(_points) <> 'number' OR (_points #>> '{}') !~ '^[1-9][0-9]{0,8}$') THEN
    RAISE EXCEPTION 'create_storefront_order: redeem_points must be a positive whole number' USING ERRCODE = '22023';
  END IF;
  IF _on_create IS NOT NULL AND jsonb_typeof(_on_create) <> 'object' THEN
    RAISE EXCEPTION 'create_storefront_order: on_create must be an object' USING ERRCODE = '22023';
  END IF;

  -- The same per-tenant lock create_order_atomic takes (re-entrant in this
  -- transaction), so the duplicate check, the coupon count, the referral's
  -- first-order check and the inserts stay one critical section without
  -- serialising other stores' checkouts.
  PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));

  -- A key this tenant has seen is create_order_atomic's to answer: a same-key
  -- resend must get ITS order back as a replay, never a "duplicate". Its
  -- coupon use was recorded when it was placed.
  IF _idem IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders WHERE tenant_id = _tenant_id AND idempotency_key = _idem
  ) THEN
    RETURN public.create_order_atomic(_order_data, _tenant_id);
  END IF;

  -- A repeat is the SAME order again: the same paid lines (product, variant,
  -- quantity and, for a box, its pieces) to the same governorate. A shopper
  -- who corrects the colour, the count or the governorate is placing the
  -- order they meant, and it goes through (the duplicate_order risk flag
  -- still tells staff). On the earlier order, a free gift (price 0) and an
  -- add-on taken after the order do not count: the shopper's form never sent
  -- them. With no paid lines there is nothing to compare.
  IF _phone_key IS NOT NULL AND coalesce(array_length(_paid_product_ids, 1), 0) > 0 THEN
    _paid_lines := public.storefront_order_lines_key(_order_data->'items');
    SELECT to_jsonb(o.*) INTO _existing
      FROM public.orders o
     WHERE o.tenant_id = _tenant_id
       AND public.loyalty_phone_key(o.phone) = _phone_key
       AND o.deleted_at IS NULL
       AND coalesce(o.is_test, false) = false
       AND o.status NOT IN ('pending_checkout', 'cancelled', 'rejected')
       AND o.created_at > now() - make_interval(mins => _duplicate_window_minutes)
       AND o.governorate_code IS NOT DISTINCT FROM (_order_data->>'governorate_code')
       AND _paid_lines <> '[]'::jsonb
       AND public.storefront_order_lines_key(o.items) = _paid_lines
     ORDER BY o.created_at DESC
     LIMIT 1;

    IF _existing IS NOT NULL THEN
      RETURN _existing || jsonb_build_object('idempotent_replay', true, 'duplicate_guard', true);
    END IF;
  END IF;

  -- An unpaid shop's storefront takes its lock allowance, then pauses. The
  -- shopper's phone is already kept by the abandoned-cart capture.
  IF NOT public.take_lock_order_slot(_tenant_id) THEN
    RAISE EXCEPTION 'This store is not taking new orders right now'
      USING ERRCODE = 'P0001', HINT = 'BILLING_PAUSED';
  END IF;

  -- Coupon limits. A refusal rolls back the whole call (the lock slot above
  -- included); the checkout shows the shopper why (COUPON_* hints). Nested
  -- under the coupon test so a checkout without a code never plans a query
  -- on the uses.
  IF _coupon IS NOT NULL THEN
    IF _coupon_once AND EXISTS (
      SELECT 1
        FROM public.coupon_redemptions_counted c
       WHERE c.tenant_id = _tenant_id
         AND c.code_lower = _coupon_code
         AND c.phone_normalized = _phone_key
    ) THEN
      RAISE EXCEPTION 'This phone has already used this coupon'
        USING ERRCODE = 'P0001', HINT = 'COUPON_USED_BY_PHONE';
    END IF;
    -- The total is counted only for a capped code, and only up to the cap:
    -- past it, more rows change nothing.
    IF _coupon_max IS NOT NULL THEN
      SELECT count(*) INTO _coupon_used
        FROM (SELECT 1
                FROM public.coupon_redemptions_counted c
               WHERE c.tenant_id = _tenant_id
                 AND c.code_lower = _coupon_code
               LIMIT _coupon_max) capped;
      IF _coupon_used >= _coupon_max THEN
        RAISE EXCEPTION 'This coupon has no uses left'
          USING ERRCODE = 'P0001', HINT = 'COUPON_USED_UP';
      END IF;
    END IF;
  END IF;

  -- The friend's discount, asked again under the lock: the same rule the
  -- checkout asked before it (the code is this store's, not the buyer's own,
  -- and this phone has no live order here yet), now seeing every order placed
  -- before this one took the lock. A refusal rolls back the whole call, as a
  -- coupon's does.
  IF _referral IS NOT NULL THEN
    SELECT rc.ok, rc.referrer_phone INTO _referral_ok, _referrer_phone
      FROM public.referral_check(_tenant_id, _referral->>'code', _order_data->>'phone') rc;
    IF _referral_ok IS NOT TRUE THEN
      RAISE EXCEPTION 'This referral code is for this phone''s first order only'
        USING ERRCODE = 'P0001', HINT = 'REFERRAL_NOT_ELIGIBLE';
    END IF;
  END IF;

  _result := public.create_order_atomic(_order_data, _tenant_id);

  IF _coupon IS NOT NULL AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    INSERT INTO public.coupon_redemptions (tenant_id, code_lower, phone_normalized, order_id)
    VALUES (_tenant_id, _coupon_code, _phone_key, (_result->>'id')::uuid);
  END IF;

  IF NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    -- Raises insufficient_points when the balance no longer covers it, which
    -- rolls the order back too.
    IF _points IS NOT NULL THEN
      PERFORM public.adjust_customer_points(
        _tenant_id, _order_data->>'phone', -((_points #>> '{}')::integer), 'redeem', (_result->>'id')::uuid);
    END IF;

    -- Who referred this buyer (trg_referral_order_changed pays from it on
    -- delivery). Only a checkout that states the discount it gave has it
    -- recorded here; an older one writes the row itself.
    IF _referral ? 'discount_iqd' THEN
      INSERT INTO public.referrals (tenant_id, order_id, code, referrer_phone, referee_phone, discount_iqd)
      VALUES (_tenant_id, (_result->>'id')::uuid, _referral->>'code', _referrer_phone,
              _order_data->>'phone', round((_referral->>'discount_iqd')::numeric)::integer);
    END IF;

    IF _on_create IS NOT NULL THEN
      UPDATE public.orders o
         SET scheduled_date  = CASE WHEN _on_create ? 'scheduled_date' THEN (_on_create->>'scheduled_date')::date ELSE o.scheduled_date END,
             is_test         = CASE WHEN _on_create->>'is_test' = 'true' THEN true ELSE o.is_test END,
             is_gift         = CASE WHEN _on_create ? 'gift' THEN true ELSE o.is_gift END,
             gift_message    = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'gift_message' ELSE o.gift_message END,
             gift_anonymous  = CASE WHEN _on_create ? 'gift' THEN (_on_create->'gift'->>'gift_anonymous')::boolean ELSE o.gift_anonymous END,
             gift_surprise   = CASE WHEN _on_create ? 'gift' THEN (_on_create->'gift'->>'gift_surprise')::boolean ELSE o.gift_surprise END,
             recipient_name  = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'recipient_name' ELSE o.recipient_name END,
             recipient_phone = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'recipient_phone' ELSE o.recipient_phone END,
             payer           = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'payer' ELSE o.payer END
       WHERE o.id = (_result->>'id')::uuid
         AND o.tenant_id = _tenant_id;
    END IF;
  END IF;

  RETURN _result;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_storefront_order(jsonb, uuid, uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_storefront_order(jsonb, uuid, uuid[], integer) TO service_role;
