-- =============================================================================
-- cod_risk_signals: the customer's own unfinished checkout is not a duplicate
-- =============================================================================
-- Seen 6 Dec 2026 on shop #100012, order #4686: «طلب مكرر خلال ٢٤ ساعة», but
-- the merchant could not find a second order. The "other order" was the same
-- customer's checkout three minutes earlier (#4684, status pending_checkout:
-- the phone the shopper typed, kept as an abandoned cart). Checkout reads
-- cod_risk_signals BEFORE it inserts the order, so that cart still counted as
-- an open order. The insert then trashed the cart as 'returned' and linked it
-- (orders_abandoned_cart_after_insert, the «رجع يطلب» chip). The warning
-- pointed at the same purchase, sitting in the trash.
--
-- Every pending_checkout row for a phone is resolved by the next real order
-- from that phone (the after-insert trigger trashes all of them), so it is
-- never a second order. It no longer counts toward duplicate_order,
-- order_velocity or duplicate_of_order_id. Real open orders (new, contacted,
-- confirmed) still do. Only the "recent" query changes; the rest of the body
-- is 20261030225257 as live.
--
-- Data: the storefront orders stamped with this false duplicate are the ones
-- whose duplicate_of_order_id is the very cart they replaced
-- (abandoned_cart_order_id) and that cart was the only open order counted
-- (open_orders_24h = 1). Three rows, all shop #100012 (#4347, #4508, #4686),
-- measured 6 Dec. 'duplicate_order' comes off attention_reasons and
-- risk_metadata.reasons; other reasons stay; needs_attention follows what is
-- left. The cart link (abandoned_cart_order_id) is untouched.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.cod_risk_signals(_tenant_id uuid, _phone text, _address text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    norm text := public.normalize_phone_for_search(COALESCE(_phone, ''));
    sc record;
    recent record;
    blocked boolean;
    lvl text;
    tier text;
    reasons text[] := ARRAY[]::text[];
    addr_len int := length(btrim(COALESCE(_address, '')));
BEGIN
    IF norm = '' THEN
        RETURN jsonb_build_object('level', 'low', 'reasons', reasons, 'total_orders', 0);
    END IF;

    SELECT
        count(DISTINCT f.base_id) FILTER (WHERE NOT f.is_return) AS total_orders,
        count(*) FILTER (WHERE f.is_delivered) AS completed_count,
        count(*) FILTER (WHERE f.is_severe) AS severe_count,
        count(*) FILTER (WHERE f.is_severe
                           AND f.created_at >= now() - interval '6 months') AS recent_severe_count,
        count(*) FILTER (WHERE NOT f.is_return AND f.status = 'cancelled')
          + count(DISTINCT f.base_id) FILTER (WHERE f.is_minor_refund) AS moderate_count,
        count(*) FILTER (WHERE NOT f.is_return AND f.status = 'cancelled'
                           AND f.created_at >= now() - interval '6 months')
          + count(DISTINCT f.base_id) FILTER (WHERE f.is_minor_refund
                           AND f.created_at >= now() - interval '6 months') AS recent_moderate_count
    INTO sc
    FROM public.customer_order_facts f
    WHERE f.tenant_id = _tenant_id
      AND f.norm_phone = norm;

    -- Real orders only. An unfinished checkout (pending_checkout) for this
    -- phone is the purchase being placed now: the order's insert trashes it
    -- as 'returned' (orders_abandoned_cart_after_insert).
    SELECT
        count(*) FILTER (WHERE o.created_at >= now() - interval '1 hour') AS last_hour,
        count(*) FILTER (WHERE o.status IN ('new','contacted','confirmed')) AS open_day,
        (array_agg(o.id ORDER BY o.created_at DESC) FILTER (
            WHERE o.status IN ('new','contacted','confirmed')))[1] AS latest_open_id
    INTO recent
    FROM public.orders o
    WHERE o.tenant_id = _tenant_id
      AND o.deleted_at IS NULL
      AND o.status <> 'pending_checkout'
      AND o.created_at >= now() - interval '24 hours'
      AND public.normalize_phone_for_search(o.phone) = norm;

    SELECT EXISTS (
        SELECT 1 FROM public.blacklist b
        WHERE b.tenant_id = _tenant_id
          AND public.normalize_phone_for_search(b.phone) = norm
    ) INTO blocked;

    lvl := public.risk_level_calc(sc.severe_count::int, sc.recent_severe_count::int, sc.moderate_count::int, sc.recent_moderate_count::int, blocked);
    tier := public.value_tier_calc(sc.completed_count::int);

    IF lvl IN ('high', 'blocked') THEN reasons := array_append(reasons, 'high_risk_customer'); END IF;
    IF recent.open_day > 0 THEN reasons := array_append(reasons, 'duplicate_order'); END IF;
    IF recent.last_hour >= 2 THEN reasons := array_append(reasons, 'order_velocity'); END IF;
    IF addr_len < 10 THEN reasons := array_append(reasons, 'address_incomplete'); END IF;

    RETURN jsonb_build_object(
        'level', lvl,
        'value_tier', tier,
        'is_blacklisted', blocked,
        'total_orders', sc.total_orders,
        'completed_count', sc.completed_count,
        'severe_count', sc.severe_count,
        'recent_severe_count', sc.recent_severe_count,
        'moderate_count', sc.moderate_count,
        'recent_moderate_count', sc.recent_moderate_count,
        'open_orders_24h', recent.open_day,
        'orders_last_hour', recent.last_hour,
        'duplicate_of_order_id', recent.latest_open_id,
        'address_length', addr_len,
        'reasons', to_jsonb(reasons)
    );
END;
$function$;

-- CREATE OR REPLACE keeps the grants; restated so the file stands alone.
REVOKE ALL ON FUNCTION public.cod_risk_signals(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cod_risk_signals(uuid, text, text) TO service_role;

UPDATE public.orders o
SET attention_reasons = array_remove(o.attention_reasons, 'duplicate_order'),
    needs_attention = cardinality(array_remove(o.attention_reasons, 'duplicate_order')) > 0,
    risk_metadata = o.risk_metadata || jsonb_build_object(
        'reasons', (o.risk_metadata -> 'reasons') - 'duplicate_order',
        'open_orders_24h', 0,
        'duplicate_of_order_id', NULL)
WHERE o.attention_reasons @> ARRAY['duplicate_order']::text[]
  AND o.abandoned_cart_order_id IS NOT NULL
  AND o.risk_metadata ->> 'duplicate_of_order_id' = o.abandoned_cart_order_id::text
  AND (o.risk_metadata ->> 'open_orders_24h')::int = 1;
