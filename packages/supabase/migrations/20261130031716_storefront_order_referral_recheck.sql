-- Security week #7, round 3 (G#7 referral race): the checkout asks
-- referral_check ("a friend's code, on this phone's first live order with the
-- store") BEFORE it calls create_storefront_order, outside the store's order
-- lock. Two first orders from one phone placed at once both passed it, and
-- both got the friend's discount.
--
-- The checkout now passes the code it priced in as _order_data.referral
-- ({code}); this function asks referral_check again under the same per-tenant
-- lock the coupon limits use, after the same-key replay and the duplicate
-- guard. The second of two parallel first orders then finds the first and is
-- refused with HINT REFERRAL_NOT_ELIGIBLE: nothing is placed, the shopper is
-- told, and the resend goes through at the full price (its own referral_check
-- now says not_first_order). It is never placed without the discount the
-- form showed.
--
-- Backward compatible: the checkout deployed today sends no referral, and an
-- order without one is checked exactly as before. Body taken from LIVE
-- (pg_get_functiondef, 2026-11-30); only the referral lines are new. Grants
-- restated as live (service role only).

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

  -- The coupon and the referral are this function's to check (and the
  -- coupon's to record); the order row has no place for either.
  _order_data := _order_data - 'coupon' - 'referral';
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

  -- The array-length check matters: an empty product list would make the
  -- "every product is in that order" test vacuously true.
  IF _phone_key IS NOT NULL AND coalesce(array_length(_paid_product_ids, 1), 0) > 0 THEN
    SELECT to_jsonb(o.*) INTO _existing
      FROM public.orders o
     WHERE o.tenant_id = _tenant_id
       AND public.loyalty_phone_key(o.phone) = _phone_key
       AND o.deleted_at IS NULL
       AND coalesce(o.is_test, false) = false
       AND o.status NOT IN ('pending_checkout', 'cancelled', 'rejected')
       AND o.created_at > now() - make_interval(mins => _duplicate_window_minutes)
       AND NOT EXISTS (
         SELECT 1
           FROM unnest(_paid_product_ids) AS wanted(product_id)
          WHERE NOT EXISTS (
            SELECT 1
              FROM jsonb_array_elements(
                     CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END
                   ) AS line(item)
             WHERE line.item->>'product_id' = wanted.product_id::text
          )
       )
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
    SELECT rc.ok INTO _referral_ok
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

  RETURN _result;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_storefront_order(jsonb, uuid, uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_storefront_order(jsonb, uuid, uuid[], integer) TO service_role;
