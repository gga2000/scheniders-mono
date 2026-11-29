-- Behaviour test for public.set_shop_identity (the one save for the shop's
-- name and logo) and the tenant columns publish_store_config_v2 now keeps in
-- step, run against their newest definitions in packages/supabase/migrations
-- (see run.sh).
--
-- Rules under test (new-merchant test on shop #100167, 29 Nov):
--   - a save from Settings or the setup guide lands on the live store, in the
--     draft when there is one, and on the tenant row, in one go;
--   - it never creates a draft, never writes anything but a whole store
--     config, and touches nothing else in either config;
--   - a shop with no store config at all is refused and nothing is written;
--   - it is not a publish (no revision, no version row, sign-up stamp kept);
--   - only the platform's route may call it;
--   - publishing the editor's identity updates the tenant row too.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- a: signed up as «lm», live sign-up store, no draft (shop #100167 before the guide).
-- b: a shop with a draft that holds other unpublished work.
-- c: a shop with no store config at all.
-- d: a shop whose only config is a draft (never published).
INSERT INTO public.tenants (id, business_name, store_config_v2, store_config_v2_draft) VALUES
  ('10000000-0000-4000-8000-00000000000a', 'lm',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "lm"}, "colors": {"primary": "#111111"}}, "pages": [{"page_id": "home"}], "template": {"source": "signup", "pack_id": "general"}}',
   NULL),
  ('10000000-0000-4000-8000-00000000000b', 'Old name',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "Old name", "logo_url": "https://cdn.example/old.png", "tagline": "live tagline"}}, "pages": [{"page_id": "home", "v": "live"}]}',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "Old name", "logo_url": "https://cdn.example/old.png", "tagline": "draft tagline"}}, "pages": [{"page_id": "home", "v": "draft"}]}'),
  ('10000000-0000-4000-8000-00000000000c', 'No store', NULL, NULL),
  ('10000000-0000-4000-8000-00000000000d', 'Draft only', NULL,
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "Draft only"}}, "pages": []}');

-- The guide card saves the name and the logo.
SELECT pg_temp.check(
  public.set_shop_identity('10000000-0000-4000-8000-00000000000a', '  بيت   الحقائب ', true, 'https://cdn.example/bags.png')
    = '{"name": "بيت الحقائب", "set_logo": true, "logo_url": "https://cdn.example/bags.png", "live": true, "draft": false}'::jsonb,
  'the save answers what it saved and where');
SELECT pg_temp.check(
  (SELECT store_config_v2->'brand_kit'->'identity' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a')
    = '{"name": "بيت الحقائب", "logo_url": "https://cdn.example/bags.png"}'::jsonb,
  'the live store shows the new name and logo');
SELECT pg_temp.check(
  (SELECT business_name = 'بيت الحقائب' AND branding->>'logo_url' = 'https://cdn.example/bags.png'
          AND branding->>'primary_color' = '#3b82f6'
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'the tenant row has the same name and logo, and keeps its colours');
SELECT pg_temp.check(
  (SELECT store_config_v2_draft IS NULL FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'no draft is created to save the name and logo');
SELECT pg_temp.check(
  (SELECT store_config_v2->'template' = '{"source": "signup", "pack_id": "general"}'::jsonb
          AND store_config_v2->'pages' = '[{"page_id": "home"}]'::jsonb
          AND store_config_v2->'brand_kit'->'colors' = '{"primary": "#111111"}'::jsonb
          AND store_config_rev = 0
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'it is not a publish: the rest of the config, the sign-up stamp and the revision stay');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.store_config_versions),
  'no version row is written');

-- Settings saves a name on a shop with unpublished work in its draft.
SELECT public.set_shop_identity('10000000-0000-4000-8000-00000000000b', 'New name', false, NULL);
SELECT pg_temp.check(
  (SELECT store_config_v2->'brand_kit'->'identity' = '{"name": "New name", "logo_url": "https://cdn.example/old.png", "tagline": "live tagline"}'::jsonb
          AND store_config_v2->'pages' = '[{"page_id": "home", "v": "live"}]'::jsonb
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b'),
  'the live store gets the name and nothing from the draft');
SELECT pg_temp.check(
  (SELECT store_config_v2_draft->'brand_kit'->'identity' = '{"name": "New name", "logo_url": "https://cdn.example/old.png", "tagline": "draft tagline"}'::jsonb
          AND store_config_v2_draft->'pages' = '[{"page_id": "home", "v": "draft"}]'::jsonb
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b'),
  'the draft gets the name and keeps its own work');
SELECT pg_temp.check(
  (SELECT business_name = 'New name' AND branding->>'logo_url' IS NULL FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b'),
  'a name-only save leaves the logo columns alone');

-- Settings removes the logo.
SELECT public.set_shop_identity('10000000-0000-4000-8000-00000000000b', NULL, true, NULL);
SELECT pg_temp.check(
  (SELECT NOT (store_config_v2->'brand_kit'->'identity' ? 'logo_url')
          AND NOT (store_config_v2_draft->'brand_kit'->'identity' ? 'logo_url')
          AND branding ? 'logo_url' AND branding->'logo_url' = 'null'::jsonb
          AND business_name = 'New name'
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b'),
  'a removed logo leaves both configs and the tenant row, and the name stays');

-- A shop with no store config at all: refused, nothing written.
DO $$
BEGIN
  PERFORM public.set_shop_identity('10000000-0000-4000-8000-00000000000c', 'Another', true, 'https://cdn.example/x.png');
  RAISE EXCEPTION 'FAIL a shop without a store config saved its identity';
EXCEPTION WHEN object_not_in_prerequisite_state THEN
  IF SQLERRM <> 'no_store_config' THEN RAISE EXCEPTION 'FAIL wrong refusal: %', SQLERRM; END IF;
END $$;
SELECT pg_temp.check(
  (SELECT business_name = 'No store' AND branding->>'logo_url' IS NULL
          AND store_config_v2 IS NULL AND store_config_v2_draft IS NULL
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000c'),
  'the refused save wrote nothing: no empty draft, no partial config, no name');

-- A shop whose only config is its draft: the draft gets it, no live config is made up.
SELECT pg_temp.check(
  public.set_shop_identity('10000000-0000-4000-8000-00000000000d', 'Draft shop', false, NULL)->>'live' = 'false',
  'the save says it did not reach a live store');
SELECT pg_temp.check(
  (SELECT store_config_v2 IS NULL AND store_config_v2_draft->'brand_kit'->'identity'->>'name' = 'Draft shop'
          AND business_name = 'Draft shop'
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000d'),
  'the draft and the tenant row get the name; no live config is created');

-- Bad input is refused before anything is written.
DO $$
DECLARE
  v_case text[];
BEGIN
  FOREACH v_case SLICE 1 IN ARRAY ARRAY[
    ARRAY['   ', 'false', NULL],
    ARRAY[repeat('x', 121), 'false', NULL],
    ARRAY[NULL, 'true', 'javascript:alert(1)'],
    ARRAY[NULL, 'false', NULL]
  ] LOOP
    BEGIN
      PERFORM public.set_shop_identity('10000000-0000-4000-8000-00000000000a', v_case[1], v_case[2]::boolean, v_case[3]);
      RAISE EXCEPTION 'FAIL accepted %', v_case;
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
  END LOOP;
END $$;
SELECT pg_temp.check(
  (SELECT business_name = 'بيت الحقائب' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'refused input left the shop as it was');
SELECT pg_temp.check(
  public.set_shop_identity('10000000-0000-4000-8000-00000000000a', repeat('x', 120), false, NULL)->>'name' = repeat('x', 120),
  'a name of exactly 120 characters, the most sign-up takes, is saved');
SELECT public.set_shop_identity('10000000-0000-4000-8000-00000000000a', 'بيت الحقائب', false, NULL);

-- Only the platform's route (service role) may call the save.
SELECT pg_temp.check(
  NOT has_function_privilege('authenticated', 'public.set_shop_identity(uuid, text, boolean, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.set_shop_identity(uuid, text, boolean, text)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.set_shop_identity(uuid, text, boolean, text)', 'EXECUTE'),
  'signed-in users and visitors cannot call set_shop_identity directly');

-- Publishing from the editor: the tenant row follows what goes live.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('30000000-0000-4000-8000-000000000001', 'owner@example.com', '{"full_name": "Owner"}');
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000a', false);

SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": " Bags House ", "logo_url": "https://cdn.example/new.png"}}, "pages": []}',
  NULL, 0);
SELECT pg_temp.check(
  (SELECT business_name = 'Bags House' AND branding->>'logo_url' = 'https://cdn.example/new.png' AND store_config_rev = 1
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'a name and logo published from the editor reach the tenant row');

SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": ""}}, "pages": []}',
  NULL, 1);
SELECT pg_temp.check(
  (SELECT business_name = 'Bags House' AND branding->'logo_url' = 'null'::jsonb
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'an empty name keeps the shop name; a logo taken off the live store goes from the row');

-- A shop whose live identity never had a logo keeps the one on its account.
UPDATE public.tenants
   SET branding = '{"logo_url": "https://cdn.example/account.png", "primary_color": "#3b82f6"}'
 WHERE id = '10000000-0000-4000-8000-00000000000a';
SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": {"ar": "not a plain name"}}}, "pages": []}',
  NULL, 2);
SELECT pg_temp.check(
  (SELECT business_name = 'Bags House' AND branding->>'logo_url' = 'https://cdn.example/account.png'
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'no logo before or after keeps the account logo; a name that is not text is not copied');
