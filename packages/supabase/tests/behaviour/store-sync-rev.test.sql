-- Behaviour test for the store config revision (store_config_sync_rev) and the
-- three writes that check it: save_store_config_v2_draft, publish_store_config_v2
-- and apply_store_config_v2_patch, run against their newest definitions in
-- packages/supabase/migrations (see run.sh).
--
-- Rule under test: a store editor whose copy is behind the draft or the live
-- store cannot write over them. Any change to either column, from any writer,
-- moves the number; a whole-draft save or a publish that carries an older
-- number writes nothing (new-merchant test, 29 Nov: the setup guide's shop name
-- and logo were overwritten by an editor open at the same time).

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

CREATE FUNCTION pg_temp.rev(p_tenant uuid) RETURNS bigint LANGUAGE sql AS $$
  SELECT store_config_sync_rev FROM public.tenants WHERE id = p_tenant
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('30000000-0000-4000-8000-000000000001', 'owner@example.com', '{"full_name": "Owner"}');
INSERT INTO public.tenants (id, store_config_v2, config_version) VALUES
  ('10000000-0000-4000-8000-00000000000a',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "lm"}}, "default_locale": "ar"}', 2),
  ('10000000-0000-4000-8000-00000000000b',
   '{"schema_version": 2, "brand_kit": {"identity": {"name": "other"}}}', 2);
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000a', false);

-- The number starts at 0 and moves on every change to either column, from any writer.
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 0, 'a shop starts at 0');
UPDATE public.tenants SET business_name = 'renamed' WHERE id = '10000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 0, 'an unrelated column does not move it');
UPDATE public.tenants SET store_config_v2_draft = store_config_v2 WHERE id = '10000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 1, 'a new draft moves it');
UPDATE public.tenants SET store_config_v2_draft = store_config_v2_draft WHERE id = '10000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 1, 'writing the same draft again does not');
UPDATE public.tenants SET store_config_v2 = store_config_v2 || '{"default_locale": "en"}' WHERE id = '10000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 2, 'a change to the live config moves it');
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000b') = 0, 'another shop is untouched');

-- The identity save writes both columns in one statement: one step.
SELECT public.set_shop_identity('10000000-0000-4000-8000-00000000000a', 'Perfume House', true, 'https://cdn.example/l.png');
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 3, 'the identity save moves it once');

-- A field patch answers with the new number.
SELECT pg_temp.check(
  public.apply_store_config_v2_patch('10000000-0000-4000-8000-00000000000a', true, ARRAY['default_locale'], '"ku"') = 4,
  'a field patch returns the number it made');
SELECT pg_temp.check(pg_temp.rev('10000000-0000-4000-8000-00000000000a') = 4, 'and the shop holds it');

-- A whole-draft save with the number the editor last saw goes through and answers with the next one.
CREATE TEMP TABLE answer (r jsonb);
INSERT INTO answer SELECT public.save_store_config_v2_draft(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Perfume House"}}, "default_locale": "en"}', 4);
SELECT pg_temp.check((SELECT (r->>'saved')::boolean AND (r->>'rev')::bigint = 5 FROM answer), 'a current save is written and answers with the new number');
SELECT pg_temp.check((SELECT store_config_v2_draft->>'default_locale' = 'en' FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'), 'the draft is what was sent');

-- Another writer moves the number; the editor's next save carries the old one and writes nothing.
SELECT public.set_shop_identity('10000000-0000-4000-8000-00000000000a', 'Bag House', false, NULL);
TRUNCATE answer;
INSERT INTO answer SELECT public.save_store_config_v2_draft(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Perfume House"}}, "default_locale": "ku"}', 5);
SELECT pg_temp.check((SELECT NOT (r->>'saved')::boolean AND (r->>'rev')::bigint = 6 FROM answer), 'a stale save is refused and says where the shop is');
SELECT pg_temp.check(
  (SELECT store_config_v2_draft #>> '{brand_kit,identity,name}' = 'Bag House' AND store_config_v2_draft->>'default_locale' = 'en'
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'nothing of the stale save was written');

-- Carrying the current number works again.
TRUNCATE answer;
INSERT INTO answer SELECT public.save_store_config_v2_draft(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Bag House"}}, "default_locale": "ku"}', 6);
SELECT pg_temp.check((SELECT (r->>'saved')::boolean FROM answer), 'with the current number the save goes through');

-- No number sent: the old unchecked write.
TRUNCATE answer;
INSERT INTO answer SELECT public.save_store_config_v2_draft(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Bag House"}}, "default_locale": "ar"}', NULL);
SELECT pg_temp.check((SELECT (r->>'saved')::boolean FROM answer), 'with no number the save is unchecked, as before');

-- A draft that is not a store config, or a shop the caller is not in, is refused.
DO $$ BEGIN
  PERFORM public.save_store_config_v2_draft('10000000-0000-4000-8000-00000000000a', '{"brand_kit": {}}', NULL);
  RAISE EXCEPTION 'FAIL a draft without schema_version 2 was accepted';
EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
END $$;
DO $$ BEGIN
  PERFORM public.save_store_config_v2_draft('10000000-0000-4000-8000-00000000000b', '{"schema_version": 2}', NULL);
  RAISE EXCEPTION 'FAIL a save to another shop was accepted';
EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
END $$;

-- The publish: an old number is refused, nothing is published or cleared.
SELECT set_config('test.n', pg_temp.rev('10000000-0000-4000-8000-00000000000a')::text, false);
DO $$ BEGIN
  PERFORM public.publish_store_config_v2(
    '10000000-0000-4000-8000-00000000000a',
    '{"schema_version": 2, "brand_kit": {"identity": {"name": "stale"}}}', NULL, 0,
    current_setting('test.n')::bigint - 1);
  RAISE EXCEPTION 'FAIL a publish from a stale copy went through';
EXCEPTION WHEN SQLSTATE '40001' THEN
  IF SQLERRM <> 'draft_changed' THEN RAISE EXCEPTION 'FAIL wrong error: %', SQLERRM; END IF;
END $$;
SELECT pg_temp.check(
  (SELECT store_config_v2 #>> '{brand_kit,identity,name}' = 'Bag House' AND store_config_v2_draft IS NOT NULL AND store_config_rev = 0
     FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'the refused publish left the live store and the draft alone');

-- The current number publishes, as before; a publish that sends none stays unchecked.
SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Bag House"}}, "default_locale": "ar"}', NULL, 0,
  current_setting('test.n')::bigint);
SELECT pg_temp.check(
  (SELECT store_config_v2_draft IS NULL AND store_config_rev = 1 FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'a current publish goes live and clears the draft');
SELECT public.publish_store_config_v2(
  '10000000-0000-4000-8000-00000000000a',
  '{"schema_version": 2, "brand_kit": {"identity": {"name": "Bag House"}}, "default_locale": "en"}', NULL, 1);
SELECT pg_temp.check(
  (SELECT store_config_rev = 2 FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'),
  'a publish with no number is unchecked, as before');
