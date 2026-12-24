-- Admin app security audit, round 1 (24 Dec 2026).
--
-- 1. admin_topup_set_transfer_no: a receipt whose transfer number is already on
--    an approved receipt can only be credited by a super admin
--    (decide_wallet_topup_request). Support staff could still clear or change
--    that number and approve the receipt as a new one. Now moving a receipt
--    away from a number that was already credited needs a super admin too, and
--    the staff log row is written here, in the same transaction, with the old
--    and the new number.
-- 2. admin_clear_other_sign_ins also ends unused mailed links (one-time tokens)
--    and staff phone alerts, and admin_change_owner_contact calls it when the
--    owner's login email moves: whoever holds the old mailbox, its Google
--    login, a passkey or an open session does not stay in the shop. The log
--    now says the login email that was replaced, not the shop's contact email.
-- 3. shield_report_wrong refuses a staff member viewing the shop: that view is
--    read only, and the report writes outside the tables it is blocked on.
-- 4. admin_find: with phones half hidden, a customer is found by the whole
--    number only. Part of a number found them before, so the hidden digits
--    could be worked out one search at a time.
--
-- Bodies are the newest in the migrations with only those lines changed;
-- signatures and grants stay. Rollback: run the older definitions again
-- (20261130045642, 20261129215420, 20261216031500, 20261104043844,
-- 20261216040000).

CREATE OR REPLACE FUNCTION public.admin_topup_set_transfer_no(
    _request_id uuid,
    _admin_id uuid,
    _transfer_no text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _no text := nullif(public.topup_transfer_no_clean(_transfer_no), '');
    _old text;
    _email text;
    _tenant uuid;
    _repeats jsonb;
    _decided timestamptz;
    _now timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_set_transfer_no is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL THEN
        RAISE EXCEPTION 'request and staff member required' USING ERRCODE = '22023';
    END IF;
    -- The staff member is read from admin_users, not taken on the console's
    -- word: an active super admin or support staff (check_payments).
    _email := public.staff_actor_email(_admin_id, ARRAY['super_admin', 'support_staff']);
    IF _no IS NOT NULL AND _no !~ '^[0-9A-Z]{4,40}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_number');
    END IF;

    -- As admin_topup_claim: NO KEY UPDATE, so the sweep's new checks rows
    -- are never blocked by it.
    SELECT r.decided_at, r.tenant_id INTO _decided, _tenant
      FROM public.wallet_topup_requests r
     WHERE r.id = _request_id
       FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _decided IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided');
    END IF;

    -- A number that was already credited stays on the receipt unless a super
    -- admin moves it: taking it off would let the repeat through as new.
    SELECT c.transfer_no INTO _old FROM public.wallet_topup_checks c WHERE c.request_id = _request_id;
    IF _old IS NOT NULL AND _old IS DISTINCT FROM _no
       AND EXISTS (
            SELECT 1
              FROM public.wallet_topup_checks c
              JOIN public.wallet_topup_requests o ON o.id = c.request_id
             WHERE c.transfer_no = _old AND c.request_id <> _request_id AND o.outcome = 'approved')
       AND NOT EXISTS (
            SELECT 1 FROM public.admin_users a
             WHERE a.user_id = _admin_id AND a.is_active AND a.admin_role = 'super_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'repeat_needs_super_admin');
    END IF;

    INSERT INTO public.wallet_topup_checks (request_id, transfer_no, transfer_no_by, transfer_no_at)
    VALUES (_request_id, _no, CASE WHEN _no IS NOT NULL THEN _admin_id END, CASE WHEN _no IS NOT NULL THEN _now END)
    ON CONFLICT (request_id) DO UPDATE
       SET transfer_no = EXCLUDED.transfer_no,
           transfer_no_by = EXCLUDED.transfer_no_by,
           transfer_no_at = EXCLUDED.transfer_no_at;

    _repeats := public.topup_transfer_no_repeats(_request_id, _no);
    -- The same number saved again changes nothing, so it adds no row.
    IF _old IS DISTINCT FROM _no THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (_admin_id, _email, _tenant, 'set_transfer_number',
                jsonb_build_object(
                    'request_id', _request_id,
                    'transfer_no', _no,
                    'from', _old,
                    'same_number_receipts', jsonb_array_length(_repeats),
                    'other_shop_receipts', (SELECT count(*) FROM jsonb_array_elements(_repeats) o
                                             WHERE NOT (o ->> 'same_shop')::boolean)));
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'transfer_no', _no,
        'repeats', _repeats);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_set_transfer_no(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_set_transfer_no(uuid, uuid, text) TO service_role;

create or replace function public.admin_clear_other_sign_ins(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    passkeys integer;
    identities integer;
    sessions integer;
begin
    delete from public.user_passkeys p where p.user_id = p_user_id;
    get diagnostics passkeys = row_count;
    delete from auth.identities i where i.user_id = p_user_id and i.provider <> 'email';
    get diagnostics identities = row_count;
    delete from auth.sessions s where s.user_id = p_user_id;
    get diagnostics sessions = row_count;
    -- A sign-in or reset link mailed before now stops working.
    delete from auth.one_time_tokens t where t.user_id = p_user_id;
    -- Staff alerts name shops and merchants: a device turns them on again after signing in.
    delete from public.admin_push_subscriptions s where s.admin_user_id = p_user_id;
    return jsonb_build_object('passkeys', passkeys, 'identities', identities, 'sessions', sessions);
end;
$$;

revoke all on function public.admin_clear_other_sign_ins(uuid) from public, anon, authenticated;
grant execute on function public.admin_clear_other_sign_ins(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_change_owner_contact(
    p_tenant_id uuid,
    p_admin_id uuid,
    p_field text,
    p_value text,
    p_reason text,
    p_shared_ok boolean DEFAULT false,
    p_dry_run boolean DEFAULT false,
    p_owner_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_shop public.tenants;
    v_value text := btrim(coalesce(p_value, ''));
    v_reason text := btrim(coalesce(p_reason, ''));
    v_shared jsonb;
    v_old text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_change_owner_contact is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin']);

    IF p_field IS NULL OR p_field NOT IN ('phone', 'email') THEN
        RAISE EXCEPTION 'owner_contact_bad_field' USING ERRCODE = 'P0001';
    END IF;
    SELECT * INTO v_shop FROM public.tenants t WHERE t.id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'owner_contact_no_shop' USING ERRCODE = 'P0001';
    END IF;
    IF NOT p_dry_run AND (char_length(v_reason) < 3 OR char_length(v_reason) > 300) THEN
        RAISE EXCEPTION 'owner_contact_needs_reason' USING ERRCODE = 'P0001';
    END IF;

    IF p_field = 'phone' THEN
        IF v_value !~ '^07[0-9]{9}$' THEN
            RAISE EXCEPTION 'owner_contact_bad_phone' USING ERRCODE = 'P0001';
        END IF;
        v_old := v_shop.contact_phone;
        IF public.normalize_phone(coalesce(v_old, '')) = public.normalize_phone(v_value) THEN
            RAISE EXCEPTION 'owner_contact_same' USING ERRCODE = 'P0001';
        END IF;

        SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', public.merchant_code(t), 'name', t.business_name)
                                  ORDER BY t.created_at), '[]'::jsonb)
          INTO v_shared
          FROM public.tenants t
         WHERE t.id <> p_tenant_id
           AND t.contact_phone IS NOT NULL
           AND public.normalize_phone(t.contact_phone) = public.normalize_phone(v_value);

        IF p_dry_run THEN
            RETURN jsonb_build_object('success', true, 'dry_run', true, 'from', v_old, 'to', v_value, 'shared_with', v_shared);
        END IF;
        IF jsonb_array_length(v_shared) > 0 AND NOT coalesce(p_shared_ok, false) THEN
            RETURN jsonb_build_object('success', false, 'error', 'phone_on_other_shops', 'shared_with', v_shared);
        END IF;

        UPDATE public.tenants t
           SET contact_phone = v_value, contact_phone_verified_at = NULL, updated_at = now()
         WHERE t.id = p_tenant_id;

        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (p_admin_id, v_email, p_tenant_id, 'owner_phone_changed',
                jsonb_build_object('from', v_old, 'to', v_value, 'reason', v_reason,
                                   'shared_with', CASE WHEN jsonb_array_length(v_shared) > 0 THEN v_shared END));
        RETURN jsonb_build_object('success', true, 'from', v_old, 'to', v_value, 'shared_with', v_shared);
    END IF;

    -- ── Email: the login already moved; its copies follow ──
    v_value := lower(v_value);
    IF v_value !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR char_length(v_value) > 254 THEN
        RAISE EXCEPTION 'owner_contact_bad_email' USING ERRCODE = 'P0001';
    END IF;
    IF p_dry_run THEN
        SELECT u.email INTO v_old FROM auth.users u WHERE u.id = p_owner_id;
        RETURN jsonb_build_object('success', true, 'dry_run', true, 'from', coalesce(v_old, v_shop.contact_email), 'to', v_value);
    END IF;
    IF p_owner_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.tenant_id = p_tenant_id AND tm.user_id = p_owner_id AND tm.role = 'admin' AND tm.status = 'active') THEN
        RAISE EXCEPTION 'owner_contact_not_owner' USING ERRCODE = 'P0001';
    END IF;
    -- The login must already say the new address: this only follows it.
    IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_owner_id AND lower(u.email) = v_value) THEN
        RAISE EXCEPTION 'owner_contact_login_not_moved' USING ERRCODE = 'P0001';
    END IF;

    -- The profile still holds the login email from before the move.
    SELECT p.email INTO v_old FROM public.user_profiles p WHERE p.id = p_owner_id;
    v_old := coalesce(v_old, v_shop.contact_email);
    UPDATE public.user_profiles p SET email = v_value WHERE p.id = p_owner_id;
    UPDATE public.tenants t SET contact_email = v_value, updated_at = now() WHERE t.id = p_tenant_id;

    -- The old mailbox keeps no way in: its Google login, passkeys, mailed
    -- links and every open session end with the move.
    PERFORM public.admin_clear_other_sign_ins(p_owner_id);

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, p_tenant_id, 'owner_email_changed',
            jsonb_build_object('from', v_old, 'to', v_value, 'reason', v_reason, 'owner_id', p_owner_id));
    RETURN jsonb_build_object('success', true, 'from', v_old, 'to', v_value);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_change_owner_contact(uuid, uuid, text, text, text, boolean, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_change_owner_contact(uuid, uuid, text, text, text, boolean, boolean, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.shield_report_wrong(p_phone text, p_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_norm text := public.normalize_phone_for_search(p_phone);
    v_note text := btrim(COALESCE(p_note, ''));
    v_key bytea;
BEGIN
    IF public.is_support_viewer() THEN
        RAISE EXCEPTION 'support_view_read_only' USING ERRCODE = '42501';
    END IF;
    IF v_norm IS NULL OR length(v_norm) <> 10 THEN
        RAISE EXCEPTION 'invalid phone' USING ERRCODE = '22023';
    END IF;
    IF length(v_note) < 1 OR length(v_note) > 500 THEN
        RAISE EXCEPTION 'note must be 1 to 500 characters' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.customer_order_facts f
                    WHERE f.tenant_id = v_tenant AND f.norm_phone = v_norm) THEN
        RAISE EXCEPTION 'this number has no orders in this store' USING ERRCODE = '42501';
    END IF;
    IF (SELECT count(*) FROM shield.reports r
         WHERE r.tenant_id = v_tenant AND r.created_at > now() - interval '1 day') >= 20 THEN
        RAISE EXCEPTION 'report limit reached for today' USING ERRCODE = '54000';
    END IF;
    v_key := shield.phone_key(v_norm);
    INSERT INTO shield.reports (tenant_id, phone_key, note)
    VALUES (v_tenant, v_key, v_note)
    ON CONFLICT (tenant_id, phone_key) WHERE status = 'open' DO UPDATE SET note = EXCLUDED.note;
END;
$$;

REVOKE ALL ON FUNCTION public.shield_report_wrong(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shield_report_wrong(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_find(_query text, _mask boolean DEFAULT true, _limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH q AS (
        SELECT btrim(coalesce(_query, '')) AS raw,
               lower(btrim(coalesce(_query, ''))) AS low,
               -- Persian digits too: search_fold_phone folds the Arabic ones.
               coalesce(public.search_fold_phone(translate(coalesce(_query, ''), '۰۱۲۳۴۵۶۷۸۹', '0123456789')), '') AS digits,
               translate(coalesce(_query, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') ~ '^[\s+()0-9-]+$' AS phone_shaped,
               greatest(1, least(coalesce(_limit, 20), 20)) AS lim,
               -- A shop number or a few of its digits ("100095", "#1000", "95").
               CASE WHEN btrim(coalesce(_query, '')) ~ '^#?[0-9]{1,6}$' THEN ltrim(btrim(_query), '#') END AS shop_code
    ),
    by_number AS (
        SELECT o.id FROM public.orders o, q
         WHERE length(q.low) >= 3
           AND o.deleted_at IS NULL
           AND lower(o.order_id) LIKE replace(replace(replace(q.low, '\', '\\'), '%', '\%'), '_', '\_') || '%'
         ORDER BY (lower(o.order_id) = q.low) DESC, o.created_at DESC
         LIMIT 20
    ),
    by_phone AS (
        SELECT o.id FROM public.orders o, q
         WHERE q.phone_shaped AND length(q.digits) >= 6
           AND o.deleted_at IS NULL
           AND (public.normalize_phone_for_search(o.phone) LIKE '%' || q.digits || '%'
                OR public.normalize_phone_for_search(o.secondary_phone) LIKE '%' || q.digits || '%')
           -- Phones half hidden: the whole number or nothing, so a search never
           -- gives away the hidden digits.
           AND (NOT coalesce(_mask, true)
                OR (length(q.digits) >= 10
                    AND q.digits IN (public.normalize_phone_for_search(o.phone), public.normalize_phone_for_search(o.secondary_phone))))
         ORDER BY o.created_at DESC
         LIMIT 200
    ),
    hits AS (
        SELECT o.*, (o.id IN (SELECT id FROM by_number)) AS number_hit
          FROM public.orders o
         WHERE o.id IN (SELECT id FROM by_number UNION SELECT id FROM by_phone)
    ),
    shown_orders AS (
        SELECT h.*, t.business_name, t.display_id AS shop_number, t.is_demo
          FROM hits h
          JOIN public.tenants t ON t.id = h.tenant_id
         ORDER BY h.number_hit DESC, h.created_at DESC
         LIMIT (SELECT lim FROM q)
    ),
    keyed AS (
        SELECT h.*, public.normalize_phone_for_search(h.phone) AS pkey FROM hits h
    ),
    people AS (
        SELECT k.pkey,
               min(k.phone) AS phone,
               (SELECT k2.customer_name FROM keyed k2
                 WHERE k2.pkey = k.pkey AND nullif(btrim(k2.customer_name), '') IS NOT NULL
                 GROUP BY k2.customer_name ORDER BY count(*) DESC, max(k2.created_at) DESC LIMIT 1) AS name,
               (SELECT k2.city FROM keyed k2
                 WHERE k2.pkey = k.pkey AND nullif(btrim(k2.city), '') IS NOT NULL
                 GROUP BY k2.city ORDER BY count(*) DESC, max(k2.created_at) DESC LIMIT 1) AS city,
               count(*) FILTER (WHERE NOT coalesce(k.is_return, false) AND NOT coalesce(k.is_test, false)) AS orders,
               count(DISTINCT k.tenant_id) AS shops,
               count(*) FILTER (WHERE k.status IN ('delivered', 'completed') AND NOT coalesce(k.is_return, false) AND NOT coalesce(k.is_test, false)) AS delivered,
               coalesce(sum(k.price) FILTER (WHERE k.status IN ('delivered', 'completed') AND NOT coalesce(k.is_return, false) AND NOT coalesce(k.is_test, false)), 0) AS spent,
               max(k.created_at) AS last_order_at,
               (SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.business_name, 'number', t.display_id) ORDER BY t.business_name)
                  FROM public.tenants t
                 WHERE t.id IN (SELECT k3.tenant_id FROM keyed k3 WHERE k3.pkey = k.pkey)) AS shop_list
          FROM keyed k, q
         WHERE q.phone_shaped AND length(q.digits) >= 6
           AND CASE WHEN coalesce(_mask, true) THEN length(q.digits) >= 10 AND k.pkey = q.digits
                    ELSE k.pkey LIKE '%' || q.digits || '%' END
         GROUP BY k.pkey
         ORDER BY max(k.created_at) DESC
         LIMIT 10
    ),
    shop_hits AS (
        SELECT t.id, t.business_name, t.display_id, t.slug, t.city, t.is_demo,
               public.tenant_effective_status(t.status, t.restrictions)::text AS status,
               t.contact_phone
          FROM public.tenants t, q
         WHERE length(q.raw) >= 2
           AND coalesce(t.is_prospect, false) = false
           AND (t.display_id::text = q.digits
                OR t.display_id::text = q.raw
                OR public.merchant_code(t) LIKE '%' || q.shop_code || '%'
                OR t.business_name ILIKE '%' || replace(replace(replace(q.raw, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                OR lower(t.slug) LIKE '%' || replace(replace(replace(q.low, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                OR lower(t.contact_email) LIKE '%' || replace(replace(replace(q.low, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                OR (q.phone_shaped AND length(q.digits) >= 6
                    AND public.search_fold_phone(t.contact_phone) LIKE '%' || q.digits || '%'))
         ORDER BY (t.display_id::text = q.digits OR t.display_id::text = q.raw) DESC,
                  (lower(t.business_name) = q.low) DESC, t.business_name
         LIMIT 5
    )
    SELECT jsonb_build_object(
        'query', (SELECT raw FROM q),
        'phone_search', (SELECT phone_shaped AND length(digits) >= 6 FROM q),
        'shops', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'id', s.id, 'name', s.business_name, 'number', s.display_id, 'slug', s.slug,
                'city', s.city, 'status', s.status, 'is_demo', coalesce(s.is_demo, false),
                'phone', CASE WHEN coalesce(_mask, true) THEN public.admin_mask_phone(s.contact_phone) ELSE s.contact_phone END))
            FROM shop_hits s), '[]'::jsonb),
        'orders', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'id', o.id, 'order_id', o.order_id, 'tenant_id', o.tenant_id,
                'shop_name', o.business_name, 'shop_number', o.shop_number, 'is_demo', coalesce(o.is_demo, false),
                'customer_name', o.customer_name,
                'phone', CASE WHEN coalesce(_mask, true) THEN public.admin_mask_phone(o.phone) ELSE o.phone END,
                'secondary_phone', CASE WHEN coalesce(_mask, true) THEN public.admin_mask_phone(o.secondary_phone) ELSE o.secondary_phone END,
                'city', o.city, 'address', CASE WHEN coalesce(_mask, true) THEN NULL ELSE o.address_details END,
                'status', o.status, 'price', o.price, 'delivery_fee', o.delivery_fee,
                'is_return', o.is_return, 'is_replacement', coalesce(o.is_replacement, false),
                'is_test', coalesce(o.is_test, false),
                'courier', coalesce(nullif(o.courier_name, ''), nullif(o.delivery_company, '')),
                'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                     'name', i ->> 'name', 'variant', i ->> 'variant_name',
                                     'quantity', CASE WHEN (i ->> 'quantity') ~ '^[0-9]+(\.[0-9]+)?$' THEN (i ->> 'quantity')::numeric ELSE 1 END))
                                   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) i), '[]'::jsonb),
                'created_at', o.created_at, 'delivered_at', o.delivered_at, 'cancelled_at', o.cancelled_at,
                'number_hit', o.number_hit)
                ORDER BY o.number_hit DESC, o.created_at DESC)
            FROM shown_orders o), '[]'::jsonb),
        'orders_more', (SELECT count(*) FROM hits) > (SELECT lim FROM q),
        'customers', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'phone', CASE WHEN coalesce(_mask, true) THEN public.admin_mask_phone(p.phone) ELSE p.phone END,
                'name', p.name, 'city', p.city, 'orders', p.orders, 'shops', p.shops,
                'delivered', p.delivered, 'spent', p.spent, 'last_order_at', p.last_order_at,
                'shop_list', coalesce(p.shop_list, '[]'::jsonb))
                ORDER BY p.last_order_at DESC)
            FROM people p), '[]'::jsonb)
    )
$function$;
COMMENT ON FUNCTION public.admin_find(text, boolean, integer) IS
    'Admin app top search: shops, orders (by number or customer phone) and customers across all shops. A customer phone needs 6+ digits, or the whole number when phones are half hidden (_mask, the default). At most 20 orders, 10 customers, 5 shops. Service role only.';

REVOKE ALL ON FUNCTION public.admin_find(text, boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_find(text, boolean, integer) TO service_role;