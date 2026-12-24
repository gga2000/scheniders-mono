-- Delivery and refund dates owned by the database (order path audit round 1).
--
-- B2. orders.delivered_at was stamped by the browser with the device's clock
--     and never cleared, so an order moved back to the road kept a delivery
--     day. The database stamps it, keeps it between delivered and completed,
--     and clears it when the order opens again. A rejected or returned order
--     keeps it: undoing the return puts the order back as it was.
-- F1/F6. A refund (is_return) set to delivered or completed closes as
--     refund_delivered whoever writes it, so the money reaches finances.
-- F1. The server may give the date a refund was really paid (Prime's), when
--     it closes one late. Everyone else gets now().
-- F11. The original's refunded amount follows the refund's own amount, which
--     staff can set by hand, and its date follows refund_paid_at.
-- F9. A closed refund is paid money: it cannot go to the trash.

CREATE OR REPLACE FUNCTION public.orders_stamp_delivered_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
    IF NEW.status IN ('delivered', 'completed') THEN
        IF NEW.delivered_at IS NULL
           AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
            NEW.delivered_at := now();
        END IF;
    ELSIF NEW.status IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed', 'in_transit', 'pending_checkout') THEN
        NEW.delivered_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.orders_refund_closes_as_refund()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
    NEW.status := 'refund_delivered';
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_refund_closes_as_refund() FROM PUBLIC, anon, authenticated;

-- BEFORE triggers run in name order: this one goes first so every other
-- trigger on orders sees the final status.
DROP TRIGGER IF EXISTS aa_orders_refund_closes_as_refund ON public.orders;
CREATE TRIGGER aa_orders_refund_closes_as_refund
    BEFORE INSERT OR UPDATE OF status ON public.orders
    FOR EACH ROW
    WHEN (NEW.is_return AND NEW.status IN ('delivered', 'completed'))
    EXECUTE FUNCTION public.orders_refund_closes_as_refund();

CREATE OR REPLACE FUNCTION public.orders_stamp_refund_paid_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NEW.status IS DISTINCT FROM 'refund_delivered' THEN
        NEW.refund_paid_at := NULL;
    ELSIF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'refund_delivered' THEN
        -- The server closes some refunds late and knows the real day (Prime's
        -- own date). A signed-in user never sets it, and nobody sets a future one.
        IF NEW.refund_paid_at IS NULL
           OR (TG_OP = 'UPDATE' AND NEW.refund_paid_at IS NOT DISTINCT FROM OLD.refund_paid_at)
           OR NEW.refund_paid_at > now()
           OR auth.role() IS NOT DISTINCT FROM 'authenticated' THEN
            NEW.refund_paid_at := now();
        END IF;
    ELSE
        NEW.refund_paid_at := OLD.refund_paid_at;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_original_refund_state(_original_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_tenant      uuid;
    v_items       jsonb;
    v_bought      integer;
    v_open        boolean;
    v_refunded_q  integer;
    v_amount      integer;
    v_hist_at     timestamptz;
    v_upd_at      timestamptz;
    v_prev_at     timestamptz;
    v_at          timestamptz;
    v_status      public.refund_status;
BEGIN
    IF _original_id IS NULL THEN RETURN; END IF;

    SELECT tenant_id, items, refunded_at INTO v_tenant, v_items, v_prev_at
      FROM public.orders WHERE id = _original_id AND NOT is_return;
    IF NOT FOUND THEN RETURN; END IF;

    SELECT COALESCE(SUM(GREATEST(0, round((i->>'quantity')::numeric))::integer), 0)
      INTO v_bought
      FROM jsonb_array_elements(COALESCE(v_items, '[]'::jsonb)) i;

    WITH refunds AS (
        SELECT r.id, r.status, r.price, r.items, r.updated_at, r.refund_paid_at
          FROM public.orders r
         WHERE r.original_order_id = _original_id
           AND r.tenant_id = v_tenant
           AND r.is_return
           AND r.deleted_at IS NULL
    ),
    per_refund AS (
        SELECT f.id, f.status, f.updated_at, f.refund_paid_at,
               COALESCE(
                   (SELECT SUM(a.qty) FROM public.after_sale_items a WHERE a.order_id = f.id AND a.tenant_id = v_tenant AND a.direction = 'back'),
                   (SELECT SUM(GREATEST(0, round((i->>'quantity')::numeric))::integer)
                      FROM jsonb_array_elements(COALESCE(f.items, '[]'::jsonb)) i)
               , 0) AS qty,
               -- The refund's own price, which staff can set by hand; the lines
               -- carry what the pieces were worth, not what was paid back.
               greatest(0, round(-coalesce(f.price, 0)))::integer AS amount
          FROM refunds f
    )
    SELECT
        bool_or(status NOT IN ('refund_delivered', 'refund_failed', 'rejected', 'cancelled')),
        COALESCE(SUM(qty)    FILTER (WHERE status = 'refund_delivered'), 0),
        COALESCE(SUM(amount) FILTER (WHERE status = 'refund_delivered'), 0),
        MAX(coalesce(refund_paid_at,
                     (SELECT MAX(h.changed_at) FROM public.order_status_history h
                       WHERE h.order_id = per_refund.id AND h.to_status = 'refund_delivered')))
            FILTER (WHERE status = 'refund_delivered'),
        MAX(updated_at) FILTER (WHERE status = 'refund_delivered')
      INTO v_open, v_refunded_q, v_amount, v_hist_at, v_upd_at
      FROM per_refund;

    -- When the customer was paid: refund_paid_at, else the status history for
    -- refunds made in this app; imported rows carry neither, so a date already
    -- on the original wins over the refund order's last-edited time.
    v_at := COALESCE(v_hist_at, v_prev_at, v_upd_at);

    v_status := CASE
        WHEN COALESCE(v_open, false) THEN 'pending'
        WHEN v_refunded_q = 0 THEN 'none'
        WHEN v_refunded_q >= v_bought THEN 'refunded'
        ELSE 'partial'
    END;

    PERFORM set_config('app.refund_state_sync', 'on', true);
    UPDATE public.orders
       SET refund_status   = v_status,
           refunded_amount = v_amount,
           refunded_at     = CASE WHEN v_status IN ('refunded', 'partial') THEN v_at END
     WHERE id = _original_id
       AND (refund_status, refunded_amount, refunded_at)
           IS DISTINCT FROM (v_status, v_amount, CASE WHEN v_status IN ('refunded', 'partial') THEN v_at END);
    PERFORM set_config('app.refund_state_sync', 'off', true);
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_original_refund_state(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_original_refund_state(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.orders_refuse_shipped_trash()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL
       AND OLD.status IN ('in_transit', 'delivered', 'completed', 'refund_delivered')
       AND NOT NEW.guide_practice THEN
        RAISE EXCEPTION 'order % has shipped (%): cancel or return it instead of moving it to the trash', OLD.order_id, OLD.status
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;

-- 4261102012 is on the road since it was moved back, with the delivery day of
-- its first try. The same repair the trigger now does, for rows already there.
UPDATE public.orders
   SET delivered_at = NULL
 WHERE delivered_at IS NOT NULL
   AND status IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed', 'in_transit', 'pending_checkout');
