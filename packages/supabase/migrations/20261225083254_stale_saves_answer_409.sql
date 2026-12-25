-- A refused stale save answers 409 instead of being tried again without end.
--
-- Three functions refuse a write when someone else changed the same thing
-- first: publishing the store (publish_store_config_v2), undoing a price change
-- (set_product_prices) and swapping a product's main photo
-- (swap_product_main_photo). They raised SQLSTATE 40001. That code means "run
-- the transaction again", and since version 14 the API (PostgREST) does: the
-- same call, with the same stale values, refused every time, until its backend
-- is ended by hand. The merchant sees a save that never answers, and the
-- database loses a connection and a processor to it.
-- https://supabase.com/docs/guides/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b
--
-- PT409 is PostgREST's own way to say HTTP 409, Conflict: answered once.
-- Nothing else in the three functions changes.
-- Rollback: the same three bodies with 40001.

CREATE OR REPLACE FUNCTION public.publish_store_config_v2(p_tenant_id uuid, p_config jsonb, p_diff_summary jsonb DEFAULT NULL::jsonb, p_expected_rev bigint DEFAULT NULL::bigint, p_expected_sync_rev bigint DEFAULT NULL::bigint)
 RETURNS store_config_versions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid      uuid := auth.uid();
  v_author   text;
  v_row      public.store_config_versions;
  v_rev      bigint;
  v_sync     bigint;
  v_name     text;
  v_logo     text;
  v_was_logo text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  -- is_tenant_admin: active admin membership AND active profile.
  IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'forbidden: publishing requires an admin role'
      USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'invalid store_config_v2 (must be a json object)';
  END IF;
  IF (p_config->>'schema_version')::int IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'invalid store_config_v2 (schema_version must be 2)';
  END IF;

  IF pg_column_size(p_config) > 2097152 THEN
    RAISE EXCEPTION 'store_config_v2 too large' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_config) AS k
    WHERE k NOT IN (
      'schema_version', 'brand_kit', 'pages', 'globals', 'experiments',
      'segments', 'schedules', 'default_locale', 'enabled_locales',
      'commerce', 'custom_css', 'redirects', 'custom_pages', 'template'
    )
  ) THEN
    RAISE EXCEPTION 'store_config_v2 has unknown top-level keys'
      USING ERRCODE = '22023';
  END IF;

  -- Published by the merchant: no longer the sign-up default.
  IF p_config->'template'->>'source' = 'signup' THEN
    p_config := p_config #- '{template,source}';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant_id::text));

  IF p_expected_rev IS NOT NULL THEN
    SELECT store_config_rev INTO v_rev FROM public.tenants WHERE id = p_tenant_id;
    IF v_rev IS DISTINCT FROM p_expected_rev THEN
      RAISE EXCEPTION 'config_conflict' USING ERRCODE = 'PT409';
    END IF;
  END IF;

  -- Something else changed the draft or the live store since the editor
  -- last read them: its copy is behind. The editor merges and asks again.
  IF p_expected_sync_rev IS NOT NULL THEN
    SELECT store_config_sync_rev INTO v_sync FROM public.tenants WHERE id = p_tenant_id;
    IF v_sync IS DISTINCT FROM p_expected_sync_rev THEN
      RAISE EXCEPTION 'draft_changed' USING ERRCODE = 'PT409';
    END IF;
  END IF;

  SELECT COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', email)
    INTO v_author
    FROM auth.users WHERE id = v_uid;

  -- The identity going live, and the logo the live store had until now.
  IF jsonb_typeof(p_config #> '{brand_kit,identity,name}') = 'string' THEN
    v_name := nullif(btrim(p_config #>> '{brand_kit,identity,name}'), '');
  END IF;
  IF jsonb_typeof(p_config #> '{brand_kit,identity,logo_url}') = 'string' THEN
    v_logo := nullif(btrim(p_config #>> '{brand_kit,identity,logo_url}'), '');
  END IF;
  SELECT CASE WHEN jsonb_typeof(store_config_v2 #> '{brand_kit,identity,logo_url}') = 'string'
              THEN nullif(btrim(store_config_v2 #>> '{brand_kit,identity,logo_url}'), '') END
    INTO v_was_logo
    FROM public.tenants WHERE id = p_tenant_id;

  UPDATE public.tenants
     SET store_config_v2 = p_config,
         store_config_v2_draft = NULL,
         config_version = 2,
         store_config_rev = store_config_rev + 1,
         -- The shop's own name and logo follow what is now live, as
         -- set_shop_identity keeps them. A logo taken off the live identity
         -- goes; a shop whose identity never had one keeps its account logo.
         business_name = coalesce(v_name, business_name),
         branding = CASE WHEN v_logo IS NOT NULL OR v_was_logo IS NOT NULL
                         THEN public.shop_identity_in_branding(branding, v_logo)
                         ELSE branding END,
         updated_at = now()
   WHERE id = p_tenant_id;

  INSERT INTO public.store_config_versions (tenant_id, label, is_named, config, created_by, author_name, diff_summary)
  VALUES (p_tenant_id, NULL, false, p_config, v_uid, v_author, p_diff_summary)
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_product_prices(p_changes jsonb, p_reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_change  record;
    v_tenant  uuid;
    v_old     numeric;
    v_count   integer := 0;
BEGIN
    IF p_changes IS NULL OR jsonb_typeof(p_changes) <> 'array' OR jsonb_array_length(p_changes) = 0 THEN
        RAISE EXCEPTION 'nothing to change' USING ERRCODE = '22023';
    END IF;
    IF coalesce(btrim(p_reason), '') = '' THEN
        RAISE EXCEPTION 'reason is required' USING ERRCODE = '22023';
    END IF;

    -- Read by log_product_price_change(); lasts until this transaction ends.
    PERFORM set_config('app.price_change_reason', p_reason, true);

    FOR v_change IN
        SELECT c.id, c.price, c.expected_price,
               coalesce(c.set_compare_at, false) AS set_compare_at, c.compare_at_price,
               coalesce(c.set_website, false) AS set_website, c.website_price
          FROM jsonb_to_recordset(p_changes) AS c(
              id uuid, price numeric, expected_price numeric, set_compare_at boolean, compare_at_price numeric,
              set_website boolean, website_price numeric
          )
         ORDER BY c.id
    LOOP
        IF v_change.id IS NULL
           OR v_change.price IS NULL OR v_change.price <= 0 OR v_change.price <> trunc(v_change.price)
           OR (v_change.compare_at_price IS NOT NULL
               AND (v_change.compare_at_price < 0 OR v_change.compare_at_price <> trunc(v_change.compare_at_price)))
           OR (v_change.website_price IS NOT NULL
               AND (v_change.website_price <= 0 OR v_change.website_price <> trunc(v_change.website_price)))
        THEN
            RAISE EXCEPTION 'every change needs a product and a whole-number price above zero' USING ERRCODE = '22023';
        END IF;

        SELECT tenant_id, price INTO v_tenant, v_old
          FROM public.products WHERE id = v_change.id FOR UPDATE;
        IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, 'products.manage') THEN
            RAISE EXCEPTION 'product not found or not allowed' USING ERRCODE = '42501';
        END IF;
        IF v_change.expected_price IS NOT NULL AND v_old IS DISTINCT FROM v_change.expected_price THEN
            RAISE EXCEPTION 'the price changed since this action; nothing was undone' USING ERRCODE = 'PT409';
        END IF;

        UPDATE public.products
           SET price            = v_change.price,
               compare_at_price = CASE WHEN v_change.set_compare_at THEN v_change.compare_at_price ELSE compare_at_price END,
               website_price    = CASE WHEN v_change.set_website THEN v_change.website_price ELSE website_price END
         WHERE id = v_change.id;

        v_count := v_count + 1;
    END LOOP;

    RETURN v_count;
END;
$function$;

create or replace function public.swap_product_main_photo(
    p_product uuid,
    p_image uuid,
    p_main text,
    p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_row_url text;
    v_updated timestamptz;
begin
    if coalesce(p_main, '') = '' then
        raise exception 'swap_product_main_photo: product has no main photo' using errcode = '22023';
    end if;

    select pi.image_url into v_row_url
      from public.product_images pi
     where pi.id = p_image and pi.product_id = p_product
       for update;
    if not found then
        raise exception 'swap_product_main_photo: photo not found' using errcode = 'P0002';
    end if;

    update public.products p
       set image_url = v_row_url
     where p.id = p_product
       and p.image_url is not distinct from p_main
       and (p_expected_updated_at is null or p.updated_at = p_expected_updated_at)
    returning p.updated_at into v_updated;
    if not found then
        raise exception 'swap_product_main_photo: product changed since it was loaded' using errcode = 'PT409';
    end if;

    update public.product_images set image_url = p_main where id = p_image;

    return jsonb_build_object('image_url', v_row_url, 'updated_at', v_updated);
end;
$$;
