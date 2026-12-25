-- «فيرمي انتبهلك هالأسبوع»: what Fermi did by itself for the shop, on Home.
--
-- Three things, each read from the shop's own orders of the period:
--   repeat     the same shopper sent the same order again and the checkout
--              answered with the first one (create_storefront_order's guard).
--              It left no trace until now; the storefront writes an order event
--              on the order that stayed, so this starts at zero.
--   refuser    Shield flagged the customer (red or yellow) when the order was decided.
--   confirmed  the customer confirmed with the WhatsApp button, no call.
-- Counts and the latest orders only; no money.

ALTER TABLE public.order_events DROP CONSTRAINT order_events_kind_check;
ALTER TABLE public.order_events ADD CONSTRAINT order_events_kind_check CHECK (kind = ANY (ARRAY[
    'edit', 'flag', 'label_printed', 'courier_submitted', 'courier_status', 'courier_synced',
    'courier_sync_failed', 'courier_cancelled', 'courier_resent', 'payment_checked', 'payment_unchecked',
    'refund_status', 'self_confirmed', 'shopper_request', 'shopper_request_answered', 'repeat_stopped'
]::text[]));

-- SECURITY INVOKER: the caller's own row rules on orders, order_events and
-- order_status_history apply, and the shop is named on top of them.
CREATE OR REPLACE FUNCTION public.fermi_caught(p_tenant_id uuid, p_from timestamptz)
RETURNS TABLE (kind text, total integer, id uuid, order_id text, customer_name text, at timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH week AS (
        SELECT o.id, o.order_id, o.customer_name, o.shield_snapshot
          FROM public.orders o
         WHERE o.tenant_id = p_tenant_id
           AND o.created_at >= p_from
           AND o.deleted_at IS NULL
           AND o.is_test IS NOT TRUE
    ), caught AS (
        SELECT 'repeat' AS kind, w.id, w.order_id, w.customer_name, max(e.created_at) AS at
          FROM week w
          JOIN public.order_events e ON e.order_id = w.id AND e.kind = 'repeat_stopped'
         GROUP BY 2, 3, 4
        UNION ALL
        SELECT 'refuser', w.id, w.order_id, w.customer_name, (w.shield_snapshot->>'at')::timestamptz
          FROM week w
         WHERE (w.shield_snapshot->>'flagged')::boolean
        UNION ALL
        SELECT 'confirmed', w.id, w.order_id, w.customer_name, max(h.changed_at)
          FROM week w
          JOIN public.order_status_history h
            ON h.order_id = w.id AND h.to_status = 'confirmed' AND h.changed_by = 'whatsapp_bot'
         GROUP BY 2, 3, 4
    ), ranked AS (
        SELECT c.*, count(*) OVER (PARTITION BY c.kind) AS total,
               row_number() OVER (PARTITION BY c.kind ORDER BY c.at DESC, c.id) AS n
          FROM caught c
    )
    SELECT r.kind, r.total::integer, r.id, r.order_id, r.customer_name, r.at
      FROM ranked r
     WHERE r.n <= 8
     ORDER BY r.kind, r.n;
$function$;

REVOKE ALL ON FUNCTION public.fermi_caught(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fermi_caught(uuid, timestamptz) TO authenticated, service_role;
