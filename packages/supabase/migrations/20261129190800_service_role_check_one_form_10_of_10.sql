-- Security week (29 Nov), B-03, part 10 of 10: one form of the service-role
-- check everywhere. The why, the guard and what is not changed are in part 1
-- (service_role_check_one_form_1_of_10). This part first checks its own
-- 5 functions' live definitions and grants, then states them in full.

DO $before$
DECLARE
    _want record;
    _def text;
    _acl text;
    _wrong text[] := '{}';
BEGIN
    FOR _want IN
        SELECT * FROM (VALUES
        ('public.unmerge_orders_atomic(uuid,uuid)', '31a197074c4c26e56e4bda7380f61938', 'a9f2bd8863b316ab85ba3ac9403f7057', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.unsplit_order_atomic(uuid,uuid)', '87bc990d221eae6b150d5772005a2bfb', '23810b2ebaa60d3cdc7bfe2d2939446d', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.whatsapp_send_check(uuid,boolean)', 'f9f144fc568e8a75e12c5f75ac35d4ca', '305e3d4afd33bb8fcfffde63ea4ea678', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.whatsapp_watch()', 'd331fa623f09131c41f7ea78bbde3e93', '185ce73467a4388acdcb84ab20ba152a', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_abandoned_cart_recovery(uuid,integer)', 'd4b7845e8c35b6da57b04dbd4dd97c8f', 'c9ac8b8c8afc2599c1db59904d98a79d', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}')
        ) AS w(fn, live_md5, strict_md5, acl)
    LOOP
        SELECT md5(pg_get_functiondef(p.oid)),
               (SELECT array_agg(a::text ORDER BY a::text COLLATE "C") FROM unnest(p.proacl) a)::text
          INTO _def, _acl
          FROM pg_proc p WHERE p.oid = to_regprocedure(_want.fn);
        IF _def IS NULL OR _def NOT IN (_want.live_md5, _want.strict_md5) OR _acl IS DISTINCT FROM _want.acl THEN
            _wrong := _wrong || format('%s (definition %s, grants %s)', _want.fn, coalesce(_def, 'missing'), coalesce(_acl, 'default'));
        END IF;
    END LOOP;
    IF cardinality(_wrong) > 0 THEN
        RAISE EXCEPTION 'B-03: % function(s) do not match what this migration was written from, so nothing was changed: %',
            cardinality(_wrong), array_to_string(_wrong, ', ');
    END IF;
END;
$before$;

CREATE OR REPLACE FUNCTION public.unmerge_orders_atomic(_merge_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_merge_log
     WHERE id = _merge_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Merge record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This merge has already been undone' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.keep_before->'items'),
           price           = NULLIF(_log.keep_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.keep_before->>'discount_amount','')::numeric,
           delivery_fee    = NULLIF(_log.keep_before->>'delivery_fee','')::numeric,
           notes           = _log.keep_before->>'notes'
     WHERE id = _log.keep_order_id;

    UPDATE public.orders
       SET is_archived      = coalesce((_log.archive_before->>'is_archived')::boolean, false),
           status           = _log.archive_before->>'status',
           rejection_reason = _log.archive_before->>'rejection_reason',
           notes            = _log.archive_before->>'notes'
     WHERE id = _log.archive_order_id;

    UPDATE public.order_merge_log SET undone_at = now() WHERE id = _merge_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'keep_order_id', _log.keep_order_id,
        'archive_order_id', _log.archive_order_id
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.unmerge_orders_atomic(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unmerge_orders_atomic(uuid,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.unsplit_order_atomic(_split_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
    _ret record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_split_log
     WHERE id = _split_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Split record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This split has already been undone' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _ret FROM public.orders WHERE id = _log.return_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The return order created by this split no longer exists' USING ERRCODE = '22023';
    END IF;

    IF _ret.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has been deleted; undo would not restore it' USING ERRCODE = '22023';
    END IF;
    IF _ret.status <> 'rejected' THEN
        RAISE EXCEPTION 'The return order has moved on to %, so this split can no longer be undone', _ret.status
            USING ERRCODE = '22023';
    END IF;
    IF _ret.waseet_qr_id IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has already been sent to the courier' USING ERRCODE = '22023';
    END IF;
    IF coalesce(_ret.refund_status, 'none') <> 'none' THEN
        RAISE EXCEPTION 'The return order has a refund recorded against it' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.original_before->'items'),
           price           = NULLIF(_log.original_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.original_before->>'discount_amount','')::numeric,
           status          = _log.original_before->>'status',
           delivered_at    = NULLIF(_log.original_before->>'delivered_at','')::timestamptz
     WHERE id = _log.original_order_id;

    -- Soft-delete, matching how the app deletes orders everywhere else.
    UPDATE public.orders SET deleted_at = now() WHERE id = _log.return_order_id;

    UPDATE public.order_split_log SET undone_at = now() WHERE id = _split_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'original_order_id', _log.original_order_id,
        'return_order_id', _log.return_order_id
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.unsplit_order_atomic(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unsplit_order_atomic(uuid,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.whatsapp_send_check(_tenant_id uuid, _marketing boolean)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _plan text;
    _status text;
    _cap integer;
    _sent integer;
    _price integer;
    _balance numeric;
    _demo boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'whatsapp_send_check is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT t.plan::text, public.tenant_effective_status(t.status, t.restrictions)::text, pl.trial_whatsapp_cap, t.is_demo
      INTO _plan, _status, _cap, _demo
      FROM public.tenants t
      LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
     WHERE t.id = _tenant_id;
    IF NOT FOUND THEN
        RETURN 'unknown_shop';
    END IF;
    IF _demo THEN
        RETURN 'demo';
    END IF;
    -- Staff can pause any shop, Ali's own included.
    IF EXISTS (SELECT 1 FROM public.whatsapp_sender_pauses p
                WHERE p.tenant_id = _tenant_id AND p.resumed_at IS NULL) THEN
        RETURN 'paused';
    END IF;
    IF _plan = 'internal' THEN
        RETURN 'ok';
    END IF;

    IF _status = 'trial' THEN
        SELECT count(*) INTO _sent
          FROM public.whatsapp_logs l
         WHERE l.tenant_id = _tenant_id
           AND l.direction = 'outbound'
           AND l.status = 'sent';
        RETURN CASE WHEN _sent < coalesce(_cap, 0) THEN 'ok' ELSE 'trial_cap' END;
    END IF;

    _price := coalesce(public.whatsapp_message_price(_tenant_id, _marketing), 0);
    IF _price = 0 THEN
        RETURN 'ok';
    END IF;
    SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = _tenant_id;
    RETURN CASE WHEN coalesce(_balance, 0) >= _price THEN 'ok' ELSE 'wallet_empty' END;
END;
$function$;
REVOKE ALL ON FUNCTION public.whatsapp_send_check(uuid,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_send_check(uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.whatsapp_watch()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _last_good timestamptz;
    _empty_since timestamptz;
    _reached integer;
    _failed integer;
    _paused jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'whatsapp_watch is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT max(l.created_at) INTO _last_good
      FROM public.whatsapp_logs l
     WHERE l.direction = 'outbound' AND l.status = 'sent'
       AND l.created_at >= now() - interval '3 days';
    SELECT min(l.created_at) INTO _empty_since
      FROM public.whatsapp_logs l
     WHERE l.direction = 'outbound' AND l.status = 'failed'
       AND l.created_at > coalesce(_last_good, now() - interval '3 days')
       AND l.payload ->> 'error' ILIKE '%sufficient balance%';

    SELECT coalesce(sum(h.reached), 0), coalesce(sum(h.failed), 0)
      INTO _reached, _failed
      FROM public.whatsapp_shop_health(interval '1 hour') h;

    WITH harmful AS (
        SELECT h.tenant_id, h.reached, h.bad
          FROM public.whatsapp_shop_health(interval '24 hours') h
          JOIN public.tenants t ON t.id = h.tenant_id
         WHERE t.plan::text <> 'internal'
           AND h.reached >= 20
           AND h.bad * 2 >= h.reached
    ), paused AS (
        INSERT INTO public.whatsapp_sender_pauses AS p (tenant_id, paused_at, reason, detail)
        SELECT x.tenant_id, now(), 'failures', jsonb_build_object('reached', x.reached, 'bad', x.bad, 'window_hours', 24)
          FROM harmful x
        ON CONFLICT (tenant_id) DO UPDATE
           SET paused_at = excluded.paused_at, reason = excluded.reason, detail = excluded.detail,
               paused_by = NULL, resumed_at = NULL, resumed_by = NULL
         WHERE p.resumed_at IS NOT NULL
        RETURNING p.tenant_id, p.paused_at, p.detail
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', x.tenant_id,
               'display_id', t.display_id,
               'name', t.business_name,
               'paused_at', x.paused_at,
               'reached', (x.detail ->> 'reached')::integer,
               'bad', (x.detail ->> 'bad')::integer)), '[]'::jsonb)
      INTO _paused
      FROM paused x
      JOIN public.tenants t ON t.id = x.tenant_id;

    RETURN jsonb_build_object(
        'interakt_empty_since', _empty_since,
        'hour', jsonb_build_object('reached', _reached, 'failed', _failed),
        'spike', _failed >= 10 AND _failed * 10 >= _reached * 3,
        'paused', _paused
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.whatsapp_watch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_watch() TO service_role;

CREATE OR REPLACE FUNCTION public.get_abandoned_cart_recovery(_tenant_id uuid, _days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _since timestamptz := now() - make_interval(days => greatest(coalesce(_days, 30), 1));
    _can_see_money boolean := auth.role() IS NOT DISTINCT FROM 'service_role'
        OR public.is_tenant_admin(_tenant_id);
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    WITH carts AS (
        SELECT o.status, o.price, o.deleted_at, o.is_archived, o.abandoned_cart_at,
               o.abandoned_cart_outcome AS outcome, o.abandoned_cart_resolved_by_name AS by_name
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.abandoned_cart_at >= _since
    ), live AS (
        SELECT * FROM carts WHERE deleted_at IS NULL
    ), totals AS (
        SELECT
            (SELECT count(*) FROM live WHERE status = 'pending_checkout' AND NOT is_archived)              AS open,
            (SELECT count(*) FROM live WHERE status = 'pending_checkout' AND NOT is_archived
                                         AND abandoned_cart_at < now() - interval '3 days')             AS open_stale,
            (SELECT count(*) FROM live WHERE status <> 'pending_checkout' AND outcome = 'contacted')       AS recovered,
            (SELECT count(*) FROM live WHERE outcome = 'contacted' AND status IN ('delivered','completed')) AS recovered_completed,
            (SELECT coalesce(sum(price), 0) FROM live
              WHERE outcome = 'contacted' AND status IN ('delivered','completed'))                         AS recovered_iqd,
            (SELECT count(*) FROM live WHERE status <> 'pending_checkout' AND outcome = 'returned')        AS returned,
            (SELECT count(*) FROM carts
              WHERE outcome IS DISTINCT FROM 'junk_phone'
                AND outcome IS DISTINCT FROM 'junk_location'
                AND outcome IS DISTINCT FROM 'already_ordered'
                AND NOT (deleted_at IS NOT NULL AND outcome = 'returned'))                                 AS real_carts
    )
    SELECT jsonb_build_object(
        'days', greatest(coalesce(_days, 30), 1),
        'open', t.open,
        'open_stale', t.open_stale,
        'recovered', t.recovered,
        'recovered_completed', t.recovered_completed,
        'recovered_iqd', CASE WHEN _can_see_money THEN t.recovered_iqd END,
        'returned', t.returned,
        'removed', jsonb_build_object(
            'junk_phone',      (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'junk_phone'),
            'junk_location',   (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'junk_location'),
            'already_ordered', (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'already_ordered'),
            'expired',         (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'expired')),
        'by_staff', coalesce((
            SELECT jsonb_agg(jsonb_build_object('name', s.name, 'recovered', s.n) ORDER BY s.n DESC, s.name)
              FROM (SELECT coalesce(nullif(trim(by_name), ''), '—') AS name, count(*) AS n
                      FROM live WHERE status <> 'pending_checkout' AND outcome = 'contacted'
                     GROUP BY 1) s), '[]'::jsonb),
        'rate', CASE WHEN t.real_carts > 0
                     THEN round((t.recovered + t.returned)::numeric * 100 / t.real_carts, 1)
                     ELSE 0 END
    ) INTO _result
    FROM totals t;

    RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_abandoned_cart_recovery(uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_abandoned_cart_recovery(uuid,integer) TO authenticated, service_role;

-- Nothing in public or shield is left on the old form.
DO $check$
DECLARE _left text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text) INTO _left
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname IN ('public', 'shield')
     AND p.prosrc LIKE '%coalesce(auth.role(), ''service_role'') <> ''service_role''%';
  IF _left IS NOT NULL THEN
    RAISE EXCEPTION 'still on coalesce(auth.role(), ''service_role''): %', _left;
  END IF;
END;
$check$;
