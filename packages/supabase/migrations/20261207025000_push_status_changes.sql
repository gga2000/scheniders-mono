-- Push: order status changes ring on the computer again (Ali, 7 Dec 2026,
-- 05:46 Baghdad, after seeing round 1 live: "bring status changes on pc").
--
-- Every real status move rings now, worded in plain words by send-order-push
-- (compose.ts), and each order's pop-ups share one tag so the computer shows
-- one pop-up per order that updates in place instead of a stack.
-- Still one pop-up per event: a Prime order refused or coming back rings from
-- Prime's own row, not from the status row, and Prime's "delivered" row stays
-- in the bell (the status row already says it).

CREATE OR REPLACE FUNCTION public.push_rings(
    p_type text, p_category text, p_actor text, p_payload jsonb, p_entity_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN public.notification_kind(p_type, p_category) = 'attention' THEN true
        -- An unfinished checkout is not an order yet (the phone skips it too).
        WHEN p_type = 'order.created'
            THEN COALESCE(p_payload ->> 'new_status', 'new') IN ('new', 'confirmed')
        WHEN p_type = 'order.status_changed' THEN
            CASE
                WHEN p_payload ->> 'new_status' IS NULL
                     OR p_payload ->> 'old_status' IS NOT DISTINCT FROM p_payload ->> 'new_status'
                    THEN false
                WHEN p_payload ->> 'new_status' IN ('rejected', 'return_pending')
                    THEN NOT EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
                ELSE true
            END
        WHEN p_type = 'order.bulk_status_changed' THEN true
        WHEN p_type IN ('chat.mention', 'support.reply', 'team.member_joined', 'team.role_changed', 'digest')
            THEN true
        ELSE false
    END
$function$;

REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
