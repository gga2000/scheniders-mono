-- Grow page, "stuck at a step" groups (admin app package 6, idea 15).
-- admin_grow_board gains two facts per open shop so the composer can pick
-- the shops stuck at a setup step without a second read:
--   orders    : real orders, all time (same rule as the doors' order sum:
--               not test, not deleted, not pending_checkout)
--   published : the store was published at least once (store_config_rev,
--               raised only by a publish)
-- Everything else is the function from 20261216060300_grow_tools.sql.

CREATE OR REPLACE FUNCTION public.admin_grow_board()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _now constant timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_grow_board is service-role only' USING ERRCODE = '42501';
    END IF;

    RETURN (
        WITH paid AS (
            SELECT p.tenant_id, p.paid_at, p.paid_until FROM public.paid_plan_months() p
        ),
        open_shops AS (
            SELECT s.tenant_id, s.status, s.plan FROM public.plan_control_shops() s
        ),
        every_shop AS (
            SELECT t.id, t.created_at, t.signup_source, t.signup_detail,
                   CASE WHEN EXISTS (SELECT 1 FROM public.leads l WHERE l.converted_tenant_id = t.id) THEN 'staff'
                        ELSE coalesce(t.signup_source, 'unknown') END AS door,
                   EXISTS (SELECT 1 FROM paid p WHERE p.tenant_id = t.id) AS ever_paid,
                   (SELECT count(*) FROM public.orders o
                     WHERE o.tenant_id = t.id AND NOT coalesce(o.is_test, false)
                       AND o.deleted_at IS NULL AND o.status::text <> 'pending_checkout') AS orders
              FROM public.tenants t
             WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
        )
        SELECT jsonb_build_object(
            'read_at', _now,
            'next_send_at', public.shop_message_next_at(_now),
            'paying_now', (SELECT count(DISTINCT p.tenant_id) FROM paid p WHERE p.paid_at <= _now AND p.paid_until > _now),
            'paying_4w_ago', (SELECT count(DISTINCT p.tenant_id) FROM paid p
                               WHERE p.paid_at <= _now - interval '28 days' AND p.paid_until > _now - interval '28 days'),
            'shops', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'tenant_id', t.id,
                           'display_id', t.display_id,
                           'name', t.business_name,
                           'status', o.status,
                           'plan', o.plan,
                           'trial_ends_at', t.trial_ends_at,
                           'created_at', t.created_at,
                           'paying', EXISTS (SELECT 1 FROM paid p WHERE p.tenant_id = t.id
                                               AND p.paid_at <= _now AND p.paid_until > _now),
                           'has_owner', public.shop_message_owner(t.id) IS NOT NULL,
                           'orders', coalesce(e.orders, 0),
                           'published', coalesce(t.store_config_rev, 0) > 0
                       ) ORDER BY t.created_at DESC, t.id)
                  FROM open_shops o JOIN public.tenants t ON t.id = o.tenant_id
                  LEFT JOIN every_shop e ON e.id = t.id
            ), '[]'::jsonb),
            'doors', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'door', d.door, 'shops', d.shops, 'paid', d.paid, 'orders', d.orders,
                           'details', d.details) ORDER BY d.shops DESC, d.door)
                  FROM (
                        SELECT e.door, count(*)::integer AS shops,
                               count(*) FILTER (WHERE e.ever_paid)::integer AS paid,
                               coalesce(sum(e.orders), 0)::integer AS orders,
                               coalesce((SELECT jsonb_agg(jsonb_build_object('detail', x.signup_detail, 'shops', x.n)
                                                          ORDER BY x.n DESC, x.signup_detail)
                                           FROM (SELECT e2.signup_detail, count(*)::integer AS n
                                                   FROM every_shop e2
                                                  WHERE e2.door = e.door AND e2.signup_detail IS NOT NULL
                                                  GROUP BY e2.signup_detail
                                                  ORDER BY count(*) DESC, e2.signup_detail
                                                  LIMIT 5) x), '[]'::jsonb) AS details
                          FROM every_shop e
                         GROUP BY e.door
                  ) d
            ), '[]'::jsonb),
            'messages', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'id', m.id, 'body', m.body, 'group_label', m.group_label,
                           'shops', cardinality(m.tenant_ids),
                           'tested_at', m.tested_at, 'sent_at', m.sent_at,
                           'by', coalesce(a.display_name, a.email),
                           'reached', m.shops_reached,
                           'opened', (SELECT count(*) FROM public.shop_message_recipients r
                                        JOIN public.notifications n ON n.id = r.notification_id
                                       WHERE r.message_id = m.id
                                         AND (EXISTS (SELECT 1 FROM public.notification_user_state us
                                                       WHERE us.notification_id = r.notification_id
                                                         AND us.user_id = r.user_id AND us.read_at IS NOT NULL)
                                              OR EXISTS (SELECT 1 FROM public.notification_feed_state fs
                                                          WHERE fs.user_id = r.user_id
                                                            AND fs.read_before >= n.created_at)))
                       ) ORDER BY m.id DESC)
                  FROM (SELECT * FROM public.shop_messages ORDER BY id DESC LIMIT 20) m
                  LEFT JOIN public.admin_users a ON a.user_id = m.created_by
            ), '[]'::jsonb)
        )
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_grow_board() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grow_board() TO service_role;
