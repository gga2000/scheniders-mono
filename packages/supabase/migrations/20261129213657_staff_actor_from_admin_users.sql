-- Security week (29 Nov), B-02 and B-06: staff tools check who the staff
-- member is, and product images must come from our own storage.
--
-- B-02: admin_convert_trial, admin_extend_subscription (money: paid time with
-- no charge), admin_import_products and admin_attach_product_images (writing
-- into a shop) took the staff member's id and email from the console and
-- logged them as given. The service role could log anyone, or a staff member
-- removed since. Now the id must be an active admin_users row with a role
-- that may do it (the console's own matrix, lib/admin-permissions.ts:
-- manage_subscription is super admins only, import_products is super admins
-- and support staff), and the email in the staff log is the one in
-- admin_users. No id is refused: every console route sends the signed-in
-- staff member, and no job calls these.
--
-- B-06: admin_attach_product_images accepted any *.supabase.co project and
-- any path in a product-images bucket. Now a link must be this project's
-- (sduvpgqwhxragxtxztur) public product-images bucket, in the folder of the
-- product it is attached to (gallery/<product id>/, where the console saves
-- the imported images), one file name with no folder in it.
-- The project ref is written into the check because the database has no
-- setting that names its own project: the console builds these links from
-- its SUPABASE_URL, which the database cannot read. Pinning it makes every
-- other host and project fail closed (checked live, 29 Nov: all 72 stored
-- product-images links use this host). A Supabase branch or a local database
-- serves storage from another host, so attaching images there is refused
-- until that one line (the "^https://sduvpgqwhxragxtxztur..." pattern in
-- admin_attach_product_images) is changed to its own storage URL.
--
-- Each body is the newest one in the migrations (checked equal to live by
-- md5 on 29 Nov) with those lines changed; 20261129190800 already moved
-- admin_convert_trial and admin_extend_subscription to the strict service
-- role check, and they keep it. Grants are stated again.

CREATE OR REPLACE FUNCTION public.staff_actor_email(_admin_user_id uuid, _roles text[])
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _found boolean;
    _email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'staff_actor_email is service-role only' USING ERRCODE = '42501';
    END IF;
    SELECT true, nullif(btrim(a.email), '') INTO _found, _email
      FROM public.admin_users a
     WHERE a.user_id = _admin_user_id
       AND a.is_active
       AND a.admin_role = ANY (_roles);
    IF NOT coalesce(_found, false) THEN
        RAISE EXCEPTION 'not an active staff member allowed to do this' USING ERRCODE = '42501';
    END IF;
    RETURN _email;
END;
$function$;

COMMENT ON FUNCTION public.staff_actor_email(uuid, text[]) IS
    'The admin_users email of an active staff member with one of the roles; refuses anyone else. Staff tools log it.';

REVOKE ALL ON FUNCTION public.staff_actor_email(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_actor_email(uuid, text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_convert_trial(
    _tenant_id uuid,
    _days integer,
    _reason text,
    _admin_user_id uuid DEFAULT NULL,
    _actor_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _why text;
    _sub_id uuid;
    _sub_status public.subscription_status;
    _renewal_was_off boolean := false;
    _end timestamptz;
    _new_end timestamptz;
    _shop_status public.tenant_status;
    _plan public.plan_tier;
    _is_demo boolean;
    _is_prospect boolean;
    _email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_convert_trial is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who did it comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 365 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 365' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.current_period_end, NOT s.auto_renew INTO _sub_id, _sub_status, _end, _renewal_was_off
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
       FOR UPDATE;
    SELECT t.status, t.plan, t.is_demo, t.is_prospect INTO _shop_status, _plan, _is_demo, _is_prospect
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    IF _is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    -- A lead's pre-built store is converted with the lead (convert_lead_atomic),
    -- which refuses a store that is no longer on its prospect trial.
    IF _is_prospect THEN
        RETURN jsonb_build_object('success', false, 'error', 'prospect_store');
    END IF;
    IF _shop_status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;
    IF _shop_status <> 'trial' THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_trial', 'status', _shop_status);
    END IF;

    _new_end := now() + make_interval(days => _days);

    UPDATE public.tenants SET status = 'active', updated_at = now() WHERE id = _tenant_id;

    IF _sub_id IS NULL THEN
        INSERT INTO public.subscriptions
            (tenant_id, plan, status, current_period_start, current_period_end, auto_renew)
        VALUES
            (_tenant_id, _plan, 'active', now(), _new_end, true);
    ELSE
        UPDATE public.subscriptions
           SET plan = _plan, status = 'active', current_period_start = now(),
               current_period_end = _new_end, auto_renew = true, updated_at = now()
         WHERE id = _sub_id;
    END IF;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'convert_trial',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'plan', _plan,
             'previous_subscription_status', _sub_status,
             'previous_period_end', _end,
             'current_period_end', _new_end
         )
         -- Free time is paid time: renewal comes on with it. When staff had
         -- turned it off, the row says so, as pay_billing_lock's does.
         || CASE WHEN _renewal_was_off THEN jsonb_build_object('auto_renew_turned_on', true) ELSE '{}'::jsonb END);

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'status', 'active',
        'current_period_end', _new_end);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(
    _tenant_id uuid,
    _days integer,
    _reason text,
    _admin_user_id uuid DEFAULT NULL::uuid,
    _actor_email text DEFAULT NULL::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _sub_id uuid;
    _sub_status public.subscription_status;
    _end timestamptz;
    _new_end timestamptz;
    _new_sub_status public.subscription_status;
    _shop_status public.tenant_status;
    _is_demo boolean;
    _email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_subscription is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who did it comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 365 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 365' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    -- Lock order as renewal, the billing lock, change_plan and admin_update_shop.
    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.current_period_end INTO _sub_id, _sub_status, _end
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
     ORDER BY s.created_at DESC
     LIMIT 1
       FOR UPDATE;
    SELECT t.status, t.is_demo INTO _shop_status, _is_demo
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    IF _sub_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_subscription');
    END IF;
    IF _is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    IF _shop_status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;
    IF _shop_status = 'trial' OR _sub_status = 'trialing' THEN
        RETURN jsonb_build_object('success', false, 'error', 'still_trial');
    END IF;
    IF _shop_status <> 'active' THEN
        -- Suspended or cancelled: bring the shop back first, as its own logged step.
        RETURN jsonb_build_object('success', false, 'error', 'not_active', 'status', _shop_status);
    END IF;

    _new_end := greatest(coalesce(_end, now()), now()) + make_interval(days => _days);
    -- Paid through the new end; a cancelled renewal stays cancelled.
    _new_sub_status := CASE WHEN _sub_status IN ('past_due', 'incomplete') THEN 'active' ELSE _sub_status END;

    UPDATE public.subscriptions
       SET current_period_end = _new_end, status = _new_sub_status, updated_at = now()
     WHERE id = _sub_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'extend_subscription',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'previous_period_end', _end,
             'current_period_end', _new_end,
             'subscription_status', _new_sub_status,
             'previous_subscription_status', _sub_status
         ));

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'current_period_end', _new_end,
        'status', _new_sub_status);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_import_products(
    p_tenant uuid,
    p_products jsonb,
    p_admin_user_id uuid DEFAULT NULL,
    p_actor_email text DEFAULT NULL,
    p_file_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _item jsonb;
    _name text;
    _key text;
    _names jsonb;
    _clash_kind text;
    _clash_code text;
    _product_id uuid;
    _category_id uuid;
    _category_key text;
    _categories jsonb := '{}'::jsonb;
    _base text;
    _slug text;
    _n integer;
    _order integer;
    _created jsonb := '[]'::jsonb;
    _skipped jsonb := '[]'::jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_import_products is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who did it comes from admin_users, never from the caller (B-02).
    p_actor_email := public.staff_actor_email(p_admin_user_id, ARRAY['super_admin', 'support_staff']);
    IF jsonb_typeof(p_products) IS DISTINCT FROM 'array' OR jsonb_array_length(p_products) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'products must be a list of 1 to 100' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant) THEN
        RAISE EXCEPTION 'no such shop' USING ERRCODE = 'P0002';
    END IF;

    -- One import per shop at a time: the names read below then hold every
    -- product an earlier batch of a parallel import wrote.
    PERFORM pg_advisory_xact_lock(hashtextextended('admin_import_products:' || p_tenant::text, 0));

    -- The names the shop has (archived ones do not count), by the console's rule.
    SELECT coalesce(jsonb_object_agg(k.key, true), '{}'::jsonb) INTO _names
      FROM (SELECT DISTINCT public.product_name_key(p.name) AS key
              FROM public.products p
             WHERE p.tenant_id = p_tenant
               AND NOT coalesce(p.is_archived, false)
               AND p.name IS NOT NULL) k;

    SELECT coalesce(max(display_order), -1) + 1 INTO _order FROM public.products WHERE tenant_id = p_tenant;

    FOR _item IN SELECT value FROM jsonb_array_elements(p_products) LOOP
        _name := regexp_replace(btrim(coalesce(_item->>'name', '')), '\s+', ' ', 'g');
        IF _name = '' OR length(_name) > 200
           OR coalesce(_item->>'key', '') !~ '^\d{1,5}$'
           OR (_item->>'price')::numeric IS NULL OR (_item->>'price')::numeric <= 0
           OR coalesce((_item->>'stock')::integer, 0) < 0
           OR jsonb_typeof(coalesce(_item->'options', '[]'::jsonb)) <> 'array'
           OR jsonb_typeof(coalesce(_item->'variants', '[]'::jsonb)) <> 'array' THEN
            RAISE EXCEPTION 'product % is not a product', coalesce(_item->>'key', '?') USING ERRCODE = '22023';
        END IF;

        _key := public.product_name_key(_name);
        IF _names ? _key THEN
            _skipped := _skipped || jsonb_build_object('key', _item->>'key', 'reason', 'in_shop');
            CONTINUE;
        END IF;

        -- A code the shop uses on a product or a choice, or one this product
        -- names twice, stops the batch.
        SELECT c.kind, c.code INTO _clash_kind, _clash_code
          FROM (SELECT 'SKU' AS kind, nullif(btrim(coalesce(_item->>'sku', '')), '') AS code
                UNION ALL
                SELECT 'barcode', nullif(btrim(coalesce(_item->>'barcode', '')), '')
                UNION ALL
                SELECT 'SKU', nullif(btrim(coalesce(v.value->>'sku', '')), '')
                  FROM jsonb_array_elements(coalesce(_item->'variants', '[]'::jsonb)) v
                UNION ALL
                SELECT 'barcode', nullif(btrim(coalesce(v.value->>'barcode', '')), '')
                  FROM jsonb_array_elements(coalesce(_item->'variants', '[]'::jsonb)) v) c
         WHERE c.code IS NOT NULL
         GROUP BY c.kind, c.code
        HAVING count(*) > 1
            OR (c.kind = 'SKU'
                AND (EXISTS (SELECT 1 FROM public.products p WHERE p.tenant_id = p_tenant AND p.sku = c.code)
                     OR EXISTS (SELECT 1 FROM public.product_variants v WHERE v.tenant_id = p_tenant AND v.sku = c.code)))
            OR (c.kind = 'barcode'
                AND (EXISTS (SELECT 1 FROM public.products p WHERE p.tenant_id = p_tenant AND p.barcode = c.code)
                     OR EXISTS (SELECT 1 FROM public.product_variants v WHERE v.tenant_id = p_tenant AND v.barcode = c.code)))
         LIMIT 1;
        IF FOUND THEN
            RAISE EXCEPTION '% "%" is already used in the shop (product %)', _clash_kind, _clash_code, _item->>'key'
                USING ERRCODE = '23505';
        END IF;

        _category_id := NULL;
        IF nullif(btrim(coalesce(_item->>'category', '')), '') IS NOT NULL THEN
            _category_key := lower(regexp_replace(btrim(_item->>'category'), '\s+', ' ', 'g'));
            _category_id := (_categories->>_category_key)::uuid;
            IF _category_id IS NULL THEN
                SELECT c.id INTO _category_id
                  FROM public.categories c
                 WHERE c.tenant_id = p_tenant
                   AND c.archived_at IS NULL
                   AND lower(regexp_replace(btrim(c.name), '\s+', ' ', 'g')) = _category_key
                 ORDER BY c.created_at
                 LIMIT 1;
            END IF;
            IF _category_id IS NULL THEN
                _base := coalesce(nullif(btrim(coalesce(_item->>'category_slug', '')), ''), 'category');
                _slug := _base;
                _n := 1;
                WHILE EXISTS (SELECT 1 FROM public.categories WHERE tenant_id = p_tenant AND slug = _slug) LOOP
                    _n := _n + 1;
                    _slug := _base || '-' || _n;
                END LOOP;
                INSERT INTO public.categories (tenant_id, name, slug, display_order)
                VALUES (p_tenant, regexp_replace(btrim(_item->>'category'), '\s+', ' ', 'g'), _slug,
                        (SELECT coalesce(max(display_order), -1) + 1 FROM public.categories WHERE tenant_id = p_tenant))
                RETURNING id INTO _category_id;
            END IF;
            _categories := _categories || jsonb_build_object(_category_key, _category_id);
        END IF;

        _slug := NULL;
        _base := nullif(btrim(coalesce(_item->>'slug', '')), '');
        IF _base IS NOT NULL THEN
            _slug := _base;
            _n := 1;
            WHILE EXISTS (SELECT 1 FROM public.products WHERE tenant_id = p_tenant AND slug = _slug) LOOP
                _n := _n + 1;
                _slug := _base || '-' || _n;
            END LOOP;
        END IF;

        INSERT INTO public.products (tenant_id, name, slug, description, price, cost, compare_at_price,
                                     stock_quantity, sku, barcode, category_id, status, is_visible,
                                     product_type, display_order)
        VALUES (p_tenant, _name, _slug, nullif(btrim(coalesce(_item->>'description', '')), ''),
                round((_item->>'price')::numeric), round(coalesce((_item->>'cost')::numeric, 0)),
                round((_item->>'compare_at_price')::numeric),
                coalesce((_item->>'stock')::integer, 0),
                nullif(btrim(coalesce(_item->>'sku', '')), ''), nullif(btrim(coalesce(_item->>'barcode', '')), ''),
                _category_id, 'active', true, 'physical', _order)
        RETURNING id INTO _product_id;
        _order := _order + 1;
        _names := _names || jsonb_build_object(_key, true);

        IF _category_id IS NOT NULL THEN
            INSERT INTO public.product_categories (tenant_id, product_id, category_id, is_primary)
            VALUES (p_tenant, _product_id, _category_id, true);
        END IF;

        INSERT INTO public.product_options (tenant_id, product_id, name, values, option_type, display_order)
        SELECT p_tenant, _product_id, o.value->>'name', o.value->'values', o.value->>'type', (o.n - 1)::integer
          FROM jsonb_array_elements(coalesce(_item->'options', '[]'::jsonb)) WITH ORDINALITY AS o(value, n);

        INSERT INTO public.product_variants (tenant_id, product_id, name, option_values, price, cost,
                                             compare_at_price, stock_quantity, sku, barcode, is_enabled,
                                             display_order)
        SELECT p_tenant, _product_id, v.value->>'name', v.value->'option_values',
               round((v.value->>'price')::numeric), round(coalesce((v.value->>'cost')::numeric, 0)),
               round((v.value->>'compare_at_price')::numeric),
               greatest(coalesce((v.value->>'stock')::integer, 0), 0),
               nullif(btrim(coalesce(v.value->>'sku', '')), ''), nullif(btrim(coalesce(v.value->>'barcode', '')), ''),
               true, (v.n - 1)::integer
          FROM jsonb_array_elements(coalesce(_item->'variants', '[]'::jsonb)) WITH ORDINALITY AS v(value, n);

        _created := _created || jsonb_build_object('key', _item->>'key', 'product_id', _product_id);
    END LOOP;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES (p_admin_user_id, p_actor_email,
            CASE WHEN p_admin_user_id IS NULL AND p_actor_email IS NULL THEN 'system' END,
            p_tenant, 'import_products',
            jsonb_build_object('created', jsonb_array_length(_created), 'skipped', jsonb_array_length(_skipped),
                               'file', left(p_file_name, 200)));

    RETURN jsonb_build_object('created', _created, 'skipped', _skipped);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_attach_product_images(
    p_tenant uuid,
    p_product uuid,
    p_urls text[],
    p_admin_user_id uuid DEFAULT NULL,
    p_actor_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _main text;
    _next integer;
    _added integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_attach_product_images is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who did it comes from admin_users, never from the caller (B-02).
    p_actor_email := public.staff_actor_email(p_admin_user_id, ARRAY['super_admin', 'support_staff']);
    IF coalesce(cardinality(p_urls), 0) NOT BETWEEN 1 AND 8
       OR EXISTS (SELECT 1 FROM unnest(p_urls) u
                   WHERE u IS NULL
                      -- Our project's bucket, in this product's gallery folder, one
                      -- file each (B-06): no other project, bucket path or product.
                      OR u !~ ('^https://sduvpgqwhxragxtxztur\.supabase\.co/storage/v1/object/public/product-images/gallery/'
                               || p_product::text || '/[A-Za-z0-9_-][A-Za-z0-9_.-]*$')) THEN
        RAISE EXCEPTION 'images must be 1 to 8 links to this product''s gallery in our product-images storage' USING ERRCODE = '22023';
    END IF;

    SELECT p.image_url INTO _main
      FROM public.products p
     WHERE p.id = p_product AND p.tenant_id = p_tenant
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'no such product in this shop' USING ERRCODE = 'P0002';
    END IF;

    IF _main IS NULL THEN
        UPDATE public.products SET image_url = p_urls[1] WHERE id = p_product;
    END IF;

    -- Each link once, in the order sent, after the gallery's last image; one
    -- the product already has is skipped, so a second call adds nothing twice.
    SELECT coalesce(max(display_order), -1) + 1 INTO _next
      FROM public.product_images
     WHERE product_id = p_product AND tenant_id = p_tenant;
    INSERT INTO public.product_images (tenant_id, product_id, image_url, display_order)
    SELECT p_tenant, p_product, f.url, _next + (row_number() OVER (ORDER BY f.n) - 1)::integer
      FROM (SELECT DISTINCT ON (u.url) u.url, u.n
              FROM unnest(p_urls) WITH ORDINALITY AS u(url, n)
             ORDER BY u.url, u.n) f
     WHERE NOT EXISTS (SELECT 1 FROM public.product_images i
                        WHERE i.product_id = p_product AND i.image_url = f.url);
    GET DIAGNOSTICS _added = ROW_COUNT;

    IF _added > 0 THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, admin_label, tenant_id, action, details)
        VALUES (p_admin_user_id, p_actor_email,
                CASE WHEN p_admin_user_id IS NULL AND p_actor_email IS NULL THEN 'system' END,
                p_tenant, 'import_product_images',
                jsonb_build_object('product_id', p_product, 'added', _added));
    END IF;

    RETURN jsonb_build_object('image_url', coalesce(_main, p_urls[1]), 'added', _added);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_convert_trial(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_convert_trial(uuid, integer, text, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_extend_subscription(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_subscription(uuid, integer, text, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_import_products(uuid, jsonb, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_import_products(uuid, jsonb, uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_attach_product_images(uuid, uuid, text[], uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_attach_product_images(uuid, uuid, text[], uuid, text) TO service_role;
