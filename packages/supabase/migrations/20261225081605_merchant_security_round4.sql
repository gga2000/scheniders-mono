-- Security audit round 4 (Ali, 25 Dec 2026).
-- 1. Order trash is for admins (an admin can still give one person the permission).
-- 2. The till's "Returns and refunds" permission works: till_refund.
-- 3. A shop whose trial ended counts the orders it types in with the store's
--    orders, in the same lock allowance (was: only the store's).
-- 4. The "below cost" refusal no longer gives a product's cost away.
SET lock_timeout = '3s';

-- ── 1. Trash ────────────────────────────────────────────────────────────────
DELETE FROM public.role_permissions WHERE role = 'employee' AND permission = 'orders.delete';

-- ── 2. Till refunds ─────────────────────────────────────────────────────────
ALTER TABLE public.till_approvals DROP CONSTRAINT till_approvals_purpose_check;
ALTER TABLE public.till_approvals ADD CONSTRAINT till_approvals_purpose_check
    CHECK (purpose IS NULL OR purpose IN ('sale', 'payout', 'tester', 'refund'));
ALTER TABLE public.till_events DROP CONSTRAINT till_events_kind_check;
ALTER TABLE public.till_events ADD CONSTRAINT till_events_kind_check
    CHECK (kind IN ('line_removed', 'price_changed', 'discount_approved', 'payout', 'refund'));

CREATE OR REPLACE FUNCTION public.till_approve(p_session_id uuid, p_manager_id uuid, p_pin text, p_max_off bigint DEFAULT NULL::bigint, p_purpose text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_result text;
    v_id uuid;
BEGIN
    s := public.till_live_session(p_session_id);
    IF p_manager_id IS NULL OR NOT public.till_member_can(s.tenant_id, p_manager_id, 'shops.manage') THEN
        RETURN jsonb_build_object('result', 'not_manager');
    END IF;
    IF p_max_off IS NOT NULL AND p_max_off < 0 THEN
        RAISE EXCEPTION 'max_off must be 0 or more' USING ERRCODE = '22023';
    END IF;
    IF p_purpose IS NULL OR p_purpose NOT IN ('sale', 'payout', 'tester', 'refund') THEN
        RAISE EXCEPTION 'unknown approval purpose' USING ERRCODE = '22023';
    END IF;
    v_result := public.check_till_pin(s.tenant_id, p_manager_id, p_pin);
    IF v_result <> 'ok' THEN
        RETURN jsonb_build_object('result', v_result);
    END IF;
    INSERT INTO public.till_approvals (tenant_id, session_id, manager_id, expires_at, max_off, purpose)
    VALUES (s.tenant_id, s.id, p_manager_id, now() + interval '15 minutes', p_max_off, p_purpose)
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('result', 'ok', 'approval_id', v_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.till_sales_today(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_day_start timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad')) AT TIME ZONE 'Asia/Baghdad';
    v jsonb;
BEGIN
    s := public.till_live_session(p_session_id);
    SELECT COALESCE(jsonb_agg(x ORDER BY x->>'created_at' DESC), '[]'::jsonb) INTO v
      FROM (
        SELECT jsonb_build_object(
                 'id', o.id,
                 'order_id', o.order_id,
                 'created_at', o.created_at,
                 'total', o.price,
                 'is_return', COALESCE(o.is_return, false),
                 'discount', COALESCE(o.discount_amount, 0),
                 'customer_name', NULLIF(o.customer_name, ''),
                 'phone', NULLIF(o.phone, ''),
                 'items', CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END,
                 'cashier', COALESCE(NULLIF(tm.display_name, ''), ''),
                 'payments', COALESCE((
                     SELECT jsonb_agg(jsonb_build_object('method', p.method, 'amount', p.amount, 'tendered', p.tendered) ORDER BY p.created_at)
                       FROM public.order_payments p WHERE p.order_id = o.id AND p.tenant_id = s.tenant_id
                 ), '[]'::jsonb)
               ) AS x
          FROM public.orders o
          LEFT JOIN public.user_profiles tm ON tm.id = o.entered_by
         WHERE o.tenant_id = s.tenant_id AND o.shop_id = s.shop_id
           AND o.created_at >= v_day_start AND o.deleted_at IS NULL
         ORDER BY o.created_at DESC
         LIMIT 200
      ) rows;
    RETURN v;
END;
$function$;

CREATE OR REPLACE FUNCTION public.till_find_sale(p_session_id uuid, p_order_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v jsonb;
BEGIN
    s := public.till_live_session(p_session_id);
    IF p_order_id IS NULL OR p_order_id !~ '^[0-9]{6,20}$' THEN
        RETURN NULL;
    END IF;
    SELECT jsonb_build_object(
             'id', o.id,
             'order_id', o.order_id,
             'created_at', o.created_at,
             'total', o.price,
             'is_return', COALESCE(o.is_return, false),
             'discount', COALESCE(o.discount_amount, 0),
             'customer_name', NULLIF(o.customer_name, ''),
             'phone', NULLIF(o.phone, ''),
             'items', CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END,
             'cashier', COALESCE(NULLIF(tm.display_name, ''), ''),
             'shop_id', o.shop_id,
             'payments', COALESCE((
                 SELECT jsonb_agg(jsonb_build_object('method', p.method, 'amount', p.amount, 'tendered', p.tendered) ORDER BY p.created_at)
                   FROM public.order_payments p WHERE p.order_id = o.id AND p.tenant_id = s.tenant_id
             ), '[]'::jsonb)
           ) INTO v
      FROM public.orders o
      LEFT JOIN public.user_profiles tm ON tm.id = o.entered_by
     WHERE o.tenant_id = s.tenant_id AND o.order_id = p_order_id
       AND o.is_shop_order AND o.shop_id IS NOT NULL AND o.deleted_at IS NULL;
    RETURN v;
END;
$function$;

-- What the open cashier may do with returns, so the till shows the button and
-- asks for the PIN before it sends. till_refund checks it all again.
CREATE OR REPLACE FUNCTION public.till_refund_rule(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_settings public.till_settings%ROWTYPE;
BEGIN
    s := public.till_live_session(p_session_id);
    SELECT * INTO v_settings FROM public.till_settings WHERE tenant_id = s.tenant_id;
    RETURN jsonb_build_object(
        'can_refund', public.till_member_can(s.tenant_id, s.cashier_id, 'till.sell')
                      AND public.till_member_can(s.tenant_id, s.cashier_id, 'till.refund'),
        'is_manager', public.till_member_can(s.tenant_id, s.cashier_id, 'shops.manage'),
        'pin_always', COALESCE(v_settings.pin_for_refunds, true),
        'return_days', COALESCE(v_settings.return_days, 7));
END;
$function$;
REVOKE ALL ON FUNCTION public.till_refund_rule(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.till_refund_rule(uuid) TO authenticated, service_role;

-- Cash back for a till sale, in one step: the refund order, the pieces back on
-- the shelf (or written off) and the till log. Only our server calls it, with
-- the signed-in user it verified (refund orders are made by the server only).
-- The cashier needs till.refund. A manager's PIN is also needed when the shop's
-- rule asks for one, or the sale is older than the shop's return days.
CREATE OR REPLACE FUNCTION public.till_refund(
    p_opened_by uuid, p_session_id uuid, p_request_id uuid, p_order_id uuid,
    p_lines jsonb, p_condition text, p_reason text DEFAULT NULL, p_approval_id uuid DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.till_sessions%ROWTYPE;
    v_settings public.till_settings%ROWTYPE;
    v_sale public.orders%ROWTYPE;
    v_saved jsonb;
    v_child jsonb;
    v_child_id uuid;
    v_lines jsonb;
    v_item uuid;
    v_amount bigint;
    v_cashier text;
    v_mgr uuid;
    v_needs_pin boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'till_refund is for the server only' USING ERRCODE = '42501';
    END IF;
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'a request id is required' USING ERRCODE = '22023';
    END IF;
    IF p_condition IS NULL OR p_condition NOT IN ('sealed', 'opened_usable', 'damaged') THEN
        RAISE EXCEPTION 'condition must be sealed, opened_usable or damaged' USING ERRCODE = '22023';
    END IF;

    -- The checks of till_live_session, for the user the server names.
    SELECT ts.* INTO s FROM public.till_sessions ts
      JOIN public.tenant_members tm ON tm.tenant_id = ts.tenant_id AND tm.user_id = ts.opened_by AND tm.status = 'active'
      JOIN public.user_profiles up ON up.id = tm.user_id AND COALESCE(up.is_active, true)
     WHERE ts.id = p_session_id AND ts.opened_by = p_opened_by AND ts.ended_at IS NULL;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'till_locked' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_settings FROM public.till_settings WHERE tenant_id = s.tenant_id;
    IF s.last_seen_at < now() - make_interval(mins => COALESCE(v_settings.lock_after_minutes, 2)) THEN
        RAISE EXCEPTION 'till_locked' USING ERRCODE = '42501';
    END IF;

    -- A retry answers with the refund the first try made, before any manager's
    -- OK is asked for or used.
    PERFORM pg_advisory_xact_lock(hashtextextended(s.tenant_id::text || ':write:' || p_request_id::text, 0));
    SELECT w.result INTO v_saved FROM public.write_requests w
     WHERE w.tenant_id = s.tenant_id AND w.request_id = p_request_id AND w.kind = 'after_sale_order';
    IF v_saved IS NOT NULL THEN
        RETURN v_saved || jsonb_build_object('replay', true, 'amount',
            (SELECT (-o.price)::bigint FROM public.orders o WHERE o.id = (v_saved->>'id')::uuid AND o.tenant_id = s.tenant_id));
    END IF;

    IF NOT public.till_member_can(s.tenant_id, s.cashier_id, 'till.sell')
       OR NOT public.till_member_can(s.tenant_id, s.cashier_id, 'till.refund') THEN
        RAISE EXCEPTION 'refund_not_allowed' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_sale FROM public.orders
     WHERE id = p_order_id AND tenant_id = s.tenant_id AND is_shop_order AND shop_id IS NOT NULL
       AND NOT COALESCE(is_return, false) AND status = 'completed' AND deleted_at IS NULL
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'sale_not_found' USING ERRCODE = 'P0002';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 200 THEN
        RAISE EXCEPTION 'a refund needs 1 to 200 lines' USING ERRCODE = '22023';
    END IF;
    SELECT jsonb_agg(jsonb_build_object('original_line', (l->>'original_line')::integer, 'qty', (l->>'qty')::integer, 'expects_back', true))
      INTO v_lines FROM jsonb_array_elements(p_lines) l;

    SELECT NULLIF(btrim(display_name), '') INTO v_cashier FROM public.user_profiles WHERE id = s.cashier_id;
    -- It prices the lines from the sale itself and refuses more than was sold.
    v_child := public.create_after_sale_order_once(
        p_request_id, s.tenant_id, v_sale.id, 'refund', v_lines, '[]'::jsonb, 0, false,
        NULLIF(left(btrim(COALESCE(p_reason, '')), 200), ''), NULL, v_cashier, NULL, NULL);
    v_child_id := (v_child->>'id')::uuid;
    SELECT (-price)::bigint INTO v_amount FROM public.orders WHERE id = v_child_id AND tenant_id = s.tenant_id;

    v_needs_pin := NOT public.till_member_can(s.tenant_id, s.cashier_id, 'shops.manage')
        AND (COALESCE(v_settings.pin_for_refunds, true)
             OR (now() AT TIME ZONE 'Asia/Baghdad')::date - (v_sale.created_at AT TIME ZONE 'Asia/Baghdad')::date
                > COALESCE(v_settings.return_days, 7));
    IF v_needs_pin THEN
        -- The OK covers this amount on this till session, once, while it lasts.
        UPDATE public.till_approvals
           SET used_at = now()
         WHERE id = p_approval_id AND tenant_id = s.tenant_id AND session_id = s.id
           AND used_at IS NULL AND expires_at > now() AND max_off IS NOT NULL AND max_off >= v_amount
           AND purpose = 'refund'
        RETURNING manager_id INTO v_mgr;
        IF v_mgr IS NULL THEN
            -- Rolls the refund above back.
            RAISE EXCEPTION 'needs_manager' USING ERRCODE = '42501', DETAIL = v_amount::text;
        END IF;
    END IF;

    FOR v_item IN
        SELECT id FROM public.after_sale_items
         WHERE order_id = v_child_id AND tenant_id = s.tenant_id AND direction = 'back'
         ORDER BY original_line_index
    LOOP
        PERFORM public.receive_after_sale_item(s.tenant_id, v_item, p_condition, NULL, v_cashier);
    END LOOP;

    UPDATE public.orders
       SET status = 'refund_delivered', is_shop_order = true, shop_id = s.shop_id,
           till_session_id = s.id, entered_by = s.cashier_id
     WHERE id = v_child_id AND tenant_id = s.tenant_id;

    INSERT INTO public.till_events (tenant_id, shop_id, session_id, cashier_id, kind, order_id, data, approved_by)
    VALUES (s.tenant_id, s.shop_id, s.id, s.cashier_id, 'refund', v_child_id,
            jsonb_build_object('amount', v_amount, 'sale', v_sale.order_id, 'condition', p_condition), v_mgr);

    UPDATE public.till_sessions SET last_seen_at = now() WHERE id = s.id;
    RETURN v_child || jsonb_build_object('replay', false, 'amount', v_amount);
END;
$function$;
REVOKE ALL ON FUNCTION public.till_refund(uuid, uuid, uuid, uuid, jsonb, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.till_refund(uuid, uuid, uuid, uuid, jsonb, text, text, uuid) TO service_role;

-- Money given back leaves the drawer like a pay-out does, so the owner's live
-- card takes both off the cash.
CREATE OR REPLACE FUNCTION public.shops_live()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_from timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
    v_lock integer;
BEGIN
    IF NOT public.till_member_can(v_tenant, auth.uid(), 'shops.manage') THEN
        RAISE EXCEPTION 'not allowed to see shops' USING ERRCODE = '42501';
    END IF;
    SELECT COALESCE(lock_after_minutes, 2) INTO v_lock FROM public.till_settings WHERE tenant_id = v_tenant;
    v_lock := COALESCE(v_lock, 2);

    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
                   'id', s.id,
                   'name', s.name,
                   'daily_goal', s.daily_goal,
                   'sales', COALESCE(o.n, 0),
                   'total', COALESCE(o.total, 0),
                   'last_sale_at', o.last_at,
                   'cash_in', COALESCE(c.cash, 0),
                   'payouts', COALESCE(e.paid, 0),
                   'on_till', COALESCE(t.names, '[]'::jsonb),
                   'clocked_in', COALESCE(k.names, '[]'::jsonb))
                 ORDER BY COALESCE(o.total, 0) DESC, s.name)
          FROM public.shops s
          LEFT JOIN LATERAL (
              SELECT count(*) AS n, COALESCE(sum(x.price), 0)::bigint AS total, max(x.created_at) AS last_at
                FROM public.orders x
               WHERE x.tenant_id = v_tenant AND x.shop_id = s.id AND x.status = 'completed'
                 AND x.created_at >= v_from
          ) o ON true
          LEFT JOIN LATERAL (
              SELECT sum(p.amount) AS cash
                FROM public.order_payments p
                JOIN public.orders x ON x.id = p.order_id
               WHERE p.tenant_id = v_tenant AND x.shop_id = s.id AND x.status = 'completed'
                 AND p.method = 'cash' AND p.created_at >= v_from
          ) c ON true
          LEFT JOIN LATERAL (
              SELECT sum((ev.data->>'amount')::bigint) AS paid
                FROM public.till_events ev
               WHERE ev.tenant_id = v_tenant AND ev.shop_id = s.id AND ev.kind IN ('payout', 'refund')
                 AND ev.created_at >= v_from
          ) e ON true
          LEFT JOIN LATERAL (
              SELECT jsonb_agg(DISTINCT COALESCE(NULLIF(btrim(u.display_name), ''), 'Staff')) AS names
                FROM public.till_sessions ts
                JOIN public.user_profiles u ON u.id = ts.cashier_id
               WHERE ts.tenant_id = v_tenant AND ts.shop_id = s.id AND ts.ended_at IS NULL
                 AND ts.last_seen_at >= now() - make_interval(mins => v_lock)
          ) t ON true
          LEFT JOIN LATERAL (
              SELECT jsonb_agg(DISTINCT COALESCE(NULLIF(btrim(u.display_name), ''), 'Staff')) AS names
                FROM public.till_clock cl
                JOIN public.user_profiles u ON u.id = cl.user_id
               WHERE cl.tenant_id = v_tenant AND cl.shop_id = s.id AND cl.clock_out IS NULL
          ) k ON true
         WHERE s.tenant_id = v_tenant AND s.is_active), '[]'::jsonb);
END;
$function$;

-- ── 3. Ended trial: typed orders count too ──────────────────────────────────

CREATE OR REPLACE FUNCTION public.take_lock_order_slot(_tenant_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _since timestamptz;
    _found boolean;
    _lock_since timestamptz;
    _left integer;
BEGIN
    SELECT l.since, true INTO _since, _found FROM public.tenant_billing_lock(_tenant_id) l;
    IF _found IS NOT TRUE THEN
        RETURN true;
    END IF;

    SELECT t.lock_since, t.lock_orders_left INTO _lock_since, _left
      FROM public.tenants t WHERE t.id = _tenant_id FOR UPDATE;

    -- A new lock period starts from the plan's allowance (a plan with no
    -- limits row gets none: the store pauses rather than guess).
    IF _lock_since IS DISTINCT FROM _since OR _left IS NULL THEN
        SELECT coalesce(pl.lock_order_allowance, 0) INTO _left
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         WHERE t.id = _tenant_id;
    END IF;

    IF _left <= 0 THEN
        UPDATE public.tenants SET lock_since = _since, lock_orders_left = 0 WHERE id = _tenant_id;
        RETURN false;
    END IF;

    UPDATE public.tenants SET lock_since = _since, lock_orders_left = _left - 1 WHERE id = _tenant_id;
    -- For enforce_order_tenant_lifecycle: the order this slot is for is paid
    -- for, so the insert that follows in this transaction takes no second one.
    PERFORM set_config('app.lock_slot_taken', _tenant_id::text, true);
    RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_order_tenant_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _status text;
    _plan text;
BEGIN
    SELECT t.status::text, t.plan::text INTO _status, _plan FROM public.tenants t WHERE t.id = NEW.tenant_id;
    IF _plan IS DISTINCT FROM 'internal'
       AND (_status IN ('suspended', 'cancelled') OR public.tenant_block_active(NEW.tenant_id, 'new_orders')) THEN
        RAISE EXCEPTION 'This store is not accepting new orders'
            USING ERRCODE = 'P0001', HINT = 'TENANT_PAUSED:new_orders';
    END IF;

    -- A shop whose trial ended has one allowance for its store and for the
    -- orders it types in or sells at the till (Ali, 25 Dec 2026). An unpaid
    -- month still limits the store alone. Not counted: refunds and
    -- replacements, stock taken in person, practice orders, open carts (they
    -- count when they become orders: orders_cart_takes_lock_slot).
    IF COALESCE(NEW.is_return, false) OR COALESCE(NEW.is_replacement, false) OR NEW.take_kind IS NOT NULL
       OR COALESCE(NEW.guide_practice, false) OR NEW.status = 'pending_checkout'
       OR NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(NEW.tenant_id) l WHERE l.reason = 'trial_ended') THEN
        RETURN NEW;
    END IF;
    -- An order that is already there is no new order: restoring a backup
    -- writes its orders with INSERT ... ON CONFLICT, which runs this for each.
    IF EXISTS (SELECT 1 FROM public.orders o WHERE o.id = NEW.id) THEN
        RETURN NEW;
    END IF;
    IF current_setting('app.lock_slot_taken', true) IS DISTINCT FROM NEW.tenant_id::text
       AND NOT public.take_lock_order_slot(NEW.tenant_id) THEN
        RAISE EXCEPTION 'The free trial has ended and its last orders are used. Pay the plan to add orders.'
            USING ERRCODE = 'P0001', HINT = 'TRIAL_ORDERS_USED';
    END IF;
    PERFORM set_config('app.lock_slot_taken', '', true);
    RETURN NEW;
END;
$function$;

-- An open cart that staff turn into an order is a new order: it takes its slot
-- the first time it leaves the carts for work.
CREATE OR REPLACE FUNCTION public.orders_cart_takes_lock_slot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(NEW.tenant_id) l WHERE l.reason = 'trial_ended')
       OR EXISTS (SELECT 1 FROM public.order_status_history h
                   WHERE h.order_id = NEW.id
                     AND h.to_status NOT IN ('pending_checkout', 'no_response', 'cancelled', 'rejected')) THEN
        RETURN NEW;
    END IF;
    IF NOT public.take_lock_order_slot(NEW.tenant_id) THEN
        RAISE EXCEPTION 'The free trial has ended and its last orders are used. Pay the plan to add orders.'
            USING ERRCODE = 'P0001', HINT = 'TRIAL_ORDERS_USED';
    END IF;
    PERFORM set_config('app.lock_slot_taken', '', true);
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_cart_takes_lock_slot() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_cart_takes_lock_slot ON public.orders;
CREATE TRIGGER trg_orders_cart_takes_lock_slot
    BEFORE UPDATE OF status ON public.orders
    FOR EACH ROW
    WHEN (OLD.abandoned_cart_at IS NOT NULL
          AND OLD.status IN ('pending_checkout', 'no_response', 'cancelled', 'rejected')
          AND NEW.status NOT IN ('pending_checkout', 'no_response', 'cancelled', 'rejected'))
    EXECUTE FUNCTION public.orders_cart_takes_lock_slot();

-- ── 4. Cost stays hidden ────────────────────────────────────────────────────
-- The cost a "below cost" check compares with. Who may see costs, and our
-- server, get the real one. Anyone else gets it rounded up to a coarse step
-- (1, 1.5, 2, 3, 5, 7, 10 times a power of ten), so trying prices one after
-- another finds the step and not the cost.
CREATE OR REPLACE FUNCTION public.cost_for_loss_check(_tenant_id uuid, _cost numeric)
 RETURNS numeric
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE
        WHEN COALESCE(_cost, 0) <= 0 OR public.is_internal_caller() OR public.can_see_product_cost(_tenant_id) THEN _cost
        ELSE (SELECT min(step * power(10::numeric, floor(log(_cost))))
                FROM unnest(ARRAY[1, 1.5, 2, 3, 5, 7, 10]::numeric[]) AS step
               WHERE step * power(10::numeric, floor(log(_cost))) >= _cost)
    END;
$function$;
REVOKE ALL ON FUNCTION public.cost_for_loss_check(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cost_for_loss_check(uuid, numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.save_quantity_ladder(_product_id uuid, _rows jsonb, _confirm_loss boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid;
    v_cost numeric;
    v_min_ladder numeric;
BEGIN
    SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = _product_id;
    IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, 'products.edit') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(_rows) r
         WHERE jsonb_typeof(r->'min_quantity') IS DISTINCT FROM 'number'
            OR jsonb_typeof(r->'price') IS DISTINCT FROM 'number'
            OR (r->>'min_quantity')::numeric < 1
            OR (r->>'min_quantity')::numeric <> trunc((r->>'min_quantity')::numeric)
            OR (r->>'price')::numeric < 0
            -- A step of 2+ pieces never sells a piece for nothing.
            OR ((r->>'min_quantity')::numeric >= 2 AND (r->>'price')::numeric < 1)
            OR (r->>'price')::numeric <> trunc((r->>'price')::numeric)
            OR (jsonb_typeof(r->'max_quantity') = 'number' AND (r->>'max_quantity')::numeric < (r->>'min_quantity')::numeric)
            OR (r ? 'max_quantity' AND jsonb_typeof(r->'max_quantity') NOT IN ('number', 'null'))) THEN
        RAISE EXCEPTION 'ladder_rows_invalid' USING ERRCODE = '22023';
    END IF;

    SELECT min((r->>'price')::numeric) INTO v_min_ladder
      FROM jsonb_array_elements(_rows) r
     WHERE (r->>'min_quantity')::int >= 2;
    IF v_min_ladder IS NOT NULL THEN
        SELECT max(c) INTO v_cost
          FROM (
            SELECT NULLIF(p.cost, 0) AS c FROM public.products p WHERE p.id = _product_id AND p.tenant_id = v_tenant
            UNION ALL
            SELECT NULLIF(v.cost, 0) FROM public.product_variants v
             WHERE v.product_id = _product_id AND v.is_enabled IS DISTINCT FROM false
          ) costs;
        IF v_cost IS NULL THEN
            RAISE EXCEPTION 'offer_cost_missing' USING ERRCODE = 'P0001';
        END IF;
        IF v_min_ladder < public.cost_for_loss_check(v_tenant, v_cost) AND NOT coalesce(_confirm_loss, false) THEN
            RAISE EXCEPTION 'offer_below_cost' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    DELETE FROM public.product_tiered_pricing t WHERE t.product_id = _product_id AND t.tenant_id = v_tenant;
    INSERT INTO public.product_tiered_pricing (product_id, tenant_id, min_quantity, max_quantity, price)
    SELECT _product_id, v_tenant, (r->>'min_quantity')::int,
           CASE WHEN jsonb_typeof(r->'max_quantity') = 'number' THEN (r->>'max_quantity')::int END,
           (r->>'price')::numeric
      FROM jsonb_array_elements(_rows) r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tg_offer_value_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_pids uuid[];
    v_prices numeric[];
    v_changed boolean[];
    v_switched_on boolean;
    v_fresh_confirm boolean;
    v_cost numeric;
    v_below boolean := false;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_switched_on := NEW.is_active;
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL;
    ELSE
        v_switched_on := NEW.is_active AND NOT OLD.is_active;
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL
            AND NEW.loss_confirmed_at IS DISTINCT FROM OLD.loss_confirmed_at;
    END IF;

    IF TG_TABLE_NAME = 'post_purchase_offers' THEN
        IF TG_OP = 'UPDATE' THEN
            NEW.updated_at := now();
            -- The last-chance product went (deleted, or cleared): its price
            -- goes with it, never onto another product.
            IF OLD.last_chance_product_id IS NOT NULL AND NEW.last_chance_product_id IS NULL THEN
                NEW.last_chance_price := NULL;
            END IF;
        END IF;
        v_pids := ARRAY[NEW.offer_product_id, NEW.last_chance_product_id];
        v_prices := ARRAY[NEW.offer_price, NEW.last_chance_price]::numeric[];
        IF TG_OP = 'INSERT' THEN
            v_changed := ARRAY[true, true];
        ELSE
            v_changed := ARRAY[
                (NEW.offer_product_id, NEW.offer_price) IS DISTINCT FROM (OLD.offer_product_id, OLD.offer_price),
                (NEW.last_chance_product_id, NEW.last_chance_price) IS DISTINCT FROM (OLD.last_chance_product_id, OLD.last_chance_price)];
        END IF;
    ELSE
        v_pids := ARRAY[NEW.bump_product_id];
        v_prices := ARRAY[NEW.fixed_price]::numeric[];
        IF TG_OP = 'INSERT' THEN
            v_changed := ARRAY[true];
        ELSE
            v_changed := ARRAY[(NEW.bump_product_id, NEW.fixed_price) IS DISTINCT FROM (OLD.bump_product_id, OLD.fixed_price)];
        END IF;
    END IF;

    FOR i IN 1 .. array_length(v_pids, 1) LOOP
        CONTINUE WHEN v_pids[i] IS NULL OR v_prices[i] IS NULL;
        -- A cost of 0 is "not on file", the same rule as order costs.
        SELECT public.cost_for_loss_check(NEW.tenant_id, NULLIF(p.cost, 0)) INTO v_cost
          FROM public.products p
         WHERE p.id = v_pids[i] AND p.tenant_id = NEW.tenant_id;
        IF v_cost IS NOT NULL AND v_prices[i] < v_cost THEN
            v_below := true;
        END IF;
        IF NEW.is_active AND (v_changed[i] OR v_switched_on) THEN
            IF v_cost IS NULL THEN
                RAISE EXCEPTION 'offer_cost_missing' USING ERRCODE = 'P0001', HINT = v_pids[i]::text;
            END IF;
            IF v_prices[i] < v_cost AND NOT v_fresh_confirm THEN
                RAISE EXCEPTION 'offer_below_cost' USING ERRCODE = 'P0001', HINT = v_pids[i]::text;
            END IF;
        END IF;
    END LOOP;

    -- A confirmation only stands while some price is below cost.
    IF NOT v_below THEN
        NEW.loss_confirmed_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tg_offer_cost_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_fresh_confirm boolean;
    v_missing boolean;
    v_below boolean;
BEGIN
    IF NEW.reward_kind NOT IN ('percent', 'amount', 'fixed_price') THEN
        NEW.loss_confirmed_at := NULL;
        RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' THEN
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL;
    ELSE
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL
            AND NEW.loss_confirmed_at IS DISTINCT FROM OLD.loss_confirmed_at;
    END IF;

    WITH in_scope AS (
        SELECT p.id,
               COALESCE(NULLIF(p.website_price, 0), p.price)::numeric AS base,
               GREATEST(
                   COALESCE(NULLIF(p.cost, 0), 0),
                   COALESCE((SELECT max(NULLIF(v.cost, 0)) FROM public.product_variants v
                              WHERE v.product_id = p.id AND v.is_enabled IS DISTINCT FROM false), 0)
               )::numeric AS cost
          FROM public.products p
         WHERE p.tenant_id = NEW.tenant_id
           AND p.is_archived IS DISTINCT FROM true
           AND p.is_supply IS DISTINCT FROM true
           AND (NEW.scope_kind = 'store'
                OR (NEW.scope_kind = 'products' AND p.id = ANY (NEW.product_ids))
                OR (NEW.scope_kind = 'group' AND p.id = ANY (
                        SELECT unnest(g.product_ids) FROM public.product_groups g
                         WHERE g.id = NEW.group_id AND g.tenant_id = NEW.tenant_id)))
    ), priced AS (
        SELECT public.cost_for_loss_check(NEW.tenant_id, s.cost) AS cost,
               floor((CASE NEW.reward_kind
                        WHEN 'percent' THEN s.base * (1 - NEW.reward_value / 100.0)
                        WHEN 'amount' THEN s.base - NEW.reward_value
                        ELSE NEW.reward_value END) / 250) * 250 AS offer_price,
               s.base
          FROM in_scope s
    )
    SELECT COALESCE(bool_or(cost = 0), false),
           COALESCE(bool_or(cost > 0 AND offer_price > 0 AND offer_price < base AND offer_price < cost), false)
      INTO v_missing, v_below
      FROM priced;

    IF NEW.is_active AND NEW.scope_kind = 'products' AND v_missing THEN
        RAISE EXCEPTION 'offer_cost_missing' USING ERRCODE = 'P0001';
    END IF;
    IF NOT v_below THEN
        NEW.loss_confirmed_at := NULL;
    ELSIF NEW.is_active AND NOT v_fresh_confirm
          AND (TG_OP = 'INSERT' OR NOT OLD.is_active OR OLD.loss_confirmed_at IS NULL
               OR ROW(NEW.scope_kind, NEW.group_id, NEW.product_ids, NEW.reward_kind, NEW.reward_value)
                  IS DISTINCT FROM ROW(OLD.scope_kind, OLD.group_id, OLD.product_ids, OLD.reward_kind, OLD.reward_value)) THEN
        RAISE EXCEPTION 'offer_below_cost' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$function$;

RESET lock_timeout;
