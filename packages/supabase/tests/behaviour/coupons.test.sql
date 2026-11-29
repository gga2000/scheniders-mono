-- Behaviour test for discount code use limits (security week #7), run against
-- the newest definitions in packages/supabase/migrations (see run.sh). Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test (create_storefront_order + coupon_redemptions):
--   an order placed with a coupon records one use (store, code, the buyer's
--   phone key, the order) in the same call, and the coupon never reaches
--   create_order_atomic;
--   a once-per-phone code refuses a second order from the same phone, in any
--   spelling of that phone, with hint COUPON_USED_BY_PHONE, and places nothing;
--   a code with a cap refuses once the cap is reached, with hint
--   COUPON_USED_UP; a cap of 0 refuses at once; no cap never refuses;
--   once-per-phone switched off lets the same phone use it again;
--   an order that ends cancelled or rejected before delivery gives its use
--   back, so do a deleted order and a test order; one delivered and then
--   rejected keeps counting;
--   an order merged into another (rejected 'duplicate_merged') keeps its use
--   while the kept order counts, and counts once again on its own after an
--   unmerge; an older merge with no log keeps counting;
--   another store's uses never count, even for the same code and phone;
--   a same-key resend answers its order and records no second use;
--   a store paused for billing still says BILLING_PAUSED;
--   two checkouts at once cannot both take the last use;
--   only the service role writes or reads the uses; the editor's count
--   (coupon_usage_counts) answers members of that store only.

\set ON_ERROR_STOP 1

INSERT INTO public.tenants (id, name) VALUES
  ('40000000-0000-4000-8000-00000000000a', 'Store A'),
  ('40000000-0000-4000-8000-00000000000b', 'Store B');

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- The coupon as the storefront sends it (discountRedemption).
CREATE FUNCTION pg_temp.coupon(p_code text, p_once boolean DEFAULT true, p_max integer DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('code_lower', p_code, 'once_per_phone', p_once, 'max_uses', p_max);
$$;

-- A storefront checkout; returns the order row (or replay) as jsonb. In the
-- public schema so the two-session test's dblink sessions can call it.
CREATE FUNCTION public.test_shop_order(p_tenant uuid, p_phone text, p_coupon jsonb, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_storefront_order(
    jsonb_strip_nulls(jsonb_build_object(
      'phone', p_phone,
      'idempotency_key', coalesce(p_key, gen_random_uuid()::text),
      'items', '[]'::jsonb,
      'coupon', p_coupon)),
    p_tenant, '{}'::uuid[], 10);
$$;
-- The hint a refused checkout raises, or 'placed' when the order went through.
CREATE FUNCTION public.test_shop_refusal(p_tenant uuid, p_phone text, p_coupon jsonb, p_key text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE _hint text;
BEGIN
  PERFORM public.test_shop_order(p_tenant, p_phone, p_coupon, p_key);
  RETURN 'placed';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _hint = PG_EXCEPTION_HINT;
  RETURN coalesce(nullif(_hint, ''), SQLSTATE || ' ' || SQLERRM);
END $$;

CREATE FUNCTION pg_temp.uses(p_tenant uuid, p_code text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.coupon_redemptions WHERE tenant_id = p_tenant AND code_lower = p_code;
$$;
CREATE FUNCTION pg_temp.orders(p_tenant uuid) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.orders WHERE tenant_id = p_tenant;
$$;

-- ---------------------------------------------------------------------------
-- Once per phone (the default for every code).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
  _order jsonb;
  _before bigint;
BEGIN
  _order := public.test_shop_order(_a, '07701234567', pg_temp.coupon('welcome10'));
  PERFORM pg_temp.check(_order->>'id' IS NOT NULL, 'once: the first order is placed');
  PERFORM pg_temp.check(
    (SELECT count(*) = 1 AND bool_and(phone_normalized = '07701234567' AND order_id = (_order->>'id')::uuid)
       FROM public.coupon_redemptions WHERE tenant_id = _a AND code_lower = 'welcome10'),
    'once: the use is recorded against the order and the phone key');
  PERFORM pg_temp.check(NOT ((SELECT received FROM public.orders WHERE id = (_order->>'id')::uuid) ? 'coupon'),
    'once: create_order_atomic never sees the coupon');

  _before := pg_temp.orders(_a);
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '+964 770 123 4567', pg_temp.coupon('welcome10')) = 'COUPON_USED_BY_PHONE',
    'once: the same phone, written another way, is refused');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '٠٧٧٠١٢٣٤٥٦٧', pg_temp.coupon('welcome10')) = 'COUPON_USED_BY_PHONE',
    'once: the same phone in Arabic digits is refused');
  PERFORM pg_temp.check(pg_temp.orders(_a) = _before AND pg_temp.uses(_a, 'welcome10') = 1,
    'once: a refusal places no order and records no use');

  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07801111111', pg_temp.coupon('welcome10')) = 'placed',
    'once: another phone can still use the code');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07701234567', NULL) = 'placed',
    'once: the same phone can still order without the code');

  -- Switched off by the merchant.
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07702222222', pg_temp.coupon('repeat', false)) = 'placed'
      AND public.test_shop_refusal(_a, '07702222222', pg_temp.coupon('repeat', false)) = 'placed'
      AND pg_temp.uses(_a, 'repeat') = 2,
    'once off: the same phone uses the code twice, both recorded');
END $$;

-- ---------------------------------------------------------------------------
-- Total cap.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
BEGIN
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07710000001', pg_temp.coupon('cap2', true, 2)) = 'placed'
      AND public.test_shop_refusal(_a, '07710000002', pg_temp.coupon('cap2', true, 2)) = 'placed',
    'cap: two uses fit a cap of 2');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07710000003', pg_temp.coupon('cap2', true, 2)) = 'COUPON_USED_UP',
    'cap: the third is refused');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07710000004', pg_temp.coupon('cap2', false, 2)) = 'COUPON_USED_UP',
    'cap: the cap holds with once-per-phone off too');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07710000005', pg_temp.coupon('none', true, 0)) = 'COUPON_USED_UP'
      AND pg_temp.uses(_a, 'none') = 0,
    'cap: a cap of 0 refuses at once');
  -- The phone check comes first: a used-up code this phone already used says so.
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07710000001', pg_temp.coupon('cap2', true, 2)) = 'COUPON_USED_BY_PHONE',
    'cap: this phone''s own earlier use is named before the cap');
END $$;

-- ---------------------------------------------------------------------------
-- Only a capped code has its total counted, and only up to the cap: a busy
-- uncapped code costs the checkout nothing per earlier use. Measured as calls
-- of coupon_order_counts (the per-use rule) inside this transaction.
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.rule_calls() RETURNS bigint LANGUAGE sql AS $$
  SELECT coalesce(sum(calls), 0) FROM pg_stat_xact_user_functions
   WHERE schemaname = 'public' AND funcname = 'coupon_order_counts';
$$;

DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
  _before bigint;
BEGIN
  PERFORM set_config('track_functions', 'pl', true);
  PERFORM public.test_shop_order(_a, '07715000001', pg_temp.coupon('busy'));
  PERFORM public.test_shop_order(_a, '07715000002', pg_temp.coupon('busy'));
  PERFORM public.test_shop_order(_a, '07715000003', pg_temp.coupon('busy'));

  _before := pg_temp.rule_calls();
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07715000004', pg_temp.coupon('busy')) = 'placed'
      AND pg_temp.rule_calls() = _before,
    'cost: an uncapped code checks no earlier use of other phones');

  -- The merchant now caps it at 2, below the 4 uses it already has.
  _before := pg_temp.rule_calls();
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07715000005', pg_temp.coupon('busy', true, 2)) = 'COUPON_USED_UP'
      AND pg_temp.rule_calls() - _before = 2,
    'cost: a capped code counts its uses only up to the cap');
END $$;

-- ---------------------------------------------------------------------------
-- What gives a use back.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
  _o jsonb;
BEGIN
  -- Cancelled before delivery.
  _o := public.test_shop_order(_a, '07720000001', pg_temp.coupon('free1'));
  UPDATE public.orders SET status = 'cancelled' WHERE id = (_o->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000001', pg_temp.coupon('free1')) = 'placed',
    'free: a cancelled order gives the phone its use back');
  PERFORM pg_temp.check(pg_temp.uses(_a, 'free1') = 2, 'free: the cancelled use is kept, not deleted');

  -- Rejected before delivery frees a capped use.
  _o := public.test_shop_order(_a, '07720000002', pg_temp.coupon('cap1', true, 1));
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000003', pg_temp.coupon('cap1', true, 1)) = 'COUPON_USED_UP',
    'free: the cap is reached');
  UPDATE public.orders SET status = 'rejected' WHERE id = (_o->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000003', pg_temp.coupon('cap1', true, 1)) = 'placed',
    'free: a rejected order gives its use back to the cap');

  -- An order brought back to life counts again.
  UPDATE public.orders SET status = 'confirmed' WHERE id = (_o->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000002', pg_temp.coupon('cap1', false, 3)) = 'placed'
      AND public.test_shop_refusal(_a, '07720000004', pg_temp.coupon('cap1', false, 3)) = 'COUPON_USED_UP',
    'free: a cancelled order confirmed again counts again');

  -- Deleted and test orders.
  _o := public.test_shop_order(_a, '07720000005', pg_temp.coupon('free2'));
  UPDATE public.orders SET deleted_at = now() WHERE id = (_o->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000005', pg_temp.coupon('free2')) = 'placed',
    'free: a deleted order gives its use back');
  _o := public.test_shop_order(_a, '07720000006', pg_temp.coupon('free3'));
  UPDATE public.orders SET is_test = true WHERE id = (_o->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000006', pg_temp.coupon('free3')) = 'placed',
    'free: a test order (draft view) gives its use back');

  -- Delivered, then rejected: the customer had the discount.
  _o := public.test_shop_order(_a, '07720000007', pg_temp.coupon('kept1'));
  UPDATE public.orders SET status = 'rejected', delivered_at = now() - interval '1 day' WHERE id = (_o->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000007', pg_temp.coupon('kept1')) = 'COUPON_USED_BY_PHONE',
    'kept: an order delivered then rejected keeps its use');
  _o := public.test_shop_order(_a, '07720000008', pg_temp.coupon('kept2'));
  UPDATE public.orders SET status = 'cancelled' WHERE id = (_o->>'id')::uuid;
  INSERT INTO public.order_status_history (order_id, tenant_id, from_status, to_status)
  VALUES ((_o->>'id')::uuid, _a, 'delivered', 'cancelled');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07720000008', pg_temp.coupon('kept2')) = 'COUPON_USED_BY_PHONE',
    'kept: an order whose history shows it delivered keeps its use');
END $$;

-- ---------------------------------------------------------------------------
-- Merged orders. merge_orders_atomic moves the merged-away order's items and
-- discount onto the kept order and sets the merged-away one rejected
-- ('duplicate_merged'): that must not hand the use back. Its use counts while
-- the kept order counts; an unmerge gives it back its own status.
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.counted(p_tenant uuid, p_code text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.coupon_redemptions_counted WHERE tenant_id = p_tenant AND code_lower = p_code;
$$;

DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
  _dup jsonb;
  _keep jsonb;
  _keep2 jsonb;
  _merge jsonb;
  _legacy jsonb;
BEGIN
  -- The shopper orders with the code, then again without it; the merchant
  -- merges the coupon order into the second one.
  _dup := public.test_shop_order(_a, '07725000001', pg_temp.coupon('merge1', true, 1));
  _keep := public.test_shop_order(_a, '07725000001', NULL);
  _merge := public.merge_orders_atomic((_keep->>'id')::uuid, (_dup->>'id')::uuid, _a, 'test');
  PERFORM pg_temp.check(
    (SELECT status = 'rejected' AND rejection_reason = 'duplicate_merged' FROM public.orders WHERE id = (_dup->>'id')::uuid),
    'merge: the merged-away order is rejected as duplicate_merged');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '+964 772 500 0001', pg_temp.coupon('merge1', true, 1)) = 'COUPON_USED_BY_PHONE',
    'merge: a merged-away coupon order still refuses the same phone');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07725000002', pg_temp.coupon('merge1', true, 1)) = 'COUPON_USED_UP',
    'merge: a merged-away coupon order still holds its place in the cap');
  PERFORM pg_temp.check(pg_temp.counted(_a, 'merge1') = 1, 'merge: it counts once');

  -- The use follows the kept order: cancelled before delivery, it frees it.
  UPDATE public.orders SET status = 'cancelled' WHERE id = (_keep->>'id')::uuid;
  PERFORM pg_temp.check(pg_temp.counted(_a, 'merge1') = 0,
    'merge: cancelling the kept order before delivery gives the use back');
  UPDATE public.orders SET status = 'new' WHERE id = (_keep->>'id')::uuid;

  -- Unmerged: the order is its own again and still counts exactly once.
  PERFORM public.unmerge_orders_atomic((_merge->>'merge_log_id')::uuid, _a);
  PERFORM pg_temp.check(
    (SELECT status = 'new' AND rejection_reason IS NULL FROM public.orders WHERE id = (_dup->>'id')::uuid),
    'unmerge: the order gets its own status back');
  PERFORM pg_temp.check(pg_temp.counted(_a, 'merge1') = 1
      AND pg_temp.uses(_a, 'merge1') = 1,
    'unmerge: the use still counts exactly once');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07725000001', pg_temp.coupon('merge1', true, 1)) = 'COUPON_USED_BY_PHONE'
      AND public.test_shop_refusal(_a, '07725000003', pg_temp.coupon('merge1', true, 1)) = 'COUPON_USED_UP',
    'unmerge: the same phone and the cap still see the one use');
  -- The undone merge no longer ties it to the order it was merged into.
  UPDATE public.orders SET status = 'cancelled' WHERE id = (_keep->>'id')::uuid;
  PERFORM pg_temp.check(pg_temp.counted(_a, 'merge1') = 1,
    'unmerge: the other order''s cancellation no longer frees it');

  -- Merged twice over: the use follows the chain to the order that is left.
  _dup := public.test_shop_order(_a, '07725000004', pg_temp.coupon('merge2'));
  _keep := public.test_shop_order(_a, '07725000004', NULL);
  _keep2 := public.test_shop_order(_a, '07725000004', NULL);
  PERFORM public.merge_orders_atomic((_keep->>'id')::uuid, (_dup->>'id')::uuid, _a, 'test');
  PERFORM public.merge_orders_atomic((_keep2->>'id')::uuid, (_keep->>'id')::uuid, _a, 'test');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07725000004', pg_temp.coupon('merge2')) = 'COUPON_USED_BY_PHONE',
    'merge chain: the use counts while the last kept order counts');
  UPDATE public.orders SET status = 'rejected' WHERE id = (_keep2->>'id')::uuid;
  PERFORM pg_temp.check(pg_temp.counted(_a, 'merge2') = 0,
    'merge chain: rejecting the last kept order before delivery gives it back');

  -- A merge from before merges were logged names no kept order: it keeps counting.
  _legacy := public.test_shop_order(_a, '07725000005', pg_temp.coupon('merge3'));
  UPDATE public.orders SET status = 'rejected', rejection_reason = 'duplicate_merged', is_archived = true
   WHERE id = (_legacy->>'id')::uuid;
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07725000005', pg_temp.coupon('merge3')) = 'COUPON_USED_BY_PHONE',
    'merge: an unlogged older merge keeps its use');

  -- A plain rejection still frees it (the rule is the merge, not the status).
  _legacy := public.test_shop_order(_a, '07725000006', pg_temp.coupon('merge4'));
  UPDATE public.orders SET status = 'rejected', rejection_reason = 'out_of_stock' WHERE id = (_legacy->>'id')::uuid;
  PERFORM pg_temp.check(pg_temp.counted(_a, 'merge4') = 0,
    'merge: another rejection reason still gives the use back');
END $$;

-- ---------------------------------------------------------------------------
-- Other stores, replays, billing pause, malformed input.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
  _b constant uuid := '40000000-0000-4000-8000-00000000000b';
  _o jsonb;
  _r jsonb;
BEGIN
  -- welcome10 is used by 07701234567 in store A and capped there.
  PERFORM pg_temp.check(public.test_shop_refusal(_b, '07701234567', pg_temp.coupon('welcome10', true, 1)) = 'placed',
    'tenants: store A''s use of the same code and phone does not count in store B');
  PERFORM pg_temp.check(public.test_shop_refusal(_b, '07709999999', pg_temp.coupon('cap2', true, 1)) = 'placed',
    'tenants: store A''s two cap2 uses do not count against store B''s cap');
  PERFORM pg_temp.check(public.test_shop_refusal(_b, '07709999998', pg_temp.coupon('welcome10', true, 1)) = 'COUPON_USED_UP'
      AND pg_temp.uses(_a, 'welcome10') = 2 AND pg_temp.uses(_b, 'welcome10') = 1,
    'tenants: store B''s own cap counts only store B''s uses');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07709999998', pg_temp.coupon('welcome10', true, 3)) = 'placed',
    'tenants: store B''s use does not count in store A');

  -- A same-key resend of a placed coupon order.
  _o := public.test_shop_order(_a, '07730000001', pg_temp.coupon('replay'), 'key-replay-1');
  _r := public.test_shop_order(_a, '07730000001', pg_temp.coupon('replay'), 'key-replay-1');
  PERFORM pg_temp.check((_r->>'idempotent_replay')::boolean AND _r->>'id' = _o->>'id' AND pg_temp.uses(_a, 'replay') = 1,
    'replay: the resend answers its order, unrefused, with one use');

  -- No coupon: nothing recorded (the code deployed before this migration).
  PERFORM pg_temp.check(
    (SELECT count(*) FROM public.coupon_redemptions r JOIN public.orders o ON o.id = r.order_id
      WHERE o.phone = '07701234567' AND o.tenant_id = _a) = 1,
    'no coupon: an order without one records nothing');

  -- Billing pause still wins.
  PERFORM set_config('test.paused', _a::text, false);
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07701234567', pg_temp.coupon('welcome10')) = 'BILLING_PAUSED',
    'paused: a paused store says so, whatever the coupon');
  PERFORM set_config('test.paused', '', false);

  -- Malformed coupons are refused, never placed without a check.
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07740000001', '{"code_lower": "x"}') LIKE '22023 %',
    'input: a coupon without its limits is refused');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07740000001', pg_temp.coupon('x', true, -1)) LIKE '22023 %'
      AND public.test_shop_refusal(_a, '07740000001', '{"code_lower": "x", "once_per_phone": true, "max_uses": 1.5}') LIKE '22023 %',
    'input: a cap that is not a whole number is refused');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07740000001', pg_temp.coupon(' x')) LIKE '22023 %'
      AND public.test_shop_refusal(_a, '07740000001', pg_temp.coupon('')) LIKE '22023 %',
    'input: an untrimmed or empty code is refused');
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '0770', pg_temp.coupon('x')) LIKE '22023 %',
    'input: a coupon order needs a mobile number');
  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM public.orders WHERE phone IN ('07740000001', '0770')),
    'input: no malformed coupon placed an order');
END $$;

-- ---------------------------------------------------------------------------
-- Who may touch the uses.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _a constant uuid := '40000000-0000-4000-8000-00000000000a';
  _counts jsonb;
  _err text;
BEGIN
  PERFORM pg_temp.check((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.coupon_redemptions'::regclass),
    'grants: row level security is on');
  PERFORM pg_temp.check(
    NOT has_table_privilege('anon', 'public.coupon_redemptions', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.coupon_redemptions', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.coupon_redemptions', 'INSERT')
    AND NOT has_table_privilege('anon', 'public.coupon_redemptions_counted', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.coupon_redemptions_counted', 'SELECT')
    AND has_table_privilege('service_role', 'public.coupon_redemptions', 'INSERT'),
    'grants: no browser role reads or writes the uses');
  PERFORM pg_temp.check(
    NOT has_function_privilege('anon', 'public.create_storefront_order(jsonb,uuid,uuid[],integer)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.create_storefront_order(jsonb,uuid,uuid[],integer)', 'EXECUTE')
    AND has_function_privilege('service_role', 'public.create_storefront_order(jsonb,uuid,uuid[],integer)', 'EXECUTE'),
    'grants: create_storefront_order stays service-role only');
  PERFORM pg_temp.check(
    NOT has_function_privilege('anon', 'public.coupon_usage_counts(uuid)', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.coupon_usage_counts(uuid)', 'EXECUTE'),
    'grants: the editor count is for signed-in members, not the public');

  -- A browser caller cannot place a storefront order.
  PERFORM set_config('test.role', 'authenticated', false);
  PERFORM pg_temp.check(public.test_shop_refusal(_a, '07750000001', pg_temp.coupon('x')) LIKE '42501 %',
    'callers: only the service role checks out');
  PERFORM set_config('test.role', '', false);

  -- The editor count: members of store A see store A's counted uses only.
  PERFORM set_config('test.uid', '50000000-0000-4000-8000-000000000001', false);
  PERFORM set_config('test.member_of', _a::text, false);
  SELECT jsonb_object_agg(code_lower, used) INTO _counts FROM public.coupon_usage_counts(_a);
  PERFORM pg_temp.check((_counts->>'welcome10')::int = 3 AND (_counts->>'cap2')::int = 2
      AND (_counts->>'free1')::int = 1 AND (_counts->>'cap1')::int = 3 AND NOT _counts ? 'none',
    'count: the editor sees the uses that count, by code');
  BEGIN
    PERFORM * FROM public.coupon_usage_counts('40000000-0000-4000-8000-00000000000b');
    _err := 'none';
  EXCEPTION WHEN insufficient_privilege THEN _err := '42501';
  END;
  PERFORM pg_temp.check(_err = '42501', 'count: a member of store A cannot read store B''s counts');
  PERFORM set_config('test.uid', '', false);
  BEGIN
    PERFORM * FROM public.coupon_usage_counts(_a);
    _err := 'none';
  EXCEPTION WHEN insufficient_privilege THEN _err := '42501';
  END;
  PERFORM pg_temp.check(_err = '42501', 'count: nobody signed in reads nothing');
  PERFORM set_config('test.member_of', '', false);
END $$;

-- ---------------------------------------------------------------------------
-- Two checkouts at once. Session A places an order with the last use and holds
-- its transaction open; session B, same store and code, must wait on the
-- store's order lock and, once A commits, be refused. Before this rule there
-- was no count at all; a count read outside the lock would let both through.
-- The tenants and earlier orders are committed, so both sessions see them.
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE _tries integer := 0;
BEGIN
  WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = p_pid AND NOT granted) LOOP
    _tries := _tries + 1;
    IF _tries > 200 THEN RAISE EXCEPTION 'FAIL %: session B never waited on session A', p_label; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END $$;

CREATE EXTENSION IF NOT EXISTS dblink;

DO $$
DECLARE
  _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
      current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
  _call constant text := 'SELECT public.test_shop_refusal(''40000000-0000-4000-8000-00000000000a'', %L, %L::jsonb)';
  _b_pid integer;
  _a_out text;
  _b_out text;
BEGIN
  PERFORM dblink_connect('a', _conn);
  PERFORM dblink_connect('b', _conn);
  SELECT pid INTO _b_pid FROM dblink('b', 'SELECT pg_backend_pid()') AS t(pid integer);

  -- The last use of a capped code, two different phones.
  PERFORM dblink_exec('a', 'BEGIN');
  SELECT r INTO _a_out FROM dblink('a', format(_call, '07760000001', pg_temp.coupon('race', true, 1))) AS t(r text);
  PERFORM dblink_send_query('b', format(_call, '07760000002', pg_temp.coupon('race', true, 1)));
  PERFORM pg_temp.wait_for(_b_pid, 'last use');
  PERFORM dblink_exec('a', 'COMMIT');
  SELECT r INTO _b_out FROM dblink_get_result('b') AS t(r text);
  PERFORM * FROM dblink_get_result('b') AS t(r text);
  PERFORM pg_temp.check(_a_out = 'placed', 'two at once: the first checkout takes the last use');
  PERFORM pg_temp.check(_b_out = 'COUPON_USED_UP', 'two at once: the second waits, then finds no use left');
  PERFORM pg_temp.check(pg_temp.uses('40000000-0000-4000-8000-00000000000a', 'race') = 1,
    'two at once: one use recorded');

  -- One phone, a once-per-phone code, two tabs.
  PERFORM dblink_exec('a', 'BEGIN');
  SELECT r INTO _a_out FROM dblink('a', format(_call, '07760000003', pg_temp.coupon('race2'))) AS t(r text);
  PERFORM dblink_send_query('b', format(_call, '0776 000 0003', pg_temp.coupon('race2')));
  PERFORM pg_temp.wait_for(_b_pid, 'same phone');
  PERFORM dblink_exec('a', 'COMMIT');
  SELECT r INTO _b_out FROM dblink_get_result('b') AS t(r text);
  PERFORM * FROM dblink_get_result('b') AS t(r text);
  PERFORM pg_temp.check(_a_out = 'placed' AND _b_out = 'COUPON_USED_BY_PHONE',
    'two at once: the same phone in two tabs gets the code once');

  -- A first checkout that fails after its insert leaves no use behind.
  PERFORM dblink_exec('a', 'BEGIN');
  SELECT r INTO _a_out FROM dblink('a', format(_call, '07760000004', pg_temp.coupon('race3', true, 1))) AS t(r text);
  PERFORM dblink_send_query('b', format(_call, '07760000005', pg_temp.coupon('race3', true, 1)));
  PERFORM pg_temp.wait_for(_b_pid, 'rolled back');
  PERFORM dblink_exec('a', 'ROLLBACK');
  SELECT r INTO _b_out FROM dblink_get_result('b') AS t(r text);
  PERFORM * FROM dblink_get_result('b') AS t(r text);
  PERFORM pg_temp.check(_a_out = 'placed' AND _b_out = 'placed'
      AND pg_temp.uses('40000000-0000-4000-8000-00000000000a', 'race3') = 1,
    'two at once: a rolled-back first order frees the use for the second');

  PERFORM dblink_disconnect('a');
  PERFORM dblink_disconnect('b');
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS status;
