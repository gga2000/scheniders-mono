-- Trials, 7-day track: one trial shop that never set a delivery fee made
-- "delivery prices" null, neither done nor not done, and the page refused the
-- whole answer, so nobody could open it (24 Dec 2026). It is false now.
-- Reads only.

CREATE OR REPLACE FUNCTION public.admin_trial_tracks()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_tracks is service-role only' USING ERRCODE = '42501';
    END IF;

    -- The same shops as admin_trial_pipeline: on trial now, or its trial
    -- ended and it has not paid. A step that is done but whose day was never
    -- recorded (a logo, a fee typed in the sign-up wizard) comes with at null.
    RETURN coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                   'tenant_id', t.id,
                   'display_id', t.display_id,
                   'name', t.business_name,
                   'slug', t.slug,
                   'created_at', t.created_at,
                   'trial_ends_at', t.trial_ends_at,
                   'owner_phone', nullif(btrim(coalesce(t.contact_phone, '')), ''),
                   -- What a month costs once the trial ends, for the "ask to subscribe" text.
                   'plan_price_iqd', pl.base_price_iqd,
                   'steps', jsonb_build_array(
                       jsonb_build_object('key', 'first_product', 'done', pr.first_at IS NOT NULL, 'at', pr.first_at),
                       jsonb_build_object('key', 'store_look',
                           'done', coalesce(t.store_config_rev, 0) > 0 OR sh.logo,
                           'at', CASE WHEN coalesce(t.store_config_rev, 0) > 0 OR sh.logo THEN ver.first_at END),
                       jsonb_build_object('key', 'delivery_prices', 'done', sh.fees,
                           'at', CASE WHEN sh.fees THEN ver.first_fees_at END),
                       jsonb_build_object('key', 'first_order', 'done', o.first_at IS NOT NULL, 'at', o.first_at),
                       jsonb_build_object('key', 'courier_link', 'done', pc.linked_at IS NOT NULL, 'at', pc.linked_at),
                       jsonb_build_object('key', 'first_money', 'done', m.first_at IS NOT NULL, 'at', m.first_at)
                   ),
                   'check', jsonb_build_object(
                       'logo', sh.logo,
                       'products', coalesce(pr.live, 0),
                       'products_without_photo', coalesce(pr.no_photo, 0),
                       'delivery_prices', sh.fees,
                       'store_visitors', coalesce(v.visitors, 0)
                   ),
                   'orders', coalesce(o.orders, 0),
                   'delivered', coalesce(o.delivered, 0),
                   'lock_reason', lk.reason,
                   'exit_reason', CASE WHEN x.tenant_id IS NULL THEN NULL ELSE jsonb_build_object(
                       'reason', x.reason, 'note', x.note, 'at', x.updated_at) END
               ) ORDER BY t.created_at, t.id)
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         CROSS JOIN LATERAL (
                SELECT nullif(btrim(coalesce(t.branding ->> 'logo_url', '')), '') IS NOT NULL AS logo,
                       -- The delivery screen never saves rates without a default fee,
                       -- and the sign-up wizard writes one only when the merchant typed it.
                       -- A shop that never opened that screen has no such key: that is "not done", never null.
                       coalesce(jsonb_typeof(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'default_rate') = 'object', false)
                       OR coalesce(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'rates', '{}'::jsonb) <> '{}'::jsonb
                       AS fees
         ) sh
          LEFT JOIN LATERAL (
                SELECT min(p.created_at) AS first_at,
                       count(*) FILTER (WHERE NOT p.is_archived)::integer AS live,
                       count(*) FILTER (WHERE NOT p.is_archived
                                          AND nullif(btrim(coalesce(p.image_url, '')), '') IS NULL
                                          AND coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(p.gallery_urls) = 'array'
                                                                               THEN p.gallery_urls END), 0) = 0)::integer AS no_photo
                  FROM public.products p
                 WHERE p.tenant_id = t.id AND NOT coalesce(p.is_supply, false)
          ) pr ON true
          LEFT JOIN LATERAL (
                SELECT min(sv.created_at) AS first_at,
                       min(sv.created_at) FILTER (WHERE sv.config -> 'commerce' -> 'shipping' IS NOT NULL
                                                   AND sv.config -> 'commerce' -> 'shipping' <> 'null'::jsonb) AS first_fees_at
                  FROM public.store_config_versions sv
                 WHERE sv.tenant_id = t.id
          ) ver ON true
          LEFT JOIN LATERAL (
                SELECT min(f.created_at) AS first_at,
                       count(*)::integer AS orders,
                       count(*) FILTER (WHERE f.is_earned)::integer AS delivered
                  FROM public.admin_order_facts f
                 WHERE f.tenant_id = t.id
          ) o ON true
          LEFT JOIN LATERAL (
                SELECT p.created_at AS linked_at
                  FROM public.prime_connections p
                 WHERE p.tenant_id = t.id AND p.is_active
          ) pc ON true
          LEFT JOIN LATERAL (
                SELECT min(w.created_at) AS first_at
                  FROM public.wallet_transactions w
                 WHERE w.tenant_id = t.id AND w.type = 'topup' AND w.amount_iqd > 0
          ) m ON true
          LEFT JOIN LATERAL (
                SELECT count(DISTINCT e.visitor_key)::integer AS visitors
                  FROM public.storefront_events e
                 WHERE e.tenant_id = t.id AND e.event_type = 'page_view'
          ) v ON true
          LEFT JOIN LATERAL (
                SELECT b.reason FROM public.tenant_billing_lock(t.id) b
                 WHERE b.reason IS NOT NULL LIMIT 1
          ) lk ON true
          LEFT JOIN public.shop_exit_reasons x ON x.tenant_id = t.id
         WHERE public.tenant_effective_status(t.status, t.restrictions) = 'trial'
           AND NOT t.is_demo
           AND NOT t.is_prospect
           AND t.plan IS DISTINCT FROM 'internal'
    ), '[]'::jsonb);
END;
$function$;
