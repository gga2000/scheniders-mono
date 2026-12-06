-- =====================================================================
-- Post-purchase deal: append the add-on in one guarded statement, and name
-- who did it in the order's activity feed.
-- =====================================================================
-- The thank-you page's add-on (apps/storefront/app/api/checkout/orders/[id]/
-- upsell) wrote the order with the service role, so log_order_events had no
-- auth.uid() and the merchant's feed read "System" changed the items and the
-- price. The shopper did, through the store. This function is now the only
-- writer of that add:
--   - it appends the line in SQL (items || line), on the version the route
--     read, while the order is still `new` and not deleted: a concurrent edit
--     or a status move makes it match nothing, as before;
--   - for this transaction only it sets `fermi.order_event_actor` to the
--     storefront's actor label (order_source_actor_label, the same name the
--     order's creation shows), which order_event_actor_name now returns when
--     there is no signed-in user.
-- A signed-in staff member's own name still wins: the setting is read only
-- when p_uid is NULL. Service role only.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.order_event_actor_name(p_uid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE
        WHEN p_uid IS NULL THEN nullif(current_setting('fermi.order_event_actor', true), '')
        ELSE coalesce(
            (SELECT nullif(btrim(up.display_name), '') FROM public.user_profiles up WHERE up.id = p_uid),
            (SELECT u.email FROM auth.users u WHERE u.id = p_uid)
        )
    END;
$function$;

CREATE OR REPLACE FUNCTION public.post_purchase_append_line(
    _order_id uuid,
    _tenant_id uuid,
    _version integer,
    _line jsonb,
    _price numeric,
    _delivery_fee numeric
)
 RETURNS TABLE (price numeric, delivery_fee numeric)
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF jsonb_typeof(_line) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'post_purchase_append_line: _line must be a JSON object';
    END IF;
    PERFORM set_config('fermi.order_event_actor', public.order_source_actor_label('storefront'), true);
    RETURN QUERY
    UPDATE public.orders o
       SET items = coalesce(o.items, '[]'::jsonb) || jsonb_build_array(_line),
           price = _price,
           delivery_fee = _delivery_fee
     WHERE o.id = _order_id
       AND o.tenant_id = _tenant_id
       AND o.version = _version
       AND o.status = 'new'
       AND o.deleted_at IS NULL
    RETURNING o.price, o.delivery_fee;
END;
$function$;

REVOKE ALL ON FUNCTION public.post_purchase_append_line(uuid, uuid, integer, jsonb, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_purchase_append_line(uuid, uuid, integer, jsonb, numeric, numeric) TO service_role;
