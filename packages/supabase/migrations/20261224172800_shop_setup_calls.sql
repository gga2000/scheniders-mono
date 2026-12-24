-- Admin app round 1 (Ali, 24 Dec 2026), idea "Set-up call desk": staff set a
-- new shop up with the owner on the phone, all on one page.
--
--   shop_setup_calls             one set-up call: who, when it started, when
--                                the store link was sent, when it finished.
--                                One open call per shop.
--   admin_setup_facts            the five steps of one shop, read live while
--                                staff talk: products, logo, delivery prices,
--                                a test (or real) order, the store link; plus
--                                the open call and the last finished one.
--   admin_setup_call_step        start / link_sent / finish. Finishing also
--                                ticks off the shop's welcome call, through
--                                support_task_log as the Support page does.
--   admin_setup_delivery_prices  writes the shop's first delivery prices
--                                (Baghdad, everywhere else) in the live store
--                                and in the editor's draft. Only when the shop
--                                has none: prices a shop chose are never
--                                changed here. The publish count
--                                (store_config_rev) stays, because the owner
--                                has not published anything; the sync number
--                                moves by its own trigger, so an open store
--                                editor merges instead of writing over it.
-- Service role only; the table has RLS on and no policy.
-- Rollback: DROP FUNCTION public.admin_setup_delivery_prices(uuid, uuid, integer, integer),
--             public.admin_setup_call_step(uuid, uuid, text), public.admin_setup_facts(uuid);
--           DROP TABLE public.shop_setup_calls;

CREATE TABLE public.shop_setup_calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    admin_id uuid NOT NULL REFERENCES public.admin_users (user_id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL DEFAULT now(),
    link_sent_at timestamptz,
    finished_at timestamptz
);
CREATE UNIQUE INDEX shop_setup_calls_one_open ON public.shop_setup_calls (tenant_id) WHERE finished_at IS NULL;
CREATE INDEX shop_setup_calls_by_shop ON public.shop_setup_calls (tenant_id, started_at DESC);
ALTER TABLE public.shop_setup_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shop_setup_calls FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shop_setup_calls TO service_role;
COMMENT ON TABLE public.shop_setup_calls IS
    'Set-up calls staff made with a shop owner on the phone. Admin app only: service role.';

CREATE FUNCTION public.admin_setup_facts(_tenant uuid)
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
            'logo', nullif(btrim(coalesce(t.branding ->> 'logo_url', '')), '') IS NOT NULL,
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
REVOKE ALL ON FUNCTION public.admin_setup_facts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_setup_facts(uuid) TO service_role;

CREATE FUNCTION public.admin_setup_call_step(_admin uuid, _tenant uuid, _step text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_name text;
    v_now timestamptz := clock_timestamp();
    v_call public.shop_setup_calls;
    v_task uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_setup_call_step is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin', 'support_staff']);
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _tenant) THEN
        RAISE EXCEPTION 'setup_shop_not_found' USING ERRCODE = 'P0001';
    END IF;

    IF _step = 'start' THEN
        -- A call left open is taken up again; the clock restarts once it is hours old.
        INSERT INTO public.shop_setup_calls AS c (tenant_id, admin_id, started_at)
        VALUES (_tenant, _admin, v_now)
        ON CONFLICT (tenant_id) WHERE finished_at IS NULL DO UPDATE
            SET admin_id = excluded.admin_id,
                started_at = CASE WHEN c.started_at < v_now - interval '3 hours' THEN v_now ELSE c.started_at END
        RETURNING * INTO v_call;
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (_admin, v_email, _tenant, 'setup_call_started', jsonb_build_object('call_id', v_call.id));
        RETURN to_jsonb(v_call);
    END IF;

    IF _step NOT IN ('link_sent', 'finish') OR _step IS NULL THEN
        RAISE EXCEPTION 'setup_bad_step' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_call FROM public.shop_setup_calls c
     WHERE c.tenant_id = _tenant AND c.finished_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'setup_call_not_open' USING ERRCODE = 'P0001';
    END IF;

    IF _step = 'link_sent' THEN
        UPDATE public.shop_setup_calls c SET link_sent_at = coalesce(c.link_sent_at, v_now)
         WHERE c.id = v_call.id RETURNING * INTO v_call;
        RETURN to_jsonb(v_call);
    END IF;

    UPDATE public.shop_setup_calls c SET finished_at = v_now WHERE c.id = v_call.id RETURNING * INTO v_call;
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin, v_email, _tenant, 'setup_call_finished',
            jsonb_build_object('call_id', v_call.id, 'minutes', ceil(extract(epoch FROM v_now - v_call.started_at) / 60)::integer));

    SELECT s.id INTO v_task FROM public.support_tasks s
     WHERE s.tenant_id = _tenant AND s.kind = 'welcome_call' AND s.done_at IS NULL;
    IF v_task IS NOT NULL THEN
        SELECT coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff')
          INTO v_name FROM public.admin_users a WHERE a.user_id = _admin;
        PERFORM public.support_task_log(v_task, _admin, v_name, 'done', 'Set-up call', v_email, gen_random_uuid());
    END IF;
    RETURN to_jsonb(v_call);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_setup_call_step(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_setup_call_step(uuid, uuid, text) TO service_role;

CREATE FUNCTION public.admin_setup_delivery_prices(_admin uuid, _tenant uuid, _baghdad integer, _others integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_live jsonb;
    v_draft jsonb;
    v_prices jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_setup_delivery_prices is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin', 'support_staff']);
    IF _baghdad IS NULL OR _others IS NULL OR _baghdad NOT BETWEEN 0 AND 50000 OR _others NOT BETWEEN 0 AND 50000 THEN
        RAISE EXCEPTION 'setup_price_out_of_range' USING ERRCODE = 'P0001';
    END IF;

    -- The lock publish_store_config_v2 takes, so the two never write over each other.
    PERFORM pg_advisory_xact_lock(hashtext('store_config_' || _tenant::text));
    SELECT t.store_config_v2, t.store_config_v2_draft INTO v_live, v_draft
      FROM public.tenants t WHERE t.id = _tenant FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'setup_shop_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF jsonb_typeof(v_live) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'setup_store_not_ready' USING ERRCODE = 'P0001';
    END IF;
    IF jsonb_typeof(v_live -> 'commerce' -> 'shipping' -> 'default_rate') IS NOT DISTINCT FROM 'object'
       OR coalesce(v_live -> 'commerce' -> 'shipping' -> 'rates', '{}'::jsonb) <> '{}'::jsonb
       OR jsonb_typeof(v_draft -> 'commerce' -> 'shipping' -> 'default_rate') IS NOT DISTINCT FROM 'object'
       OR coalesce(v_draft -> 'commerce' -> 'shipping' -> 'rates', '{}'::jsonb) <> '{}'::jsonb THEN
        RAISE EXCEPTION 'setup_prices_already_set' USING ERRCODE = 'P0001';
    END IF;

    -- The shape the store editor's delivery screen writes; BG is Baghdad.
    v_prices := jsonb_build_object('default_rate', jsonb_build_object('fee_iqd', _others))
        || CASE WHEN _baghdad = _others THEN '{}'::jsonb
                ELSE jsonb_build_object('rates', jsonb_build_object('BG', jsonb_build_object('fee_iqd', _baghdad))) END;

    UPDATE public.tenants t
       SET store_config_v2 = v_live || jsonb_build_object('commerce',
               CASE WHEN jsonb_typeof(v_live -> 'commerce') = 'object' THEN v_live -> 'commerce' ELSE '{}'::jsonb END
               || jsonb_build_object('shipping', v_prices)),
           store_config_v2_draft = CASE WHEN jsonb_typeof(v_draft) = 'object' THEN v_draft || jsonb_build_object('commerce',
               CASE WHEN jsonb_typeof(v_draft -> 'commerce') = 'object' THEN v_draft -> 'commerce' ELSE '{}'::jsonb END
               || jsonb_build_object('shipping', v_prices)) ELSE t.store_config_v2_draft END,
           updated_at = now()
     WHERE t.id = _tenant;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin, v_email, _tenant, 'setup_delivery_prices',
            jsonb_build_object('baghdad_iqd', _baghdad, 'others_iqd', _others));
    RETURN v_prices;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_setup_delivery_prices(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_setup_delivery_prices(uuid, uuid, integer, integer) TO service_role;
