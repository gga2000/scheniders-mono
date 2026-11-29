-- One source for the shop's name and logo (new-merchant test on shop #100167, 29 Nov).
--
-- The name and logo lived in two places that drifted apart: the store
-- config's brand_kit.identity, which the storefront renders and the setup
-- guide and the store editor wrote, and the tenant row (business_name from
-- sign-up, branding.logo_url from Settings), which Settings, invoices,
-- labels, WhatsApp messages, the team screens and the staff console read.
-- Shop #100167 showed «بيت الحقائب» with its logo on the storefront and «lm»
-- with no logo everywhere else.
--
-- set_shop_identity is now the one save for both. The platform calls it from
-- PATCH /api/tenant/identity (Settings › Store info and the setup guide's
-- shop card), which checks the caller is an admin of their active shop and
-- passes that shop. In one transaction, under the store config lock, it
-- writes the name and/or logo into:
--   - the live store config, so the storefront shows them at once;
--   - the draft, only when the shop already has one, so the editor shows
--     them too. It never creates a draft, so nothing else the merchant has
--     in the draft goes live;
--   - the tenant row (business_name, branding.logo_url).
-- Only a whole store config (a json object with schema_version 2) is
-- written to. A shop with no store config at all is refused with
-- 'no_store_config' (SQLSTATE 55000) and nothing is written. It is not a
-- publish: store_config_rev, the version history and the sign-up stamp
-- (template.source 'signup') stay as they are.
--
-- publish_store_config_v2 now copies the published identity to the tenant
-- row in the same UPDATE, so a name or logo edited in the store editor
-- reaches the other screens once it goes live. A logo taken off a live
-- identity is taken off the row; a shop whose live identity never had a logo
-- keeps the logo on its account.
--
-- No shop's data is rewritten here. Rows that already differ are read
-- through resolveShopIdentity (packages/shared/src/shop-identity.ts), which
-- puts the published identity first, until their next save or publish.

-- A store config with the identity's name and/or logo replaced. Anything that
-- is not a whole store config comes back unchanged (NULL stays NULL).
CREATE OR REPLACE FUNCTION public.shop_identity_in_config(p_config jsonb, p_name text, p_set_logo boolean, p_logo_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_kit      jsonb;
  v_identity jsonb;
BEGIN
  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object'
     OR (p_config->>'schema_version') IS DISTINCT FROM '2' THEN
    RETURN p_config;
  END IF;

  v_kit := CASE WHEN jsonb_typeof(p_config->'brand_kit') = 'object' THEN p_config->'brand_kit' ELSE '{}'::jsonb END;
  v_identity := CASE WHEN jsonb_typeof(v_kit->'identity') = 'object' THEN v_kit->'identity' ELSE '{}'::jsonb END;

  IF p_name IS NOT NULL THEN
    v_identity := v_identity || jsonb_build_object('name', p_name);
  END IF;
  IF p_set_logo THEN
    -- No logo is no key: BrandIdentity.logo_url is an optional string.
    v_identity := CASE WHEN p_logo_url IS NULL THEN v_identity - 'logo_url'
                       ELSE v_identity || jsonb_build_object('logo_url', p_logo_url) END;
  END IF;

  RETURN jsonb_set(p_config, '{brand_kit}', v_kit || jsonb_build_object('identity', v_identity));
END;
$function$;

-- tenants.branding with its logo replaced; NULL clears it, as Settings did.
CREATE OR REPLACE FUNCTION public.shop_identity_in_branding(p_branding jsonb, p_logo_url text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT jsonb_set(
    CASE WHEN jsonb_typeof(p_branding) = 'object' THEN p_branding ELSE '{}'::jsonb END,
    '{logo_url}',
    coalesce(to_jsonb(p_logo_url), 'null'::jsonb),
    true
  );
$function$;

-- p_name NULL leaves the name; p_set_logo false leaves the logo, true sets it
-- to p_logo_url (NULL removes it). Returns what was saved and where.
CREATE OR REPLACE FUNCTION public.set_shop_identity(p_tenant_id uuid, p_name text, p_set_logo boolean, p_logo_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_set_logo boolean := coalesce(p_set_logo, false);
  v_name     text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
  v_logo     text := CASE WHEN coalesce(p_set_logo, false) THEN nullif(btrim(p_logo_url), '') END;
  v_live     jsonb;
  v_draft    jsonb;
  v_live_ok  boolean;
  v_draft_ok boolean;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'a shop is required' USING ERRCODE = '22023';
  END IF;
  IF p_name IS NOT NULL AND v_name IS NULL THEN
    RAISE EXCEPTION 'the shop name is empty' USING ERRCODE = '22023';
  END IF;
  -- SHOP_NAME_MAX (packages/shared shop-identity.ts), what sign-up accepts.
  IF char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'the shop name is longer than 120 characters' USING ERRCODE = '22023';
  END IF;
  IF v_logo IS NOT NULL AND (char_length(v_logo) > 2048 OR v_logo !~* '^https?://') THEN
    RAISE EXCEPTION 'the logo must be a web address' USING ERRCODE = '22023';
  END IF;
  IF v_name IS NULL AND NOT v_set_logo THEN
    RAISE EXCEPTION 'nothing to save' USING ERRCODE = '22023';
  END IF;

  -- The lock the editor's publish and field patches take.
  PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant_id::text));

  SELECT store_config_v2, store_config_v2_draft
    INTO v_live, v_draft
    FROM public.tenants
   WHERE id = p_tenant_id
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
  END IF;

  v_live_ok := coalesce(jsonb_typeof(v_live) = 'object' AND v_live->>'schema_version' = '2', false);
  v_draft_ok := coalesce(jsonb_typeof(v_draft) = 'object' AND v_draft->>'schema_version' = '2', false);
  IF NOT v_live_ok AND NOT v_draft_ok THEN
    RAISE EXCEPTION 'no_store_config'
      USING ERRCODE = '55000',
            DETAIL = 'The shop has no store config to keep its name and logo in.';
  END IF;

  UPDATE public.tenants
     SET store_config_v2 = CASE WHEN v_live_ok
                                THEN public.shop_identity_in_config(store_config_v2, v_name, v_set_logo, v_logo)
                                ELSE store_config_v2 END,
         store_config_v2_draft = CASE WHEN v_draft_ok
                                      THEN public.shop_identity_in_config(store_config_v2_draft, v_name, v_set_logo, v_logo)
                                      ELSE store_config_v2_draft END,
         business_name = coalesce(v_name, business_name),
         branding = CASE WHEN v_set_logo THEN public.shop_identity_in_branding(branding, v_logo) ELSE branding END,
         updated_at = now()
   WHERE id = p_tenant_id;

  RETURN jsonb_build_object(
    'name', v_name,
    'set_logo', v_set_logo,
    'logo_url', v_logo,
    'live', v_live_ok,
    'draft', v_draft_ok
  );
END;
$function$;

-- The newest body (20261129160743_publish_drops_signup_stamp.sql), plus the
-- tenant row following the published identity.
CREATE OR REPLACE FUNCTION public.publish_store_config_v2(p_tenant_id uuid, p_config jsonb, p_diff_summary jsonb DEFAULT NULL::jsonb, p_expected_rev bigint DEFAULT NULL::bigint)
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
      RAISE EXCEPTION 'config_conflict' USING ERRCODE = '40001';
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

-- Only the platform's own route calls the save, as the shop's admin.
REVOKE ALL ON FUNCTION public.set_shop_identity(uuid, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_shop_identity(uuid, text, boolean, text) TO service_role;
REVOKE ALL ON FUNCTION public.shop_identity_in_config(jsonb, text, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.shop_identity_in_branding(jsonb, text) FROM PUBLIC, anon, authenticated;

-- CREATE OR REPLACE keeps the publish grants; restated so this file stands alone.
REVOKE EXECUTE ON FUNCTION public.publish_store_config_v2(uuid, jsonb, jsonb, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_store_config_v2(uuid, jsonb, jsonb, bigint) TO authenticated;
