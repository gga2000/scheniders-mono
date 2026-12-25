-- record_storefront_blocks and storefront_block_numbers: a visit counts once,
-- a flood and invented names stop, a closed shop is not counted, and a member
-- reads only their own shop.
DO $$
DECLARE
  _a uuid := '11111111-1111-4111-8111-111111111111';
  _b uuid := '22222222-2222-4222-8222-222222222222';
  _n integer;
  _t integer;
BEGIN
  -- As the storefront's server calls it.
  SET LOCAL ROLE service_role;
  PERFORM public.record_storefront_blocks(_a, 'home', true, ARRAY['hero', 'story'], ARRAY['hero'], 'v1', 'ip');
  -- The same visit, back on the tab: only what is new.
  PERFORM public.record_storefront_blocks(_a, 'home', false, ARRAY['grid'], ARRAY[]::text[], 'v1', 'ip');
  PERFORM public.record_storefront_blocks(_a, 'home', true, ARRAY['hero', 'hero', ''], ARRAY[]::text[], 'v2', 'ip');
  SELECT reached INTO _n FROM public.storefront_block_numbers(_a, 'home', 7) WHERE block_id = '';
  ASSERT _n = 2, 'two visits';
  SELECT reached, tapped INTO _n, _t FROM public.storefront_block_numbers(_a, 'home', 7) WHERE block_id = 'hero';
  ASSERT _n = 2 AND _t = 1, 'a block counts once a visit, taps beside it';
  SELECT reached INTO _n FROM public.storefront_block_numbers(_a, 'home', 7) WHERE block_id = 'grid';
  ASSERT _n = 1, 'the rest of a visit is added to it';

  ASSERT public.record_storefront_blocks('33333333-3333-4333-8333-333333333333', 'home', true, ARRAY['x'], ARRAY[]::text[], 'v3') = 'not_live';
  ASSERT public.record_storefront_blocks(gen_random_uuid(), 'home', true, ARRAY['x'], ARRAY[]::text[], 'v3') = 'not_live';

  FOR i IN 1..80 LOOP
    PERFORM public.record_storefront_blocks(_b, 'about', true, ARRAY[]::text[], ARRAY[]::text[], 'flood');
  END LOOP;
  SELECT reached INTO _n FROM public.storefront_block_numbers(_b, 'about', 1) WHERE block_id = '';
  ASSERT _n = 60, 'one visitor counts at most 60 a minute';

  -- Invented names fill the day's room, then only known blocks count.
  FOR i IN 1..40 LOOP
    PERFORM public.record_storefront_blocks(_b, 'home', true, ARRAY(SELECT 'junk' || i || '-' || g FROM generate_series(1, 50) g), ARRAY[]::text[], 'junk' || i);
  END LOOP;
  SELECT count(*) INTO _n FROM public.storefront_block_days WHERE tenant_id = _b;
  ASSERT _n <= 1000, 'a day holds at most 1,000 counters a shop';
  SELECT reached INTO _n FROM public.storefront_block_numbers(_b, 'home', 1) WHERE block_id = '';
  ASSERT _n = 40, 'known counters keep counting';

  RESET ROLE;
  INSERT INTO public.storefront_block_days VALUES (_a, current_date - 20, 'home', 'hero', 100, 0);
  SET LOCAL ROLE authenticated;
  SELECT reached INTO _n FROM public.storefront_block_numbers(_a, 'home', 7) WHERE block_id = 'hero';
  ASSERT _n = 2, 'older days stay out of a week';
  SELECT reached INTO _n FROM public.storefront_block_numbers(_a, 'home', 30) WHERE block_id = 'hero';
  ASSERT _n = 102, 'and count in a month';
  SELECT count(*) INTO _n FROM public.storefront_block_numbers(_b, 'home', 30);
  ASSERT _n = 0, 'another shop''s numbers are not shown';
  RESET ROLE;

  ASSERT (SELECT count(*) FROM cron.job WHERE jobname = 'prune-storefront-blocks') = 1, 'old days are cleaned up';
  ASSERT NOT has_table_privilege('anon', 'public.storefront_block_days', 'SELECT'), 'visitors cannot read';
  ASSERT NOT has_table_privilege('authenticated', 'public.storefront_block_days', 'INSERT, UPDATE, DELETE'), 'members cannot write';
  FOR _n IN 1..2 LOOP
    ASSERT NOT has_function_privilege((ARRAY['anon', 'authenticated'])[_n], 'public.record_storefront_blocks(uuid, text, boolean, text[], text[], text, text)', 'EXECUTE'), 'browsers cannot write';
  END LOOP;
  ASSERT NOT has_function_privilege('anon', 'public.storefront_block_numbers(uuid, text, integer)', 'EXECUTE');
END $$;
