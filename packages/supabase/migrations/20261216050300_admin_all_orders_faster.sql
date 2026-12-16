-- Admin app, package 5 "All stores": the order stream was slow.
--
-- admin_all_orders took about 200 ms on live even for "today": the
-- "no start day OR after the start day" test and the per-row shop check kept
-- Postgres off the created_at index, so it read every order. The start is now
-- one time ("-infinity" for all time) and the shop check one set, so it walks
-- the index from the newest order (0.2 ms on live). Same answer, same rights.
-- Rollback: run admin_all_orders from 20261216050000_admin_all_stores.sql.

CREATE OR REPLACE FUNCTION public.admin_all_orders(
    _tenant_id uuid DEFAULT NULL,
    _gov text DEFAULT NULL,
    _group text DEFAULT NULL,
    _search text DEFAULT NULL,
    _range text DEFAULT 'today',
    _before_at timestamptz DEFAULT NULL,
    _before_id uuid DEFAULT NULL,
    _limit integer DEFAULT 40,
    _now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH clock AS (
        SELECT coalesce(
                   public.admin_range_start(_range, (_now AT TIME ZONE 'Asia/Baghdad')::date)::timestamp
                       AT TIME ZONE 'Asia/Baghdad',
                   '-infinity'::timestamptz) AS first_at
    ),
    q AS (
        SELECT nullif(btrim(coalesce(_search, '')), '') AS raw,
               nullif(public.search_fold_phone(coalesce(_search, '')), '') AS digits
    ),
    picked AS (
        SELECT o.*
          FROM public.orders o
          CROSS JOIN clock c
          CROSS JOIN q
         WHERE public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND o.tenant_id IN (SELECT t.id FROM public.tenants t
                                WHERE NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false))
           AND o.created_at >= c.first_at
           AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id)
           AND (_gov IS NULL OR o.governorate_code = _gov)
           AND (_group IS NULL
                OR (_group = 'returns' AND coalesce(o.is_return, false))
                OR (_group <> 'returns' AND public.admin_order_group(o.status) = _group))
           AND (q.raw IS NULL
                OR (q.digits IS NOT NULL AND length(q.digits) >= 4
                    AND (public.normalize_phone_for_search(o.phone) LIKE '%' || q.digits || '%'
                         OR public.normalize_phone_for_search(o.secondary_phone) LIKE '%' || q.digits || '%'))
                OR lower(o.order_id) LIKE '%' || lower(q.raw) || '%'
                OR public.normalize_arabic_text_for_search(o.customer_name)
                   LIKE '%' || public.normalize_arabic_text_for_search(q.raw) || '%')
           AND (_before_at IS NULL OR (o.created_at, o.id) < (_before_at, _before_id))
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT least(greatest(coalesce(_limit, 40), 1), 100) + 1
    ),
    numbered AS (
        SELECT p.*, row_number() OVER (ORDER BY p.created_at DESC, p.id DESC) AS rn FROM picked p
    )
    SELECT jsonb_build_object(
        'orders', coalesce(jsonb_agg(jsonb_build_object(
            'id', n.id,
            'code', n.order_id,
            'at', n.created_at,
            'status', n.status,
            'group', public.admin_order_group(n.status),
            'name', nullif(btrim(n.customer_name), ''),
            'phone', public.admin_mask_phone(n.phone),
            'second_phone', public.loyalty_phone_key(n.secondary_phone) IS NOT NULL
                            AND public.loyalty_phone_key(n.secondary_phone) IS DISTINCT FROM public.loyalty_phone_key(n.phone),
            'city', nullif(btrim(n.city), ''),
            'gov', n.governorate_code,
            'price', coalesce(n.price, 0),
            'is_return', coalesce(n.is_return, false),
            'is_replacement', coalesce(n.is_replacement, false),
            'source', n.source,
            'items', (
                SELECT coalesce(jsonb_agg(jsonb_build_object(
                           'name', i.value ->> 'name',
                           'qty', coalesce((i.value ->> 'quantity')::numeric, 1),
                           'image', i.value ->> 'image_url',
                           'variant', nullif(i.value ->> 'variant_name', '')
                       ) ORDER BY i.ordinality), '[]'::jsonb)
                  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(n.items) = 'array' THEN n.items ELSE '[]'::jsonb END)
                       WITH ORDINALITY i
                 WHERE i.ordinality <= 3
            ),
            'item_lines', CASE WHEN jsonb_typeof(n.items) = 'array' THEN jsonb_array_length(n.items) ELSE 0 END,
            'shop', jsonb_build_object(
                'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                'logo', t.branding ->> 'logo_url'),
            'person', tk.token
        ) ORDER BY n.created_at DESC, n.id DESC) FILTER (WHERE n.rn <= least(greatest(coalesce(_limit, 40), 1), 100)), '[]'::jsonb),
        'has_more', count(*) > least(greatest(coalesce(_limit, 40), 1), 100)
    )
    FROM numbered n
    JOIN public.tenants t ON t.id = n.tenant_id
    LEFT JOIN public.admin_customer_phones cp ON cp.phone = public.loyalty_phone_key(n.phone)
    LEFT JOIN public.admin_customer_tokens tk ON tk.phone = coalesce(cp.person_key, public.loyalty_phone_key(n.phone))
$function$;
