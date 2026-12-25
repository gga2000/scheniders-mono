-- Sorry credit («رصيد ترضية»): a small amount a shop leaves on a customer's
-- number after something went wrong. It comes off that number's next order by
-- itself, in the store or when staff type the order.
--
-- Money: on the order it is part of discount_amount, so orders.price already
-- carries it and no report adds it up a second time. customer_credit_uses only
-- says how much of the discount was credit, and what is left on the number.
--
-- What an order holds is worked out each time, never written back:
--   * An order that dies gives its credit back, by the same rule a coupon use
--     has (coupon_order_counts): cancelled or rejected before delivery,
--     deleted, or a test order.
--   * An order holds credit only up to its own discount. Lower the discount,
--     split the order or take a courier's price, and the rest is back on the
--     number; undo it, and the order holds it again.
--
-- create_storefront_order and create_order_atomic are not changed. Two small
-- functions call them and take the credit in the same transaction. Two
-- triggers do the rest: an order that comes alive in the shop settles its
-- credit (an unfinished checkout takes what waits; one brought back keeps only
-- what no other order used since), and merged orders carry theirs along.
--
-- Rollback: DROP the two triggers and the functions below, then the three
-- tables. Orders keep their discount.

SET LOCAL lock_timeout = '3s';

-- How much one staff member may leave on a number, and for how long.
-- No row = the defaults (10,000 IQD, 60 days).
CREATE TABLE public.customer_credit_rules (
    tenant_id     uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    staff_max_iqd integer NOT NULL DEFAULT 10000 CHECK (staff_max_iqd BETWEEN 0 AND 1000000),
    days          integer NOT NULL DEFAULT 60 CHECK (days BETWEEN 1 AND 365),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.customer_credits (
    id            uuid PRIMARY KEY,
    tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- loyalty_phone_key: the one spelling of the customer's number.
    phone_key     text NOT NULL CHECK (phone_key ~ '^07[0-9]{9}$'),
    customer_name text CHECK (length(customer_name) <= 200),
    amount_iqd    integer NOT NULL CHECK (amount_iqd BETWEEN 250 AND 1000000),
    reason        text NOT NULL CHECK (reason IN ('late', 'broken', 'wrong', 'other')),
    note          text CHECK (length(note) <= 300),
    -- The order that went wrong, when it was given from one.
    order_id      uuid REFERENCES public.orders(id) ON DELETE SET NULL,
    -- In the link the shop sends the customer: only its holder may ask the
    -- store about this number's credit. A phone number alone tells nothing.
    link_code     text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
    -- The last day it can be used, Baghdad time.
    last_day      date NOT NULL,
    given_by      uuid,
    given_at      timestamptz NOT NULL DEFAULT now(),
    cancelled_by  uuid,
    cancelled_at  timestamptz
);
CREATE INDEX customer_credits_phone_idx ON public.customer_credits (tenant_id, phone_key);
CREATE INDEX customer_credits_given_idx ON public.customer_credits (tenant_id, given_at DESC);
CREATE INDEX customer_credits_order_idx ON public.customer_credits (order_id) WHERE order_id IS NOT NULL;

CREATE TABLE public.customer_credit_uses (
    -- The order they were taken in: the last one goes back to the number first.
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    credit_id   uuid NOT NULL REFERENCES public.customer_credits(id) ON DELETE CASCADE,
    order_id    uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    amount_iqd  integer NOT NULL CHECK (amount_iqd > 0),
    used_at     timestamptz NOT NULL DEFAULT now(),
    -- The orders it sat on before they were merged into this one, newest last.
    merged_from uuid[] NOT NULL DEFAULT '{}'
);
CREATE INDEX customer_credit_uses_credit_idx ON public.customer_credit_uses (credit_id);
CREATE INDEX customer_credit_uses_order_idx ON public.customer_credit_uses (order_id);
CREATE INDEX customer_credit_uses_tenant_idx ON public.customer_credit_uses (tenant_id, used_at DESC);

ALTER TABLE public.customer_credit_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_uses ENABLE ROW LEVEL SECURITY;

-- Rules and credits go through the functions below. A use is read directly:
-- the order window says how much of the discount was credit.
REVOKE ALL ON public.customer_credit_rules FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.customer_credits FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.customer_credit_uses FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.customer_credit_rules, public.customer_credits, public.customer_credit_uses TO service_role;
GRANT SELECT ON public.customer_credit_uses TO authenticated;
CREATE POLICY customer_credit_uses_member_read ON public.customer_credit_uses
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

-- What an order holds of one credit it took: nothing once the order died, and
-- never more than its discount leaves after the credits it took before it.
CREATE OR REPLACE FUNCTION public.customer_credit_held(_use public.customer_credit_uses)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT CASE WHEN public.coupon_order_counts(_use.order_id, _use.tenant_id)
                THEN greatest(0, least(_use.amount_iqd,
                         coalesce((SELECT o.discount_amount FROM public.orders o WHERE o.id = _use.order_id), 0)
                         - coalesce((SELECT sum(b.amount_iqd) FROM public.customer_credit_uses b
                                      WHERE b.order_id = _use.order_id AND b.id < _use.id), 0)))::integer
                ELSE 0 END;
$function$;

-- What orders hold of one credit, all but one order when it is named.
CREATE OR REPLACE FUNCTION public.customer_credit_used(_credit_id uuid, _except_order uuid DEFAULT NULL)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT coalesce(sum(public.customer_credit_held(u)), 0)::integer
      FROM public.customer_credit_uses u
     WHERE u.credit_id = _credit_id
       AND u.order_id IS DISTINCT FROM _except_order;
$function$;

-- The credits a number can still use, the one that ends first on top.
CREATE OR REPLACE FUNCTION public.customer_credit_open(_tenant_id uuid, _phone_key text)
RETURNS TABLE (credit_id uuid, left_iqd integer, last_day date)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT c.id, c.amount_iqd - s.used, c.last_day
      FROM public.customer_credits c
     CROSS JOIN LATERAL (SELECT public.customer_credit_used(c.id) AS used) s
     WHERE c.tenant_id = _tenant_id
       AND c.phone_key = _phone_key
       AND c.cancelled_at IS NULL
       AND c.last_day >= (now() AT TIME ZONE 'Asia/Baghdad')::date
       AND c.amount_iqd > s.used
     ORDER BY c.last_day, c.given_at, c.id;
$function$;

-- What the next order of this number can take off. Server only.
CREATE OR REPLACE FUNCTION public.customer_credit_left(_tenant_id uuid, _phone text)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT coalesce(sum(o.left_iqd), 0)::integer
      FROM public.customer_credit_open(_tenant_id, public.loyalty_phone_key(_phone)) o;
$function$;

-- For the store's order forms: the credit behind a link, the last day all of
-- it can still be used, and whether the number being typed is the one it waits
-- on.
CREATE OR REPLACE FUNCTION public.customer_credit_by_link(_tenant_id uuid, _code text, _phone text)
RETURNS TABLE (left_iqd integer, last_day date, same_phone boolean)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT sum(o.left_iqd)::integer, min(o.last_day), c.phone_key IS NOT DISTINCT FROM public.loyalty_phone_key(_phone)
      FROM public.customer_credits c
     CROSS JOIN LATERAL public.customer_credit_open(c.tenant_id, c.phone_key) o
     WHERE c.tenant_id = _tenant_id
       AND c.link_code = _code
     GROUP BY c.id;
$function$;

-- Takes up to _most off the number's credits for an order; returns what it took.
CREATE OR REPLACE FUNCTION public.take_customer_credit(_tenant_id uuid, _phone text, _order_id uuid, _most integer)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
    _key  text := public.loyalty_phone_key(_phone);
    _todo integer := _most;
    _take integer;
    r     record;
BEGIN
    -- One order at a time takes from a number, wherever it comes from: the
    -- second waits here, then reads what the first left.
    PERFORM 1 FROM public.customer_credits c
      WHERE c.tenant_id = _tenant_id AND c.phone_key = _key
      ORDER BY c.id FOR UPDATE;
    FOR r IN SELECT * FROM public.customer_credit_open(_tenant_id, _key)
    LOOP
        EXIT WHEN _todo <= 0;
        _take := least(_todo, r.left_iqd);
        INSERT INTO public.customer_credit_uses (credit_id, order_id, tenant_id, amount_iqd)
        VALUES (r.credit_id, _order_id, _tenant_id, _take);
        _todo := _todo - _take;
    END LOOP;
    RETURN _most - _todo;
END;
$function$;

-- The same for an order whose price already counts on the whole amount.
CREATE OR REPLACE FUNCTION public.spend_customer_credit(_tenant_id uuid, _phone text, _order_id uuid, _amount integer)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
    -- Another order took it, or it was taken back, after this one was priced.
    IF public.take_customer_credit(_tenant_id, _phone, _order_id, _amount) < _amount THEN
        RAISE EXCEPTION 'CREDIT_CHANGED: this number has less credit than the order took off'
            USING ERRCODE = 'P0001', HINT = 'CREDIT_CHANGED';
    END IF;
END;
$function$;

-- _order_data.credit_iqd: how much of its discount_amount is credit.
CREATE OR REPLACE FUNCTION public.order_credit_asked(_order_data jsonb)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF coalesce(_order_data->>'credit_iqd', '') !~ '^[1-9][0-9]{0,6}$'
       OR (_order_data->>'credit_iqd')::numeric > coalesce((_order_data->>'discount_amount')::numeric, 0) THEN
        RAISE EXCEPTION 'credit_iqd must be a whole amount inside discount_amount' USING ERRCODE = '22023';
    END IF;
    RETURN (_order_data->>'credit_iqd')::integer;
END;
$function$;

-- A store order whose discount holds credit.
CREATE OR REPLACE FUNCTION public.create_storefront_order_with_credit(_order_data jsonb, _tenant_id uuid, _paid_product_ids uuid[], _duplicate_window_minutes integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _credit integer;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Unauthorized: storefront checkout only' USING ERRCODE = '42501';
    END IF;
    _credit := public.order_credit_asked(_order_data);
    -- The lock both order functions take themselves (re-entrant).
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));
    _result := public.create_storefront_order(_order_data - 'credit_iqd', _tenant_id, _paid_product_ids, _duplicate_window_minutes);
    -- A repeat is answered with the first order, which took its credit then.
    IF NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
        PERFORM public.spend_customer_credit(_tenant_id, _order_data->>'phone', (_result->>'id')::uuid, _credit);
    END IF;
    RETURN _result;
END;
$function$;

-- An order staff typed, whose discount holds credit.
CREATE OR REPLACE FUNCTION public.create_order_with_credit(_order_data jsonb, _tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _credit integer;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Unauthorized: server only' USING ERRCODE = '42501';
    END IF;
    _credit := public.order_credit_asked(_order_data);
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));
    _result := public.create_order_atomic(_order_data - 'credit_iqd', _tenant_id);
    IF NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
        PERFORM public.spend_customer_credit(_tenant_id, _order_data->>'phone', (_result->>'id')::uuid, _credit);
    END IF;
    RETURN _result;
END;
$function$;

-- An order that comes alive in the shop settles its credit in the same step,
-- so its price is right before anyone reads it to the customer.
CREATE OR REPLACE FUNCTION public.orders_settle_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _room integer := coalesce(NEW.discount_amount, 0);
    _held integer;
    _keep integer;
    _gone integer := 0;
    _took integer;
    u     record;
BEGIN
    PERFORM 1 FROM public.customer_credits c
      WHERE c.id IN (SELECT x.credit_id FROM public.customer_credit_uses x WHERE x.order_id = NEW.id)
      ORDER BY c.id FOR UPDATE;
    IF FOUND THEN
        -- Brought back: its credit went back to the number when it died, and
        -- another order may hold it by now. This one keeps what is left of it
        -- and pays the rest.
        FOR u IN
            SELECT x.id, x.credit_id, x.amount_iqd, c.amount_iqd - public.customer_credit_used(c.id, NEW.id) AS free
              FROM public.customer_credit_uses x
              JOIN public.customer_credits c ON c.id = x.credit_id
             WHERE x.order_id = NEW.id
             ORDER BY x.id
        LOOP
            _held := greatest(0, least(u.amount_iqd, _room));
            _room := _room - _held;
            -- Merged orders can hold one credit twice.
            _keep := greatest(0, least(_held, u.free - coalesce((
                SELECT sum(b.amount_iqd) FROM public.customer_credit_uses b
                 WHERE b.order_id = NEW.id AND b.credit_id = u.credit_id AND b.id < u.id), 0)::integer));
            CONTINUE WHEN _keep = _held;
            _gone := _gone + _held - _keep;
            IF _keep = 0 THEN
                DELETE FROM public.customer_credit_uses x WHERE x.id = u.id;
            ELSE
                UPDATE public.customer_credit_uses x SET amount_iqd = _keep WHERE x.id = u.id;
            END IF;
        END LOOP;
        NEW.price := NEW.price + _gone;
        NEW.discount_amount := NEW.discount_amount - _gone;
    ELSIF NEW.abandoned_cart_at IS NOT NULL THEN
        -- An unfinished checkout staff made an order of: nobody placed it, so
        -- nothing took the credit yet.
        _took := public.take_customer_credit(NEW.tenant_id, NEW.phone, NEW.id, greatest(0, NEW.price)::integer);
        NEW.price := NEW.price - _took;
        NEW.discount_amount := coalesce(NEW.discount_amount, 0) + _took;
    END IF;
    RETURN NEW;
END;
$function$;

-- Only on the way into the shop's own steps: a parcel the courier has, and
-- money already paid, keep their price. "No answer" is not an order yet.
CREATE TRIGGER trg_orders_zy_settle_credit
    BEFORE UPDATE OF status, deleted_at, is_test ON public.orders
    FOR EACH ROW
    WHEN (NEW.status IN ('new', 'contacted', 'suspended', 'confirmed')
          AND NEW.deleted_at IS NULL
          AND NEW.is_test IS NOT TRUE
          AND NEW.payment_status IS DISTINCT FROM 'prepaid'
          AND NEW.payment_status IS DISTINCT FROM 'paid'
          AND (OLD.status IN ('pending_checkout', 'no_response', 'cancelled', 'rejected')
               OR OLD.deleted_at IS NOT NULL
               OR OLD.is_test))
    EXECUTE FUNCTION public.orders_settle_credit();

-- A merged order's discount moves to the order that is kept, and its credit
-- with it; undoing the merge takes both back.
CREATE OR REPLACE FUNCTION public.order_merge_moves_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.customer_credit_uses u
           SET order_id = NEW.keep_order_id, merged_from = u.merged_from || NEW.archive_order_id
         WHERE u.order_id = NEW.archive_order_id;
    ELSIF OLD.undone_at IS NULL AND NEW.undone_at IS NOT NULL THEN
        UPDATE public.customer_credit_uses u
           SET order_id = NEW.archive_order_id, merged_from = trim_array(u.merged_from, 1)
         WHERE u.order_id = NEW.keep_order_id
           AND u.merged_from[cardinality(u.merged_from)] = NEW.archive_order_id;
    END IF;
    RETURN NULL;
END;
$function$;
CREATE TRIGGER trg_order_merge_moves_credit
    AFTER INSERT OR UPDATE OF undone_at ON public.order_merge_log
    FOR EACH ROW
    EXECUTE FUNCTION public.order_merge_moves_credit();

-- What the shop's people see for one number: what waits, what this person may
-- still give, and the last credits. room_iqd null = no limit (an admin).
CREATE OR REPLACE FUNCTION public.customer_credit_card(p_tenant_id uuid, p_phone text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_key  text := public.loyalty_phone_key(p_phone);
    v_left integer;
    v_max  integer;
    v_days integer;
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this shop' USING ERRCODE = '42501';
    END IF;
    SELECT r.staff_max_iqd, r.days INTO v_max, v_days FROM public.customer_credit_rules r WHERE r.tenant_id = p_tenant_id;
    v_left := public.customer_credit_left(p_tenant_id, p_phone);
    RETURN jsonb_build_object(
        'left_iqd', v_left,
        'days', coalesce(v_days, 60),
        'can_give', v_key IS NOT NULL AND public.has_tenant_permission(p_tenant_id, 'orders.edit'),
        'room_iqd', CASE WHEN public.is_tenant_admin(p_tenant_id) THEN NULL
                         ELSE greatest(0, coalesce(v_max, 10000) - v_left) END,
        'credits', coalesce((
            SELECT jsonb_agg(to_jsonb(x) ORDER BY x.given_at DESC)
              FROM (
                SELECT c.id, c.amount_iqd, public.customer_credit_used(c.id) AS used_iqd,
                       c.reason, c.note, c.link_code, c.last_day, c.given_at, c.cancelled_at,
                       coalesce(nullif(btrim(up.display_name), ''), split_part(up.email, '@', 1)) AS given_by_name,
                       c.cancelled_at IS NULL AND (c.given_by = auth.uid() OR public.is_tenant_admin(p_tenant_id)) AS can_take_back
                  FROM public.customer_credits c
                  LEFT JOIN public.user_profiles up ON up.id = c.given_by
                 WHERE c.tenant_id = p_tenant_id AND c.phone_key = v_key
                 ORDER BY c.given_at DESC
                 LIMIT 10
              ) x
        ), '[]'::jsonb)
    );
END;
$function$;

-- Leaves credit on a number. p_id is made in the browser, so a press sent
-- twice gives once.
CREATE OR REPLACE FUNCTION public.give_customer_credit(p_tenant_id uuid, p_id uuid, p_phone text, p_customer_name text, p_amount_iqd integer, p_reason text, p_note text DEFAULT NULL, p_order_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_key  text := public.loyalty_phone_key(p_phone);
    v_max  integer;
    v_days integer;
    v_row  public.customer_credits%ROWTYPE;
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'orders.edit') THEN
        RAISE EXCEPTION 'your role cannot give credit' USING ERRCODE = '42501';
    END IF;
    IF v_key IS NULL THEN
        RAISE EXCEPTION 'credit waits on an Iraqi mobile number' USING ERRCODE = '22023', HINT = 'CREDIT_NEEDS_PHONE';
    END IF;
    IF p_id IS NULL OR p_amount_iqd IS NULL OR p_amount_iqd NOT BETWEEN 250 AND 1000000 OR p_amount_iqd % 250 <> 0 THEN
        RAISE EXCEPTION 'the amount must be in steps of 250' USING ERRCODE = '22023', HINT = 'CREDIT_BAD_AMOUNT';
    END IF;
    IF p_order_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.orders o WHERE o.id = p_order_id AND o.tenant_id = p_tenant_id
    ) THEN
        RAISE EXCEPTION 'not an order of this shop' USING ERRCODE = '22023';
    END IF;

    -- Two people giving at once are counted one after the other, and neither
    -- at the moment an order takes the credit.
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || p_tenant_id::text, 0));

    SELECT * INTO v_row FROM public.customer_credits c WHERE c.id = p_id AND c.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        SELECT r.staff_max_iqd, r.days INTO v_max, v_days FROM public.customer_credit_rules r WHERE r.tenant_id = p_tenant_id;
        -- The limit is on what waits on the number, so it cannot be passed by
        -- giving twice.
        IF NOT public.is_tenant_admin(p_tenant_id)
           AND public.customer_credit_left(p_tenant_id, p_phone) + p_amount_iqd > coalesce(v_max, 10000) THEN
            RAISE EXCEPTION 'over the limit for staff' USING ERRCODE = 'P0001', HINT = 'CREDIT_OVER_LIMIT';
        END IF;
        INSERT INTO public.customer_credits (id, tenant_id, phone_key, customer_name, amount_iqd, reason, note, order_id, last_day, given_by)
        VALUES (p_id, p_tenant_id, v_key, nullif(left(btrim(p_customer_name), 200), ''), p_amount_iqd, p_reason,
                nullif(btrim(p_note), ''), p_order_id,
                (now() AT TIME ZONE 'Asia/Baghdad')::date + coalesce(v_days, 60), auth.uid())
        RETURNING * INTO v_row;
    END IF;

    RETURN jsonb_build_object('id', v_row.id, 'amount_iqd', v_row.amount_iqd, 'link_code', v_row.link_code,
                              'last_day', v_row.last_day, 'left_iqd', public.customer_credit_left(p_tenant_id, p_phone));
END;
$function$;

-- Ends a credit early. What an order already used stays used.
CREATE OR REPLACE FUNCTION public.take_back_customer_credit(p_tenant_id uuid, p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'orders.edit') THEN
        RAISE EXCEPTION 'your role cannot take credit back' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || p_tenant_id::text, 0));
    UPDATE public.customer_credits c
       SET cancelled_at = now(), cancelled_by = auth.uid()
     WHERE c.id = p_id
       AND c.tenant_id = p_tenant_id
       AND c.cancelled_at IS NULL
       AND (c.given_by = auth.uid() OR public.is_tenant_admin(p_tenant_id));
    RETURN FOUND;
END;
$function$;

-- The whole book, for the shop's admins: the rules, this month and the last
-- 200 credits.
CREATE OR REPLACE FUNCTION public.customer_credit_book(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    v_month timestamptz := date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
BEGIN
    IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
        RAISE EXCEPTION 'not an admin of this shop' USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object(
        'staff_max_iqd', coalesce((SELECT r.staff_max_iqd FROM public.customer_credit_rules r WHERE r.tenant_id = p_tenant_id), 10000),
        'days', coalesce((SELECT r.days FROM public.customer_credit_rules r WHERE r.tenant_id = p_tenant_id), 60),
        'given_month_iqd', coalesce((
            SELECT sum(c.amount_iqd) FROM public.customer_credits c
             WHERE c.tenant_id = p_tenant_id AND c.given_at >= v_month AND c.cancelled_at IS NULL), 0),
        'used_month_iqd', coalesce((
            SELECT sum(public.customer_credit_held(u)) FROM public.customer_credit_uses u
             WHERE u.tenant_id = p_tenant_id AND u.used_at >= v_month), 0),
        'waiting_iqd', coalesce((
            SELECT sum(greatest(0, c.amount_iqd - public.customer_credit_used(c.id)))
              FROM public.customer_credits c
             WHERE c.tenant_id = p_tenant_id AND c.cancelled_at IS NULL AND c.last_day >= v_today), 0),
        'credits', coalesce((
            SELECT jsonb_agg(to_jsonb(x) ORDER BY x.given_at DESC)
              FROM (
                SELECT c.id, c.phone_key AS phone, c.customer_name, c.amount_iqd,
                       public.customer_credit_used(c.id) AS used_iqd,
                       c.reason, c.note, c.last_day, c.given_at, c.cancelled_at, coalesce(nullif(btrim(up.display_name), ''), split_part(up.email, '@', 1)) AS given_by_name
                  FROM public.customer_credits c
                  LEFT JOIN public.user_profiles up ON up.id = c.given_by
                 WHERE c.tenant_id = p_tenant_id
                 ORDER BY c.given_at DESC
                 LIMIT 200
              ) x
        ), '[]'::jsonb)
    );
END;
$function$;

-- Changes apply to credits given from now on.
CREATE OR REPLACE FUNCTION public.set_customer_credit_rules(p_tenant_id uuid, p_staff_max_iqd integer, p_days integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
        RAISE EXCEPTION 'not an admin of this shop' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.customer_credit_rules (tenant_id, staff_max_iqd, days)
    VALUES (p_tenant_id, p_staff_max_iqd, p_days)
    ON CONFLICT (tenant_id) DO UPDATE
       SET staff_max_iqd = EXCLUDED.staff_max_iqd, days = EXCLUDED.days, updated_at = now();
END;
$function$;

REVOKE ALL ON FUNCTION
    public.customer_credit_held(public.customer_credit_uses),
    public.customer_credit_used(uuid, uuid),
    public.customer_credit_open(uuid, text),
    public.customer_credit_left(uuid, text),
    public.customer_credit_by_link(uuid, text, text),
    public.take_customer_credit(uuid, text, uuid, integer),
    public.spend_customer_credit(uuid, text, uuid, integer),
    public.orders_settle_credit(),
    public.order_merge_moves_credit(),
    public.order_credit_asked(jsonb),
    public.create_storefront_order_with_credit(jsonb, uuid, uuid[], integer),
    public.create_order_with_credit(jsonb, uuid),
    public.customer_credit_card(uuid, text),
    public.give_customer_credit(uuid, uuid, text, text, integer, text, text, uuid),
    public.take_back_customer_credit(uuid, uuid),
    public.customer_credit_book(uuid),
    public.set_customer_credit_rules(uuid, integer, integer)
FROM PUBLIC, anon, authenticated;

-- customer_credit_left and customer_credit_by_link run with the caller's own
-- rights, so the server also needs what they call.
GRANT EXECUTE ON FUNCTION
    public.customer_credit_held(public.customer_credit_uses),
    public.customer_credit_used(uuid, uuid),
    public.customer_credit_open(uuid, text),
    public.customer_credit_left(uuid, text),
    public.customer_credit_by_link(uuid, text, text),
    public.create_storefront_order_with_credit(jsonb, uuid, uuid[], integer),
    public.create_order_with_credit(jsonb, uuid)
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.customer_credit_card(uuid, text),
    public.give_customer_credit(uuid, uuid, text, text, integer, text, text, uuid),
    public.take_back_customer_credit(uuid, uuid),
    public.customer_credit_book(uuid),
    public.set_customer_credit_rules(uuid, integer, integer)
TO authenticated, service_role;
