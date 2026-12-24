-- Set-up call desk: the logo step reads the logo where the store shows it
-- from (store config brand_kit.identity, set in the store editor), then
-- tenants.branding, as packages/shared/src/shop-identity.ts does. It read
-- only branding, so a shop with a logo set in the editor was shown without one.
-- CREATE OR REPLACE keeps the grants (service role only).

CREATE OR REPLACE FUNCTION public.admin_setup_facts(_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_setup_facts is service-role only' USING ERRCODE = '42501';
    END IF;
    RETURN (
        SELECT jsonb_build_object(
            'tenant_id', t.id,
            'name', t.business_name,
            'display_id', t.display_id,
            'slug', t.slug,
            'owner_phone', nullif(btrim(coalesce(t.contact_phone, '')), ''),
            'products', (SELECT count(*) FROM public.products p
                          WHERE p.tenant_id = t.id AND NOT p.is_archived AND NOT coalesce(p.is_supply, false)),
            'logo', nullif(btrim(coalesce(t.store_config_v2 -> 'brand_kit' -> 'identity' ->> 'logo_url', '')), '') IS NOT NULL
                OR nullif(btrim(coalesce(t.branding ->> 'logo_url', '')), '') IS NOT NULL,
            'delivery_prices', jsonb_typeof(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'default_rate') IS NOT DISTINCT FROM 'object'
                OR coalesce(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'rates', '{}'::jsonb) <> '{}'::jsonb,
            -- The order made on the store itself, test or real; the guide's own practice orders do not count.
            'store_order_at', (SELECT min(o.created_at) FROM public.orders o
                                WHERE o.tenant_id = t.id AND o.source = 'storefront' AND NOT coalesce(o.guide_practice, false)),
            'call', (SELECT jsonb_build_object('id', c.id, 'started_at', c.started_at, 'link_sent_at', c.link_sent_at,
                                               'admin_name', coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff'))
                       FROM public.shop_setup_calls c JOIN public.admin_users a ON a.user_id = c.admin_id
                      WHERE c.tenant_id = t.id AND c.finished_at IS NULL),
            'last_finished_at', (SELECT max(c.finished_at) FROM public.shop_setup_calls c WHERE c.tenant_id = t.id),
            'link_sent_at', (SELECT max(c.link_sent_at) FROM public.shop_setup_calls c WHERE c.tenant_id = t.id)
        )
          FROM public.tenants t
         WHERE t.id = _tenant
    );
END;
$function$;
