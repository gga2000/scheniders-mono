-- Admin app package 4 "My day" (16 Dec 2026): the My work page (idea 10) and
-- the top search that finds any order or phone across shops (idea 23).
--
--   admin_my_work(_admin, _now)  one staff member's work today, as one jsonb:
--     calls     open first-week tasks and call backs on the person's shops
--               (support_shop_owners), due by the end of today in Baghdad,
--               late ones first. The same rows as support_tasks_due(); calls
--               on shops nobody owns are counted apart (unowned), never put
--               on one person's list.
--     chats     support cases waiting on us (status waiting_us) the person
--               owns, or nobody owns yet on one of their shops, or nobody
--               owns on a shop with no support person (free: anyone may take
--               it, as on the Support page).
--     shops     the person's shops with a problem, as support_shops_needing_us
--               names them.
--     receipts  transfer receipts not decided yet that the person took, or
--               that nobody took.
--     done      the person's steps today: their staff log lines plus the
--               chats they answered.
--     team      every active staff member's open work and steps today, so a
--               person sees who is busy and Ali can switch to anyone.
--   Each list holds at most 8 rows and carries its full count. Days are
--   Baghdad days. Demo and cancelled shops are left out, as on the Today desk; receipts list every shop, like Payments to check.
--
--   admin_find(_query, _mask, _limit)  one search box for the whole platform:
--     shops      by shop number, name, link name or owner phone;
--     orders     by order number (whole or its start) or by customer phone
--                (6 digits or more, any part of the number, main or second
--                phone), newest first;
--     customers  the phones those orders carry, one row per phone with the
--                most used name, orders, shops bought from, delivered and
--                spent.
--   Phones are half hidden (0770 ••• 4412) unless _mask is false: the route
--   passes false for super admins only. Deleted orders are left out.
--   Phone matching uses the trigram indexes that already exist on
--   normalize_phone_for_search(phone) and (secondary_phone), and the order
--   number the one on lower(order_id).
--
-- Both read only, service role only (the admin app's server). Tested as
-- service_role in packages/supabase/tests/behaviour/my-work.test.sql.
-- Rollback: DROP FUNCTION public.admin_my_work(uuid, timestamptz);
--           DROP FUNCTION public.admin_find(text, boolean, integer);
--           DROP FUNCTION public.admin_mask_phone(text);

-- A phone as staff without the right to see it read it: the first four and
-- the last four digits of the local number, the middle hidden.
CREATE OR REPLACE FUNCTION public.admin_mask_phone(_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN _phone IS NULL OR btrim(_phone) = '' THEN NULL
        WHEN length(public.search_fold_phone(_phone)) < 8 THEN '•••'
        ELSE '0' || left(public.search_fold_phone(_phone), 3) || ' ••• ' || right(public.search_fold_phone(_phone), 4)
    END
$function$;

COMMENT ON FUNCTION public.admin_mask_phone(text) IS
    'A phone half hidden for staff lists: 0770 ••• 4412. Admin app only: service role.';

REVOKE ALL ON FUNCTION public.admin_mask_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mask_phone(text) TO service_role;


CREATE OR REPLACE FUNCTION public.admin_my_work(_admin uuid, _now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH day AS (
        SELECT (date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad')) AT TIME ZONE 'Asia/Baghdad' AS start,
               (date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad') + interval '1 day') AT TIME ZONE 'Asia/Baghdad' AS ends
    ),
    staff AS (
        SELECT a.user_id, coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff') AS name, a.admin_role
          FROM public.admin_users a
         WHERE a.is_active
    ),
    shops AS (
        SELECT t.id, t.business_name, t.display_id, t.trial_ends_at,
               public.tenant_effective_status(t.status, t.restrictions)::text AS shop_status,
               -- A shop whose support person was removed has nobody.
               st.user_id AS owner_id
          FROM public.tenants t
          LEFT JOIN public.support_shop_owners o ON o.tenant_id = t.id
          LEFT JOIN staff st ON st.user_id = o.admin_id
         WHERE t.is_demo IS NOT TRUE
           AND t.status::text <> 'cancelled'
    ),
    -- Every open task due by the end of today, whoever's shop it is.
    calls_all AS (
        SELECT s.id, s.kind, s.topic, s.due_at, s.attempts, s.phone, s.requested_by_name,
               sh.id AS tenant_id, sh.business_name, sh.display_id, sh.trial_ends_at, sh.shop_status, sh.owner_id,
               (SELECT jsonb_build_object('outcome', c.outcome, 'admin_name', c.admin_name, 'created_at', c.created_at)
                  FROM public.support_calls c
                 WHERE c.tenant_id = sh.id
                 ORDER BY c.created_at DESC LIMIT 1) AS last_call
          FROM public.support_tasks s
          JOIN shops sh ON sh.id = s.tenant_id
         WHERE s.done_at IS NULL
           AND s.due_at < (SELECT ends FROM day)
    ),
    chats_all AS (
        SELECT c.id, c.tenant_id, sh.business_name, sh.display_id, c.waiting_since, c.last_message_preview,
               -- A chat taken by someone whose access was removed is free again.
               st.user_id AS owner_admin_id, st.name AS owner_name, sh.owner_id AS shop_owner_id
          FROM public.support_cases c
          JOIN shops sh ON sh.id = c.tenant_id
          LEFT JOIN staff st ON st.user_id = c.owner_admin_id
         WHERE c.status = 'waiting_us'
    ),
    receipts_all AS (
        SELECT r.id, r.tenant_id, t.business_name, t.display_id, r.amount_iqd, r.method, r.created_at,
               -- A receipt held by someone whose access was removed is nobody's.
               st.user_id AS claimed_by, st.name AS claimed_name, k.claimed_at
          FROM public.wallet_topup_requests r
          -- Every shop, like Payments to check: a receipt is money waiting, whatever the shop's state.
          JOIN public.tenants t ON t.id = r.tenant_id
          LEFT JOIN public.wallet_topup_checks k ON k.request_id = r.id
          LEFT JOIN staff st ON st.user_id = k.claimed_by
         WHERE r.decided_at IS NULL
    ),
    trouble_all AS (
        SELECT e AS item, (e ->> 'tenant_id')::uuid AS tenant_id
          FROM jsonb_array_elements(public.support_shops_needing_us(_now)) e
    ),
    logs_today AS (
        SELECT l.admin_user_id, l.action, l.tenant_id, l.details, l.created_at
          FROM public.admin_activity_logs l
         WHERE l.created_at >= (SELECT start FROM day)
           AND l.created_at <= _now
    ),
    replies_today AS (
        SELECT m.sender_id, m.case_id, max(m.created_at) AS at
          FROM public.support_messages m
         WHERE m.sender_kind = 'staff'
           AND m.created_at >= (SELECT start FROM day)
           AND m.created_at <= _now
         GROUP BY m.sender_id, m.case_id
    ),
    -- The person's own rows.
    my_calls AS (
        SELECT * FROM calls_all c
         WHERE c.owner_id = _admin
    ),
    my_chats AS (
        SELECT c.*, (c.owner_admin_id IS NULL AND c.shop_owner_id IS NULL) AS free
          FROM chats_all c
         WHERE c.owner_admin_id = _admin
            OR (c.owner_admin_id IS NULL AND (c.shop_owner_id = _admin OR c.shop_owner_id IS NULL))
    ),
    my_trouble AS (
        SELECT t.item FROM trouble_all t
          JOIN shops sh ON sh.id = t.tenant_id
         WHERE sh.owner_id = _admin
    ),
    my_receipts AS (
        SELECT * FROM receipts_all r
         WHERE r.claimed_by = _admin OR r.claimed_by IS NULL
    ),
    my_done AS (
        SELECT l.action, l.tenant_id, t.business_name, t.display_id, l.details, l.created_at
          FROM logs_today l
          LEFT JOIN public.tenants t ON t.id = l.tenant_id
         WHERE l.admin_user_id = _admin
        UNION ALL
        SELECT 'support_reply', c.tenant_id, t.business_name, t.display_id,
               jsonb_build_object('case_id', r.case_id), r.at
          FROM replies_today r
          JOIN public.support_cases c ON c.id = r.case_id
          JOIN public.tenants t ON t.id = c.tenant_id
         WHERE r.sender_id = _admin
    )
    SELECT jsonb_build_object(
        'now', _now,
        'day_start', (SELECT start FROM day),
        'person', (SELECT jsonb_build_object('id', s.user_id, 'name', s.name, 'role', s.admin_role)
                     FROM staff s WHERE s.user_id = _admin),
        'calls', jsonb_build_object(
            'count', (SELECT count(*) FROM my_calls),
            'late', (SELECT count(*) FROM my_calls WHERE due_at < _now),
            'unowned', (SELECT count(*) FROM calls_all WHERE owner_id IS NULL),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', c.id, 'kind', c.kind, 'topic', c.topic, 'due_at', c.due_at, 'attempts', c.attempts,
                    'late', c.due_at < _now, 'phone', c.phone, 'requested_by', c.requested_by_name,
                    'tenant_id', c.tenant_id, 'business_name', c.business_name, 'display_id', c.display_id,
                    'trial_ends_at', c.trial_ends_at, 'shop_status', c.shop_status, 'last_call', c.last_call)
                    ORDER BY c.due_at, c.business_name, c.id)
                FROM (SELECT * FROM my_calls ORDER BY due_at, business_name, id LIMIT 8) c), '[]'::jsonb)),
        'chats', jsonb_build_object(
            'count', (SELECT count(*) FROM my_chats),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', c.id, 'tenant_id', c.tenant_id, 'business_name', c.business_name, 'display_id', c.display_id,
                    'waiting_since', c.waiting_since, 'preview', c.last_message_preview,
                    'owner_name', c.owner_name, 'free', c.free)
                    ORDER BY c.waiting_since, c.id)
                FROM (SELECT * FROM my_chats ORDER BY waiting_since, id LIMIT 8) c), '[]'::jsonb)),
        'shops', jsonb_build_object(
            'count', (SELECT count(*) FROM my_trouble),
            'items', coalesce((SELECT jsonb_agg(t.item ORDER BY jsonb_array_length(t.item -> 'problems') DESC, t.item ->> 'business_name')
                FROM (SELECT item FROM my_trouble
                       ORDER BY jsonb_array_length(item -> 'problems') DESC, item ->> 'business_name' LIMIT 8) t), '[]'::jsonb)),
        'receipts', jsonb_build_object(
            'count', (SELECT count(*) FROM my_receipts),
            'mine', (SELECT count(*) FROM my_receipts WHERE claimed_by = _admin),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', r.id, 'tenant_id', r.tenant_id, 'business_name', r.business_name, 'display_id', r.display_id,
                    'amount_iqd', r.amount_iqd, 'method', r.method, 'created_at', r.created_at,
                    'mine', r.claimed_by IS NOT NULL)
                    ORDER BY r.created_at, r.id)
                FROM (SELECT * FROM my_receipts ORDER BY created_at, id LIMIT 8) r), '[]'::jsonb)),
        'done', jsonb_build_object(
            'count', (SELECT count(*) FROM my_done),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'action', d.action, 'tenant_id', d.tenant_id, 'business_name', d.business_name,
                    'display_id', d.display_id, 'details', d.details, 'at', d.created_at)
                    ORDER BY d.created_at DESC)
                FROM (SELECT * FROM my_done ORDER BY created_at DESC LIMIT 12) d), '[]'::jsonb)),
        'team', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'id', s.user_id, 'name', s.name, 'role', s.admin_role,
                'calls', (SELECT count(*) FROM calls_all c WHERE c.owner_id = s.user_id),
                'chats', (SELECT count(*) FROM chats_all c WHERE c.owner_admin_id = s.user_id
                             OR (c.owner_admin_id IS NULL AND c.shop_owner_id = s.user_id)),
                'shops', (SELECT count(*) FROM trouble_all t JOIN shops sh ON sh.id = t.tenant_id WHERE sh.owner_id = s.user_id),
                'receipts', (SELECT count(*) FROM receipts_all r WHERE r.claimed_by = s.user_id),
                'done', (SELECT count(*) FROM logs_today l WHERE l.admin_user_id = s.user_id)
                      + (SELECT count(*) FROM replies_today r WHERE r.sender_id = s.user_id))
                ORDER BY s.name, s.user_id)
            FROM staff s), '[]'::jsonb)
    )
$function$;

COMMENT ON FUNCTION public.admin_my_work(uuid, timestamptz) IS
    'Admin app My work page: one staff member''s calls due, chats waiting, shops in trouble, receipts and steps today, plus the team''s counts. Lists hold 8 rows with full counts. Service role only.';

REVOKE ALL ON FUNCTION public.admin_my_work(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_my_work(uuid, timestamptz) TO service_role;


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
           AND k.pkey LIKE '%' || q.digits || '%'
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
                'phone', CASE WHEN _mask THEN public.admin_mask_phone(s.contact_phone) ELSE s.contact_phone END))
            FROM shop_hits s), '[]'::jsonb),
        'orders', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'id', o.id, 'order_id', o.order_id, 'tenant_id', o.tenant_id,
                'shop_name', o.business_name, 'shop_number', o.shop_number, 'is_demo', coalesce(o.is_demo, false),
                'customer_name', o.customer_name,
                'phone', CASE WHEN _mask THEN public.admin_mask_phone(o.phone) ELSE o.phone END,
                'secondary_phone', CASE WHEN _mask THEN public.admin_mask_phone(o.secondary_phone) ELSE o.secondary_phone END,
                'city', o.city, 'address', CASE WHEN _mask THEN NULL ELSE o.address_details END,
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
                'phone', CASE WHEN _mask THEN public.admin_mask_phone(p.phone) ELSE p.phone END,
                'name', p.name, 'city', p.city, 'orders', p.orders, 'shops', p.shops,
                'delivered', p.delivered, 'spent', p.spent, 'last_order_at', p.last_order_at,
                'shop_list', coalesce(p.shop_list, '[]'::jsonb))
                ORDER BY p.last_order_at DESC)
            FROM people p), '[]'::jsonb)
    )
$function$;

COMMENT ON FUNCTION public.admin_find(text, boolean, integer) IS
    'Admin app top search: shops, orders (by number or customer phone, 6+ digits) and customers across all shops. Phones half hidden unless _mask is false. At most 20 orders, 10 customers, 5 shops. Service role only.';

REVOKE ALL ON FUNCTION public.admin_find(text, boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_find(text, boolean, integer) TO service_role;
