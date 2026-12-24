-- The rules around a refund or swap of a swapped piece (Ali, 24 Dec 2026):
-- goes with refund_or_swap_a_swapped_piece.
--
-- 1. orders_refuse_second_refund counts pieces per source order.
-- 2. orders_guard_exchanged_original_status also protects such a replacement.
-- 3. refresh_original_refund_state counts the pieces that swaps added.
-- 4. customer_order_facts lets the difference paid at a swap come back too.

CREATE OR REPLACE FUNCTION public.orders_refuse_second_refund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_items  jsonb;
    v_source uuid;
BEGIN
    IF NOT (OLD.deleted_at IS NOT NULL OR OLD.status IN ('cancelled', 'refund_failed', 'rejected'))
       OR NEW.deleted_at IS NOT NULL OR NEW.status IN ('cancelled', 'refund_failed', 'rejected') THEN
        RETURN NEW;
    END IF;
    -- A split already took its pieces off the original's lines.
    IF EXISTS (SELECT 1 FROM public.order_split_log l WHERE l.return_order_id = NEW.id) THEN
        RETURN NEW;
    END IF;

    -- The order the pieces came from: a refund of a replacement keeps the first
    -- sale in original_order_id and the replacement in its lines.
    SELECT a.original_order_id INTO v_source
      FROM public.after_sale_items a
     WHERE a.order_id = NEW.id AND a.tenant_id = NEW.tenant_id AND a.direction = 'back'
     LIMIT 1;
    v_source := coalesce(v_source, NEW.original_order_id);

    -- The lock create_after_sale_order takes: one refund of an original at a time.
    SELECT CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END INTO v_items
      FROM public.orders o
     WHERE o.id = v_source AND o.tenant_id = NEW.tenant_id
       FOR UPDATE;

    IF EXISTS (
        WITH bought AS (
            SELECT x.ord - 1 AS idx, (x.line->>'quantity')::numeric AS qty,
                   coalesce(nullif(x.line->>'variant_id', ''), nullif(x.line->>'product_id', ''), x.line->>'name') AS piece
              FROM jsonb_array_elements(v_items) WITH ORDINALITY AS x(line, ord)
        ), children AS (
            SELECT c.id, CASE WHEN jsonb_typeof(c.items) = 'array' THEN c.items ELSE '[]'::jsonb END AS items,
                   EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = c.id) AS listed
              FROM public.orders c
             WHERE c.tenant_id = NEW.tenant_id
               AND (c.id IN (SELECT a.order_id FROM public.after_sale_items a
                              WHERE a.original_order_id = v_source AND a.direction = 'back')
                    OR (c.original_order_id = v_source
                        AND NOT EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = c.id)))
               AND (c.is_return OR c.is_replacement)
               AND (c.id = NEW.id OR (c.deleted_at IS NULL AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')))
               AND NOT EXISTS (SELECT 1 FROM public.order_split_log l WHERE l.return_order_id = c.id)
        ), taken AS (
            SELECT ch.id, b.piece, a.qty::numeric AS qty
              FROM children ch
              JOIN public.after_sale_items a ON a.order_id = ch.id AND a.direction = 'back'
              JOIN bought b ON b.idx = a.original_line_index
            UNION ALL
            -- Refunds from before after_sale_items have only their lines.
            SELECT ch.id, coalesce(nullif(e.line->>'variant_id', ''), nullif(e.line->>'product_id', ''), e.line->>'name'),
                   (e.line->>'quantity')::numeric
              FROM children ch CROSS JOIN LATERAL jsonb_array_elements(ch.items) AS e(line)
             WHERE NOT ch.listed
        )
        SELECT 1
          FROM taken t
          JOIN (SELECT piece, sum(qty) AS qty FROM bought GROUP BY piece) b ON b.piece = t.piece
         GROUP BY t.piece, b.qty
        HAVING coalesce(sum(t.qty) FILTER (WHERE t.id = NEW.id), 0) > 0
           AND coalesce(sum(t.qty) FILTER (WHERE t.id <> NEW.id), 0) > 0
           AND sum(t.qty) > b.qty
    ) THEN
        RAISE EXCEPTION 'the pieces of order % were already taken back by another refund', NEW.order_id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.orders_guard_exchanged_original_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    IF NOT COALESCE(OLD.is_return, false)
       AND NEW.status::text IN ('rejected', 'no_response', 'cancelled')
       AND (OLD.status::text IN ('delivered', 'completed')
            OR public.order_was_delivered(OLD.id, OLD.delivered_at))
       AND (EXISTS (SELECT 1 FROM public.orders c
                     WHERE c.original_order_id = OLD.id
                       AND c.tenant_id = OLD.tenant_id
                       AND c.deleted_at IS NULL)
            -- A replacement whose pieces were refunded or swapped again.
            OR EXISTS (SELECT 1 FROM public.after_sale_items a
                         JOIN public.orders c ON c.id = a.order_id
                        WHERE a.original_order_id = OLD.id
                          AND a.tenant_id = OLD.tenant_id
                          AND c.deleted_at IS NULL)) THEN
        RAISE EXCEPTION 'This order was delivered and has an exchange or return. Keep it delivered and record the outcome on the exchange or return order.'
            USING ERRCODE = '23514';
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

    -- Swaps change how many pieces the customer holds (one bottle for two):
    -- the sale is fully refunded only when those came back too.
    SELECT v_bought + COALESCE(SUM(CASE a.direction WHEN 'out' THEN a.qty ELSE -a.qty END), 0)::integer
      INTO v_bought
      FROM public.orders c
      JOIN public.after_sale_items a ON a.order_id = c.id AND a.tenant_id = v_tenant
     WHERE c.original_order_id = _original_id
       AND c.tenant_id = v_tenant
       AND c.is_replacement
       AND c.deleted_at IS NULL
       AND c.status NOT IN ('cancelled', 'rejected');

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

CREATE OR REPLACE VIEW public.customer_order_facts AS
WITH src AS (
    SELECT
        o.*,
        orig.id     AS orig_id,
        orig.order_id AS orig_order_id,
        -- All the customer paid for the purchase: its price and the
        -- differences paid at its swaps. What can come back is never more.
        abs(COALESCE(orig.price, 0)) + COALESCE(sw.paid_more, 0) AS orig_paid,
        -- An exchanged purchase stays a purchase: staff used to mark the
        -- delivered original "rejected" (or cancelled / no answer) once an
        -- exchange or return was made for it. The customer paid and kept an
        -- item, so it counts as delivered.
        CASE WHEN ex.exchanged THEN 'delivered' ELSE o.status::text END AS eff_status,
        -- Same rule for the purchase an after-sale row points at (that row is
        -- itself the exchange or return).
        CASE WHEN oex.exchanged THEN 'delivered' ELSE orig.status::text END AS orig_eff_status
    FROM public.orders o
    LEFT JOIN public.orders orig
           ON orig.id = o.original_order_id
          AND orig.tenant_id = o.tenant_id
          AND orig.deleted_at IS NULL
          AND NOT COALESCE(orig.is_test, false)
    -- Looked up once per row, and only for a closed-unsold purchase.
    LEFT JOIN LATERAL (
        SELECT true AS exchanged
         WHERE NOT COALESCE(o.is_return, false)
           AND o.status::text IN ('rejected', 'no_response', 'cancelled')
           AND public.order_was_delivered(o.id, o.delivered_at)
           AND EXISTS (SELECT 1 FROM public.orders c
                        WHERE c.original_order_id = o.id
                          AND c.tenant_id = o.tenant_id
                          AND c.deleted_at IS NULL)
    ) ex ON true
    LEFT JOIN LATERAL (
        SELECT true AS exchanged
         WHERE NOT COALESCE(orig.is_return, false)
           AND orig.status::text IN ('rejected', 'no_response', 'cancelled')
           AND public.order_was_delivered(orig.id, orig.delivered_at)
    ) oex ON true
    LEFT JOIN LATERAL (
        SELECT sum(r.price) AS paid_more
          FROM public.orders r
         WHERE r.original_order_id = orig.id
           AND r.tenant_id = o.tenant_id
           AND r.is_replacement
           AND r.price > 0
           AND r.deleted_at IS NULL
           AND r.status::text IN ('completed', 'delivered')
    ) sw ON true
    WHERE o.phone IS NOT NULL
      AND o.deleted_at IS NULL
      AND NOT COALESCE(o.is_archived, false)
      AND NOT COALESCE(o.is_test, false)
      AND o.status::text <> 'pending_checkout'
      AND public.normalize_phone_for_search(o.phone) <> ''
),
f AS (
    SELECT
        s.tenant_id,
        public.normalize_phone_for_search(s.phone)                 AS norm_phone,
        s.id,
        public.order_base_id(COALESCE(s.orig_order_id, s.order_id)) AS base_id,
        s.created_at,
        s.eff_status                                               AS status,
        COALESCE(s.is_return, false)                               AS is_return,
        s.customer_name,
        s.city,
        s.governorate_code,
        s.secondary_phone,
        s.address_details,
        s.price,
        s.items,
        s.orig_id,
        s.orig_paid,
        s.orig_eff_status,
        (s.eff_status = 'refund_delivered'
            OR s.refunded_at IS NOT NULL
            OR s.refund_status::text IN ('pending', 'refunded'))  AS is_refund_signal,
        -- Severe risk is a refused or unanswered purchase. A refused return
        -- pickup is not the customer refusing to pay.
        (NOT COALESCE(s.is_return, false)
            AND s.eff_status IN ('rejected', 'no_response'))       AS is_severe
    FROM src s
)
SELECT
    f.tenant_id,
    f.norm_phone,
    f.id,
    f.base_id,
    f.created_at,
    f.status,
    f.is_return,
    f.customer_name,
    f.city,
    f.governorate_code,
    f.secondary_phone,
    f.address_details,
    -- One delivery per purchase: a split order (LF-123-1, LF-123-2) delivered
    -- in two parcels is one delivered order, not two.
    (NOT f.is_return AND f.orig_id IS NULL
        AND f.status IN ('completed', 'delivered')
        AND row_number() OVER (
            PARTITION BY f.tenant_id, f.norm_phone, f.base_id,
                         (NOT f.is_return AND f.orig_id IS NULL AND f.status IN ('completed', 'delivered'))
            ORDER BY f.created_at, f.id) = 1)                      AS is_delivered,
    CASE
        WHEN NOT f.is_return AND f.status IN ('completed', 'delivered') AND f.orig_id IS NULL
            THEN COALESCE(f.price, 0)
        WHEN NOT f.is_return AND f.status IN ('completed', 'delivered')
             AND f.orig_eff_status IN ('completed', 'delivered')
            THEN greatest(COALESCE(f.price, 0), -f.orig_paid)
        WHEN f.is_return AND f.status = 'refund_delivered'
             AND f.orig_eff_status IN ('completed', 'delivered')
            THEN -least(abs(COALESCE(f.price, 0)), f.orig_paid)
        ELSE 0
    END                                                            AS spend_delta,
    f.is_refund_signal,
    CASE
        WHEN NOT f.is_return AND f.orig_id IS NULL
             AND f.status IN ('completed', 'delivered')
             AND jsonb_typeof(f.items) = 'array'
            THEN (SELECT COALESCE(sum((e ->> 'quantity')::numeric), 0) FROM jsonb_array_elements(f.items) e)
        ELSE 0
    END                                                            AS delivered_items,
    f.is_severe,
    -- A refund is a minor signal, once per purchase, and not on top of a
    -- purchase that already counts as severe.
    (f.is_refund_signal
        AND NOT bool_or(f.is_severe) OVER (PARTITION BY f.tenant_id, f.norm_phone, f.base_id)) AS is_minor_refund
FROM f;
