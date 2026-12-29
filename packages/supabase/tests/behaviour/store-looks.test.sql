-- Behaviour test for public.change_store_look, run against its newest
-- definition in packages/supabase/migrations (see run.sh).
--
-- Rule under test: a shop that changes its look can always go back. The live
-- store and the draft it had are kept whole in the same step, whatever the
-- step was: put the look live, only put it in the draft, or go back.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- A shop's store in a look, with a word to know the copy by.
CREATE FUNCTION pg_temp.store(p_look text, p_word text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('schema_version', 2, 'brand_kit', jsonb_build_object('identity', jsonb_build_object('name', 'Dijla')),
    'pages', jsonb_build_array(p_word), 'template', jsonb_build_object('direction_id', p_look, 'version', 1))
$$;
CREATE FUNCTION pg_temp.rev() RETURNS bigint LANGUAGE sql AS $$
  SELECT store_config_sync_rev FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'
$$;
CREATE FUNCTION pg_temp.live() RETURNS jsonb LANGUAGE sql AS $$
  SELECT store_config_v2 FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'
$$;
CREATE FUNCTION pg_temp.draft() RETURNS jsonb LANGUAGE sql AS $$
  SELECT store_config_v2_draft FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000a'
$$;
CREATE FUNCTION pg_temp.kept() RETURNS public.store_looks LANGUAGE sql AS $$
  SELECT * FROM public.store_looks WHERE tenant_id = '10000000-0000-4000-8000-00000000000a'
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('30000000-0000-4000-8000-000000000001', 'owner@example.com', '{"full_name": "Owner"}');
INSERT INTO public.tenants (id, store_config_v2, store_config_v2_draft, config_version) VALUES
  ('10000000-0000-4000-8000-00000000000a', pg_temp.store('souq', 'live words'), pg_temp.store('souq', 'unpublished words'), 2),
  ('10000000-0000-4000-8000-00000000000b', pg_temp.store('souq', 'other shop'), NULL, 2);
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000a', false);

-- The shop tries a look on: nothing of the store changes.
INSERT INTO public.store_looks (tenant_id, tried_look, tried_config, tried_at)
VALUES ('10000000-0000-4000-8000-00000000000a', 'boutique', pg_temp.store('boutique', 'live words'), now());
SELECT pg_temp.check(pg_temp.live() = pg_temp.store('souq', 'live words') AND pg_temp.rev() = 0, 'trying a look on touches nothing');

-- A look made from a copy that is behind is refused, and nothing is written.
DO $$
BEGIN
  PERFORM public.change_store_look('10000000-0000-4000-8000-00000000000a', pg_temp.store('boutique', 'x'), NULL, 7);
  RAISE EXCEPTION 'FAIL a stale change went through';
EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
END $$;
SELECT pg_temp.check((pg_temp.kept()).changed_at IS NULL AND pg_temp.live() = pg_temp.store('souq', 'live words'), 'a refused change leaves everything as it was');

-- The look goes live; what was unpublished stays unpublished, in the new look.
SELECT pg_temp.check(
  public.change_store_look('10000000-0000-4000-8000-00000000000a', pg_temp.store('boutique', 'live words'),
    pg_temp.store('boutique', 'unpublished words'), 0, '  Before the change: Souq ') = pg_temp.rev(),
  'the answer is the revision the store is at now');
SELECT pg_temp.check(pg_temp.live() = pg_temp.store('boutique', 'live words'), 'the live store wears the new look');
SELECT pg_temp.check(pg_temp.draft() = pg_temp.store('boutique', 'unpublished words'), 'the unpublished edits stay a draft, in the new look');
SELECT pg_temp.check((pg_temp.kept()).previous_live = pg_temp.store('souq', 'live words')
  AND (pg_temp.kept()).previous_draft = pg_temp.store('souq', 'unpublished words')
  AND (pg_temp.kept()).changed_at IS NOT NULL, 'the live store and the draft it had are kept whole');
SELECT pg_temp.check((pg_temp.kept()).tried_look IS NULL AND (pg_temp.kept()).tried_config IS NULL AND (pg_temp.kept()).tried_at IS NULL,
  'the look tried on is cleared');
SELECT pg_temp.check(
  (SELECT array_agg(v.config->'template'->>'direction_id' || ':' || coalesce(v.label, '-') || ':' || v.is_named || ':' || v.author_name ORDER BY v.created_at DESC)
     FROM public.store_config_versions v WHERE v.tenant_id = '10000000-0000-4000-8000-00000000000a')
  = ARRAY['boutique:-:false:Owner', 'souq:Before the change: Souq:true:Owner'],
  'the version history has the old look by name, right under the new one');

-- Going back is the same step the other way, so the look left is kept too.
-- Asked the way the app asks: as the signed-in admin, who may not touch the tables.
SELECT (pg_temp.kept()).previous_live AS live, (pg_temp.kept()).previous_draft AS draft, pg_temp.rev() AS rev \gset
BEGIN;
SET LOCAL ROLE authenticated;
SELECT public.change_store_look('10000000-0000-4000-8000-00000000000a', :'live', :'draft', :rev);
COMMIT;
SELECT pg_temp.check(pg_temp.live() = pg_temp.store('souq', 'live words') AND pg_temp.draft() = pg_temp.store('souq', 'unpublished words'),
  'back in the old look, unpublished edits and all');
SELECT pg_temp.check((pg_temp.kept()).previous_live = pg_temp.store('boutique', 'live words'), 'and forth again is possible');

-- Edit first: the live store stays, the look waits in the draft.
SELECT public.change_store_look('10000000-0000-4000-8000-00000000000a', NULL, pg_temp.store('menu', 'unpublished words'), pg_temp.rev());
SELECT pg_temp.check(pg_temp.live() = pg_temp.store('souq', 'live words') AND pg_temp.draft() = pg_temp.store('menu', 'unpublished words'),
  'a look to edit first leaves the live store alone');
-- Another one instead: what the shop had before the first stays the way back.
SELECT public.change_store_look('10000000-0000-4000-8000-00000000000a', NULL, pg_temp.store('gifts', 'unpublished words'), pg_temp.rev(), NULL, true);
SELECT pg_temp.check(pg_temp.draft() = pg_temp.store('gifts', 'unpublished words')
  AND (pg_temp.kept()).previous_draft = pg_temp.store('souq', 'unpublished words'), 'the draft it had before the looks it never wore is still kept');
-- And out of it: no draft at all is a draft too.
SELECT public.change_store_look('10000000-0000-4000-8000-00000000000a', NULL, NULL, pg_temp.rev());
SELECT pg_temp.check(pg_temp.draft() IS NULL AND (pg_temp.kept()).previous_draft = pg_temp.store('gifts', 'unpublished words'),
  'a draft that goes is kept as well');
SELECT pg_temp.check(
  (SELECT count(*) FROM public.store_config_versions WHERE tenant_id = '10000000-0000-4000-8000-00000000000a') = 4,
  'only a live change writes versions');

-- The first change of a shop keeps what it had, whatever it was asked.
SELECT set_config('test.admin_of', '10000000-0000-4000-8000-00000000000b', false);
SELECT public.change_store_look('10000000-0000-4000-8000-00000000000b', NULL, pg_temp.store('menu', 'other shop'), 0, NULL, true);
SELECT pg_temp.check((SELECT previous_live = pg_temp.store('souq', 'other shop') AND previous_draft IS NULL
  FROM public.store_looks WHERE tenant_id = '10000000-0000-4000-8000-00000000000b'), 'there is always a way back');

-- A draft that could never go live is refused.
DO $$
BEGIN
  PERFORM public.change_store_look('10000000-0000-4000-8000-00000000000b', NULL, '{"schema_version": 1}', 1);
  RAISE EXCEPTION 'FAIL a broken draft was saved';
EXCEPTION WHEN invalid_parameter_value THEN NULL;
END $$;

-- Another shop's admin cannot change this one, and nobody reads the table but the server.
DO $$
BEGIN
  PERFORM public.change_store_look('10000000-0000-4000-8000-00000000000a', NULL, NULL, pg_temp.rev());
  RAISE EXCEPTION 'FAIL another shop''s admin changed the look';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SELECT pg_temp.check(
  NOT has_table_privilege('authenticated', 'public.store_looks', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.store_looks', 'SELECT')
  AND has_table_privilege('service_role', 'public.store_looks', 'SELECT, INSERT, UPDATE'),
  'only the server reads and writes the kept looks');
SELECT pg_temp.check(
  has_function_privilege('authenticated', 'public.change_store_look(uuid, jsonb, jsonb, bigint, text, boolean)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.change_store_look(uuid, jsonb, jsonb, bigint, text, boolean)', 'EXECUTE'),
  'only a signed-in member can ask');
