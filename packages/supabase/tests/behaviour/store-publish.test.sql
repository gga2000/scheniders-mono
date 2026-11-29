-- Behaviour test for public.publish_store_config_v2 and the store picker's
-- seed (seed_store_config_v2_draft), run against their newest definitions in
-- packages/supabase/migrations (see run.sh).
--
-- Rule under test: a store published by its merchant is theirs. The publish
-- drops the sign-up stamp (template.source 'signup') and keeps the rest of
-- the stamp, in the shop and in its version row, so /store no longer sends
-- the merchant to the store picker and the picker's seed no longer lands on
-- what they published (new-merchant test on shop #100167, 29 Nov). A store
-- the merchant never published keeps the stamp, and the seed still works
-- there.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- Both shops start as sign-up leaves them: the default look, stamped 'signup', no draft.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('30000000-0000-4000-8000-000000000001', 'owner@example.com', '{"full_name": "Owner"}');
INSERT INTO public.tenants (id, store_config_v2, config_version) VALUES
  ('10000000-0000-4000-8000-00000000000a',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "lm"}}, "template": {"source": "signup", "direction_id": "soft_light", "pack_id": "general", "version": 1}}', 2),
  ('10000000-0000-4000-8000-00000000000b',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "other"}}, "template": {"source": "signup", "direction_id": "soft_light", "pack_id": "general", "version": 1}}', 2);

SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000a', false);

-- The guide saved the name and logo into the draft; the editor publishes it, stamp and all.
SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Perfume House", "logo_url": "https://cdn.example/logo.png"}}, "template": {"source": "signup", "direction_id": "soft_light", "pack_id": "general", "version": 1}}',
  NULL, 0);

SELECT pg_temp.check(
  (SELECT store_config_v2->'template' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a')
    = '{"direction_id": "soft_light", "pack_id": "general", "version": 1}'::jsonb,
  'the published store loses the sign-up stamp and keeps its look');
SELECT pg_temp.check(
  (SELECT store_config_v2->'brand_kit'->'identity'->>'name' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a') = 'Perfume House',
  'the rest of the published config is what the merchant sent');
SELECT pg_temp.check(
  (SELECT store_config_v2_draft IS NULL AND store_config_rev = 1 FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'the draft is cleared and the revision moves on, as before');
SELECT pg_temp.check(
  (SELECT config->'template' ? 'source' FROM public.store_config_versions WHERE tenant_id = '10000000-0000-4000-8000-00000000000a') = false,
  'the version row holds what was published, without the stamp');

-- The store picker may no longer seed over what the merchant published.
SELECT pg_temp.check(
  public.seed_store_config_v2_draft('10000000-0000-4000-8000-00000000000a', '{"schema_version": 2, "brand_kit": {}}') = false,
  'the picker does not seed over a store its merchant published');
SELECT pg_temp.check(
  (SELECT store_config_v2_draft IS NULL FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'no draft was written');

-- A store its merchant never published keeps the stamp, and the picker still seeds it.
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000b', false);
SELECT pg_temp.check(
  (SELECT store_config_v2->'template'->>'source' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b') = 'signup',
  'an unpublished store keeps its sign-up stamp');
SELECT pg_temp.check(
  public.seed_store_config_v2_draft('10000000-0000-4000-8000-00000000000b', '{"schema_version": 2, "brand_kit": {}}') = true,
  'the picker still seeds a store that only has the sign-up default');

-- A publish without the stamp is stored as sent.
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000a', false);
SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {}, "template": {"direction_id": "signature", "version": 2}}',
  NULL, 1);
SELECT pg_temp.check(
  (SELECT store_config_v2->'template' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a')
    = '{"direction_id": "signature", "version": 2}'::jsonb,
  'a stamp without source is published unchanged');

-- Someone who is not the shop's admin still cannot publish.
SELECT set_config('test.admin_of', '', false);
DO $$
BEGIN
  PERFORM public.publish_store_config_v2('10000000-0000-4000-8000-00000000000a', '{"schema_version": 2}', NULL, NULL);
  RAISE EXCEPTION 'FAIL a non-admin published';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
