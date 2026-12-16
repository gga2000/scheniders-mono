-- push_rings once more, as it is live (16 Dec): group messages to owners
-- (fermi.message, 20261216060300_grow_tools.sql) and the trial reminder
-- (billing.trial_reminder, 20261216020000_admin_trial_tools.sql). Both
-- threads restated the whole function; replayed in version order, 0603
-- would drop the trial reminder, so this puts back the one live body.

CREATE OR REPLACE FUNCTION public.push_rings(p_type text, p_category text, p_actor text, p_payload jsonb, p_entity_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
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
        WHEN p_type IN ('chat.mention', 'support.reply', 'fermi.message', 'team.member_joined', 'team.role_changed',
                        'digest', 'billing.trial_reminder')
            THEN true
        ELSE false
    END
$$;
REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) TO service_role;
