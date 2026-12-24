-- Money audit round 1, till findings PT-1, PT-3, PT-11 and the till header of PT-18.
--
-- PT-1  A till sale was saved as an ordinary completed order and got its till
--       login in a second statement. The delivered-order fee and the trial
--       order cap fire on the insert, saw no till login, and charged the shop
--       (55 or 40 IQD a sale) or ended its trial. The order now carries the
--       shop, the till login and the cashier from the insert itself.
--       create_order_atomic takes a till login only when it is live on the
--       caller's own account and shop, and only for a completed shop sale.
-- PT-3  completed_at was stamped on UPDATE only. A till sale is born
--       completed, so it had none and counted for nobody's pay.
-- PT-11 A sale sent again under the same id returned the first sale even when
--       the cashier had changed the cart in between: the extra money sat in
--       the drawer with no sale. Now only the same sale is a replay; a changed
--       one is refused as sale_already_saved, with the saved order's number.
-- PT-18 The till header counts completed sales only, like "Shops now".
--
-- The functions are patched from their live definitions (earlier migrations did
-- the same), so nothing another migration added is lost. No row is changed.

CREATE OR REPLACE FUNCTION pg_temp.patch_fn(_sig text, _edits text[][])
RETURNS void LANGUAGE plpgsql AS $patch$
DECLARE _def text; _i int; _n int;
BEGIN
  _def := pg_get_functiondef(_sig::regprocedure);
  FOR _i IN 1 .. array_length(_edits, 1) LOOP
    _n := (length(_def) - length(replace(_def, _edits[_i][1], ''))) / length(_edits[_i][1]);
    IF _n <> _edits[_i][3]::int THEN
      RAISE EXCEPTION 'patch %: anchor % found % times, expected %', _sig, _i, _n, _edits[_i][3];
    END IF;
    _def := replace(_def, _edits[_i][1], _edits[_i][2]);
  END LOOP;
  EXECUTE _def;
END;
$patch$;

-- ── PT-1: the order is born with its till login ──
SELECT pg_temp.patch_fn('public.create_order_atomic(jsonb,uuid)', ARRAY[
  ARRAY[E'_prime_district jsonb;', E'_prime_district jsonb;\n  _till public.till_sessions%ROWTYPE;', '1'],
  ARRAY[E'  -- F-041: per-tenant',
$new$  -- A till sale names its till login here, not in a later UPDATE: the fee and
  -- trial triggers fire on the insert and skip an order that has one. Taken
  -- only for a completed shop sale (a split or after-sale order built from a
  -- till order's row is not one), and only when the login is live on the
  -- caller's own account, in this shop.
  IF NOT _is_server
     AND NULLIF(_order_data->>'till_session_id', '') IS NOT NULL
     AND _order_data->>'status' = 'completed'
     AND COALESCE((_order_data->>'is_shop_order')::boolean, false)
     AND NOT COALESCE((_order_data->>'is_return')::boolean, false) THEN
    _till := public.till_live_session((_order_data->>'till_session_id')::uuid);
    IF _till.tenant_id IS DISTINCT FROM _tenant_id THEN
      RAISE EXCEPTION 'till_locked' USING ERRCODE = '42501';
    END IF;
    -- The sale is the cashier's, not the device account's.
    _entered_by := _till.cashier_id;
  END IF;

  -- F-041: per-tenant$new$, '1'],
  ARRAY[E'idempotency_key, tenant_id, entered_by,', E'idempotency_key, tenant_id, entered_by, shop_id, till_session_id,', '1'],
  ARRAY[E'_idem, _tenant_id, _entered_by,', E'_idem, _tenant_id, _entered_by, _till.shop_id, _till.id,', '1']
]);

-- ── PT-1 and PT-11: the till's side ──
SELECT pg_temp.patch_fn('public.till_create_sale(uuid,jsonb)', ARRAY[
  ARRAY[$old$    IF v_existing IS NOT NULL THEN
$old$,
$new$    IF v_existing IS NOT NULL THEN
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
$new$, '1'],
  ARRAY[$old$        'source', 'shop',
        'idempotency_key', v_idem
    ), s.tenant_id);
    v_order_id := (v_order->>'id')::uuid;

    -- create_order_atomic records the device account; the sale is the cashier's.
    UPDATE public.orders
       SET entered_by = s.cashier_id, shop_id = s.shop_id, till_session_id = s.id
     WHERE id = v_order_id AND tenant_id = s.tenant_id;
$old$,
$new$        'source', 'shop',
        -- Shop, till login and cashier are on the order from birth (the fee and
        -- trial triggers read them on the insert).
        'till_session_id', s.id,
        'idempotency_key', v_idem
    ), s.tenant_id);
    -- The same sale sent twice at once: the other call saved it while this one
    -- waited its turn. Answer as any retry, with no second set of payments.
    IF COALESCE((v_order->>'idempotent_replay')::boolean, false) THEN
        RETURN public.till_create_sale(p_session_id, p_sale);
    END IF;
    v_order_id := (v_order->>'id')::uuid;
$new$, '1']
]);

-- ── PT-18: a cancelled sale leaves the till header ──
SELECT pg_temp.patch_fn('public.till_overview(uuid)', ARRAY[
  ARRAY[E'AND o.created_at >= v_day_start AND o.deleted_at IS NULL AND o.is_return = false;',
        E'AND o.created_at >= v_day_start AND o.deleted_at IS NULL AND o.is_return = false\n       AND o.status = ''completed'';', '2']
]);

-- ── PT-3: an order born completed has a completion day ──
CREATE OR REPLACE FUNCTION public.set_order_completed_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    IF NEW.status <> 'completed' THEN
        NEW.completed_at := NULL;
    ELSIF TG_OP = 'INSERT' THEN
        -- A row written with its own completion day keeps it (demo seed, restores).
        NEW.completed_at := coalesce(NEW.completed_at, now());
    ELSIF OLD.status IS DISTINCT FROM 'completed' THEN
        NEW.completed_at := now();
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE TRIGGER trg_order_completed_at
    BEFORE INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.set_order_completed_at();
