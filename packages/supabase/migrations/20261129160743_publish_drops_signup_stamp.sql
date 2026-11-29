-- A merchant's own publish makes the store theirs.
--
-- Every new store is published at sign-up with template.source = 'signup'
-- (20261111143549_seed_over_signup_default_store.sql). While it carries that
-- stamp and has no draft, /store sends the merchant to the store picker and
-- seed_store_config_v2_draft may seed a new look over it.
--
-- The setup guide (PR #1699) no longer walks a new shop through the picker:
-- it saves the shop's name and logo into the draft, and the shop opens from
-- the editor. The publish carried the 'signup' stamp over and nulled the
-- draft, so a shop that had just opened was sent back to the picker, which
-- asks «شنو تبيع؟» again and may seed over what the merchant published
-- (new-merchant test on shop #100167, 29 Nov).
--
-- publish_store_config_v2 now drops the 'signup' stamp from what it
-- publishes. The rest of the stamp (direction, pack, version) stays: it
-- still says which look the store started as. Shops already published with
-- the stamp lose it too.

CREATE OR REPLACE FUNCTION public.publish_store_config_v2(p_tenant_id uuid, p_config jsonb, p_diff_summary jsonb DEFAULT NULL::jsonb, p_expected_rev bigint DEFAULT NULL::bigint)
 RETURNS store_config_versions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid    uuid := auth.uid();
  v_author text;
  v_row    public.store_config_versions;
  v_rev    bigint;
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

  UPDATE public.tenants
     SET store_config_v2 = p_config,
         store_config_v2_draft = NULL,
         config_version = 2,
         store_config_rev = store_config_rev + 1,
         updated_at = now()
   WHERE id = p_tenant_id;

  INSERT INTO public.store_config_versions (tenant_id, label, is_named, config, created_by, author_name, diff_summary)
  VALUES (p_tenant_id, NULL, false, p_config, v_uid, v_author, p_diff_summary)
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$;

-- Shops the merchant already published while the stamp was still on: a
-- version row exists only after a publish (sign-up writes none).
UPDATE public.tenants t
   SET store_config_v2 = t.store_config_v2 #- '{template,source}'
 WHERE t.store_config_v2->'template'->>'source' = 'signup'
   AND EXISTS (SELECT 1 FROM public.store_config_versions v WHERE v.tenant_id = t.id);
