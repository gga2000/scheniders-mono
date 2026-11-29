-- Discount codes get use limits (security week, item #7; Ali's pick: each
-- customer once by phone, on by default for every code including old ones,
-- plus an optional total cap).
--
-- Until now a code worked forever, for anyone, any number of times: the
-- checkout re-priced the coupon but recorded nothing, so there was nothing to
-- count. From here every storefront order placed with a coupon writes one
-- coupon_redemptions row, and create_storefront_order counts those rows before
-- it places the next one.
--
-- The check and the write happen inside create_storefront_order, under the
-- per-tenant advisory lock it (and create_order_atomic) already take, in the
-- same transaction as the order insert. Two checkouts of the same store wait
-- for each other there, so two parallel orders can never both take the last
-- use, and a refused or failed order leaves no row.
--
-- The storefront sends the coupon in _order_data as
--   "coupon": {"code_lower": "welcome10", "once_per_phone": true, "max_uses": 200 | null}
-- (packages/shared/src/discount.ts discountRedemption). The limits come from
-- the store's PUBLISHED config, read by the server; the browser never sends
-- them. The key is taken out before create_order_atomic sees _order_data.
-- Without the key nothing is checked or recorded: the code deployed before
-- this migration keeps working unchanged.
--
-- Which uses count (coupon_order_counts, through coupon_redemptions_counted):
-- an order that ends cancelled or rejected before it was delivered gives its
-- use back; so does a deleted order and a test order (draft view). An order
-- merged into another (merge_orders_atomic sets it rejected with
-- rejection_reason 'duplicate_merged' and moves its discount onto the kept
-- order) keeps its use for as long as the kept order counts; an unmerge
-- (unmerge_orders_atomic) gives it back its own status and its own rule. The
-- rows are never deleted for any of that: the count leaves them out, so an
-- order that comes back to life counts again.
--
-- The phone is the order's, keyed with loyalty_phone_key: the same key this
-- function's duplicate guard, referral_check, the loyalty ledger and the order
-- lookup use for "the same customer" ('07XXXXXXXXX'; for any Iraqi mobile it is
-- '0' || normalize_phone_for_search, the key the customers pages group by).
--
-- The editor shows "used 37 times of 200" through coupon_usage_counts, a
-- member-checked read like capi_token_status. The table itself has no browser
-- grants.

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- The merchant's configured code, trimmed and lower-cased (discountCodeKey
    -- of the matched definition): codes are case-insensitive, so a code saved
    -- as WELCOME10 and one saved as welcome10 share their uses.
    code_lower       text NOT NULL CHECK (code_lower <> '' AND length(code_lower) <= 64),
    -- loyalty_phone_key of the order's phone.
    phone_normalized text NOT NULL CHECK (phone_normalized ~ '^07[0-9]{9}$'),
    order_id         uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    created_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT coupon_redemptions_tenant_code_order_key UNIQUE (tenant_id, code_lower, order_id)
);

-- The total count reads (tenant_id, code_lower), a prefix of the unique index
-- above; the once-per-phone count reads this one; the order index serves the
-- cascade when an order row is removed.
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_tenant_code_phone
    ON public.coupon_redemptions (tenant_id, code_lower, phone_normalized);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_order
    ON public.coupon_redemptions (order_id);

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
-- No policies: only the service role (and the SECURITY DEFINER functions
-- below) read or write it.
REVOKE ALL ON TABLE public.coupon_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.coupon_redemptions TO service_role;

-- One rule for "this order's coupon use still counts", shared by the
-- checkout's check and the editor's count.
CREATE OR REPLACE FUNCTION public.coupon_order_counts(_order_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _o record;
  _keep uuid;
  _hops integer := 0;
BEGIN
  LOOP
    SELECT o.id, o.status, o.rejection_reason, o.deleted_at, o.is_test, o.delivered_at
      INTO _o
      FROM public.orders o
     WHERE o.id = _order_id AND o.tenant_id = _tenant_id;
    IF NOT FOUND THEN
      RETURN false;
    END IF;

    IF _o.status IN ('cancelled', 'rejected') AND _o.rejection_reason = 'duplicate_merged' THEN
      -- Merged away: its items and its discount now sit on the kept order,
      -- so the use counts while that order counts (which may itself have been
      -- merged into a third).
      SELECT l.keep_order_id INTO _keep
        FROM public.order_merge_log l
       WHERE l.archive_order_id = _o.id
         AND l.tenant_id = _tenant_id
         AND l.undone_at IS NULL
       ORDER BY l.merged_at DESC
       LIMIT 1;
      -- A merge from before merges were logged names no kept order, and no
      -- real chain is 20 merges long: either way the use keeps counting.
      IF _keep IS NULL OR _hops >= 20 THEN
        RETURN true;
      END IF;
      _order_id := _keep;
      _hops := _hops + 1;
    ELSE
      RETURN _o.deleted_at IS NULL
         AND NOT coalesce(_o.is_test, false)
         AND (_o.status NOT IN ('cancelled', 'rejected')
              OR public.order_was_delivered(_o.id, _o.delivered_at));
    END IF;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.coupon_order_counts(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coupon_order_counts(uuid, uuid) TO service_role;

CREATE OR REPLACE VIEW public.coupon_redemptions_counted
WITH (security_invoker = true) AS
SELECT r.tenant_id, r.code_lower, r.phone_normalized, r.order_id, r.created_at
  FROM public.coupon_redemptions r
 WHERE public.coupon_order_counts(r.order_id, r.tenant_id);

REVOKE ALL ON TABLE public.coupon_redemptions_counted FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.coupon_redemptions_counted TO service_role;

-- From the live body (pg_get_functiondef, 2026-11-29). New: the coupon check
-- before create_order_atomic and the redemption row after it.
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
  _result jsonb;
BEGIN
  IF coalesce(auth.role(), 'service_role') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: storefront checkout only' USING ERRCODE = '42501';
  END IF;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'create_storefront_order: _tenant_id is required' USING ERRCODE = '22004';
  END IF;
  IF _duplicate_window_minutes IS NULL OR _duplicate_window_minutes <= 0 THEN
    RAISE EXCEPTION 'create_storefront_order: _duplicate_window_minutes must be positive' USING ERRCODE = '22023';
  END IF;

  -- The coupon is this function's to check and record; the order row has no
  -- place for it.
  _order_data := _order_data - 'coupon';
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

  -- The same per-tenant lock create_order_atomic takes (re-entrant in this
  -- transaction), so the duplicate check, the coupon count and the inserts
  -- stay one critical section without serialising other stores' checkouts.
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

-- How many counted uses each code of a store has, for the discounts screen.
-- Members of the store only, like capi_token_status.
CREATE OR REPLACE FUNCTION public.coupon_usage_counts(p_tenant_id uuid)
 RETURNS TABLE(code_lower text, used integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.code_lower, count(*)::integer
      FROM public.coupon_redemptions_counted c
     WHERE c.tenant_id = p_tenant_id
     GROUP BY c.code_lower;
END;
$function$;

REVOKE ALL ON FUNCTION public.coupon_usage_counts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.coupon_usage_counts(uuid) TO authenticated, service_role;
