-- record_store_speed: two loads share counters, a flood stops counting, bad
-- names are refused, and only the service role may write or read.
DO $$
DECLARE
  _n integer;
BEGIN
  -- As the storefront's server calls it.
  SET LOCAL ROLE service_role;
  PERFORM public.record_store_speed('product', 'android', '{"ready": 3200, "first_view": 1400, "early_tap": 0}', 'a');
  PERFORM public.record_store_speed('product', 'android', '{"ready": 3200, "first_view": 1500, "early_tap": 1}', 'a');
  SELECT loads INTO _n FROM public.store_speed_daily WHERE measure = 'ready' AND step = 3200;
  ASSERT _n = 2, 'the same step is one counter';
  SELECT count(*) INTO _n FROM public.store_speed_daily;
  ASSERT _n = 5, 'five counters for two loads';

  FOR i IN 1..100 LOOP
    PERFORM public.record_store_speed('home', 'ios', '{"ready": 1000}', 'flood');
  END LOOP;
  SELECT loads INTO _n FROM public.store_speed_daily WHERE page = 'home';
  ASSERT _n = 60, 'one address counts at most 60 a minute';

  BEGIN
    PERFORM public.record_store_speed('admin', 'android', '{"ready": 1000}');
    RAISE EXCEPTION 'an unknown page was counted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  RESET ROLE;
  ASSERT (SELECT count(*) FROM cron.job WHERE jobname = 'prune-store-speed') = 1, 'old days are cleaned up';

  FOR _n IN 1..2 LOOP
    ASSERT NOT has_table_privilege((ARRAY['anon', 'authenticated'])[_n], 'public.store_speed_daily', 'SELECT'), 'browsers cannot read';
    ASSERT NOT has_function_privilege((ARRAY['anon', 'authenticated'])[_n], 'public.record_store_speed(text, text, jsonb, text)', 'EXECUTE'), 'browsers cannot write';
  END LOOP;
  ASSERT has_function_privilege('service_role', 'public.record_store_speed(text, text, jsonb, text)', 'EXECUTE');
END $$;
