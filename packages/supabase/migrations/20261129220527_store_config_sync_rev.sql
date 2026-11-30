-- A stale store editor can no longer write over a newer draft or live store.
--
-- The editor loads the draft once, then saves the whole config blind (and
-- publishes its in-memory copy). Anything saved elsewhere in the meantime
-- (the setup guide's shop name and logo, a second tab or device, a seed)
-- was overwritten by its next autosave or publish (new-merchant test, 29 Nov).
--
-- tenants.store_config_sync_rev counts every change to the draft or the live
-- config, whoever makes it: a row trigger bumps it, so no writer can forget.
-- The editor remembers the number it last saw:
--   - save_store_config_v2_draft writes the whole draft only while the number
--     still matches, and says so when it does not (nothing is written);
--   - publish_store_config_v2 takes the same number and refuses with
--     'draft_changed' (40001) when it moved;
--   - apply_store_config_v2_patch (one field, safe on its own) now returns the
--     new number, so the editor can tell its own writes from others'.
-- On a mismatch the editor reads the draft, merges its unsaved edits into it
-- and tries again; it never overwrites. A caller that passes no number keeps
-- the old unchecked behaviour.

SET LOCAL lock_timeout = '3s';

ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS store_config_sync_rev bigint NOT NULL DEFAULT 0;
-- Members read it with the other columns the editor loads (column-level
-- grants, as store_config_rev); nobody writes it from the browser.
GRANT SELECT (store_config_sync_rev) ON public.tenants TO authenticated;

-- Fires only for statements that set one of the two columns. It runs after
-- trg_enforce_tenant_member_update_scope (triggers fire by name), which
-- would otherwise see the new column change under a member's draft save.
CREATE OR REPLACE FUNCTION public.bump_store_config_sync_rev()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.store_config_v2 IS DISTINCT FROM OLD.store_config_v2
     OR NEW.store_config_v2_draft IS DISTINCT FROM OLD.store_config_v2_draft THEN
    NEW.store_config_sync_rev := OLD.store_config_sync_rev + 1;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.bump_store_config_sync_rev() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_tenants_sync_rev
    BEFORE UPDATE OF store_config_v2, store_config_v2_draft ON public.tenants
    FOR EACH ROW EXECUTE FUNCTION public.bump_store_config_sync_rev();

-- The whole-draft save, as the editor's autosave makes it. Same bar as a
-- field patch to the draft: a member who may edit the store.
CREATE OR REPLACE FUNCTION public.save_store_config_v2_draft(p_tenant_id uuid, p_config jsonb, p_expected_sync_rev bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_rev bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
    RAISE EXCEPTION 'Your role cannot edit the store (needs products.edit)' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object' OR (p_config->>'schema_version') IS DISTINCT FROM '2' THEN
    RAISE EXCEPTION 'invalid store_config_v2 draft (a json object with schema_version 2)' USING ERRCODE = '22023';
  END IF;
  -- The size the publish accepts: a bigger draft could never go live.
  IF pg_column_size(p_config) > 2097152 THEN
    RAISE EXCEPTION 'store_config_v2 too large' USING ERRCODE = '22023';
  END IF;

  -- The lock the editor's publish, field patches and the identity save take.
  PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant_id::text));

  SELECT store_config_sync_rev INTO v_rev FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_expected_sync_rev IS NOT NULL AND v_rev IS DISTINCT FROM p_expected_sync_rev THEN
    RETURN jsonb_build_object('saved', false, 'rev', v_rev);
  END IF;

  UPDATE public.tenants
     SET store_config_v2_draft = p_config,
         updated_at = now()
   WHERE id = p_tenant_id
  RETURNING store_config_sync_rev INTO v_rev;

  RETURN jsonb_build_object('saved', true, 'rev', v_rev);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_store_config_v2_draft(uuid, jsonb, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_store_config_v2_draft(uuid, jsonb, bigint) TO authenticated;

-- The field patch (20261111195229_security_run2_member_permission_and_draft_rpcs.sql)
-- with the new number as its answer. A return type cannot be replaced in
-- place, so the old signature goes first; callers pass named arguments.
DROP FUNCTION IF EXISTS public.apply_store_config_v2_patch(uuid, boolean, text[], jsonb);

CREATE FUNCTION public.apply_store_config_v2_patch(p_tenant_id uuid, p_is_draft boolean, p_path text[], p_value jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_rev bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- Writing the published config is publishing: same bar as
  -- publish_store_config_v2. NULL is treated as live, as the branch below does.
  IF p_is_draft IS NOT TRUE AND NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'forbidden: live store config writes require a tenant admin'
      USING ERRCODE = '42501';
  END IF;
  -- The draft is store content: same permission as editing products.
  IF p_is_draft IS TRUE AND NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
    RAISE EXCEPTION 'Your role cannot edit the store (needs products.edit)' USING ERRCODE = '42501';
  END IF;
  IF array_length(p_path, 1) IS NULL THEN
    RAISE EXCEPTION 'empty path';
  END IF;

  IF p_path[1] NOT IN (
    'brand_kit', 'pages', 'globals', 'experiments', 'segments',
    'schedules', 'default_locale', 'enabled_locales', 'commerce', 'custom_css'
  ) THEN
    RAISE EXCEPTION 'path root "%" is not editable', p_path[1]
      USING ERRCODE = '22023';
  END IF;
  IF array_length(p_path, 1) > 64 THEN
    RAISE EXCEPTION 'patch path too deep' USING ERRCODE = '22023';
  END IF;
  IF pg_column_size(p_value) > 524288 THEN
    RAISE EXCEPTION 'patch value too large' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant_id::text));

  IF p_is_draft THEN
    UPDATE public.tenants
       SET store_config_v2_draft = jsonb_set(
             COALESCE(store_config_v2_draft, store_config_v2, '{}'::jsonb),
             p_path, p_value, true),
           updated_at = now()
     WHERE id = p_tenant_id
    RETURNING store_config_sync_rev INTO v_rev;
  ELSE
    UPDATE public.tenants
       SET store_config_v2 = jsonb_set(
             COALESCE(store_config_v2, '{}'::jsonb),
             p_path, p_value, true),
           updated_at = now()
     WHERE id = p_tenant_id
    RETURNING store_config_sync_rev INTO v_rev;
  END IF;
  RETURN v_rev;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.apply_store_config_v2_patch(uuid, boolean, text[], jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_store_config_v2_patch(uuid, boolean, text[], jsonb) TO authenticated;

-- The publish (20261129205244_shop_identity_one_source.sql) with the same
-- number as a second check: an editor whose copy is behind the draft or the
-- live store is refused, not allowed to publish over it. The old signature
-- goes first so a named-argument call has one function to find.
DROP FUNCTION IF EXISTS public.publish_store_config_v2(uuid, jsonb, jsonb, bigint);

CREATE FUNCTION public.publish_store_config_v2(p_tenant_id uuid, p_config jsonb, p_diff_summary jsonb DEFAULT NULL::jsonb, p_expected_rev bigint DEFAULT NULL::bigint, p_expected_sync_rev bigint DEFAULT NULL::bigint)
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
      RAISE EXCEPTION 'config_conflict' USING ERRCODE = '40001';
    END IF;
  END IF;

  -- Something else changed the draft or the live store since the editor
  -- last read them: its copy is behind. The editor merges and asks again.
  IF p_expected_sync_rev IS NOT NULL THEN
    SELECT store_config_sync_rev INTO v_sync FROM public.tenants WHERE id = p_tenant_id;
    IF v_sync IS DISTINCT FROM p_expected_sync_rev THEN
      RAISE EXCEPTION 'draft_changed' USING ERRCODE = '40001';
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

REVOKE EXECUTE ON FUNCTION public.publish_store_config_v2(uuid, jsonb, jsonb, bigint, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_store_config_v2(uuid, jsonb, jsonb, bigint, bigint) TO authenticated;
