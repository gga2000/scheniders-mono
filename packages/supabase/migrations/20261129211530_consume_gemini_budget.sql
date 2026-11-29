-- C-02 (security audit, 29 Nov 2026): one atomic spend from the platform's
-- daily Gemini budget and from the store's share of it.
--
-- The app spent the two units with two consume_rate_limit calls, the store's
-- and then the platform's. consume_rate_limit counts a refused hit too, so on
-- a day the platform's budget ran out every refused read still took one of
-- the store's units, though Google was never asked. This function decides
-- both counters under one lock and spends from them only when both allow.
--
-- It uses the rows consume_rate_limit uses (public.api_rate_limits, keys
-- 'gemini-platform' and 'gemini-store:<tenant>') and the same window: a fixed
-- window that opens at the first spend after the last one closed, and is over
-- once window_start is more than _window_seconds ago. The cleanup that prunes
-- old rows keeps working unchanged.
--
-- Additive: a new function only. consume_rate_limit and every caller of it
-- stay as they are.

CREATE OR REPLACE FUNCTION public.consume_gemini_budget(
  _tenant uuid,
  _store_cap integer,
  _platform_cap integer,
  _window_seconds integer
)
RETURNS TABLE (allowed boolean, refused text, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _platform_key constant text := 'gemini-platform';
  _store_key text;
  _window interval;
  _platform_count integer;
  _platform_start timestamptz;
  _store_count integer;
  _store_start timestamptz;
BEGIN
  IF _tenant IS NULL OR _store_cap IS NULL OR _platform_cap IS NULL OR _window_seconds IS NULL
     OR _store_cap < 0 OR _platform_cap < 0 OR _window_seconds < 1 THEN
    RAISE EXCEPTION 'consume_gemini_budget needs a tenant, two caps of 0 or more and a window of at least one second'
      USING ERRCODE = '22023';
  END IF;
  _store_key := 'gemini-store:' || _tenant::text;
  _window := make_interval(secs => _window_seconds);

  -- Lock the platform's row, then the store's, making either when it is
  -- missing. Every caller takes the two locks in this order, so two reads can
  -- wait on each other but never deadlock. The update writes the count back
  -- unchanged: it only takes the lock, nothing is spent yet.
  INSERT INTO api_rate_limits AS l (bucket_key, window_start, request_count)
  VALUES (_platform_key, now(), 0)
  ON CONFLICT (bucket_key) DO UPDATE SET request_count = l.request_count
  RETURNING l.request_count, l.window_start INTO _platform_count, _platform_start;

  INSERT INTO api_rate_limits AS l (bucket_key, window_start, request_count)
  VALUES (_store_key, now(), 0)
  ON CONFLICT (bucket_key) DO UPDATE SET request_count = l.request_count
  RETURNING l.request_count, l.window_start INTO _store_count, _store_start;

  -- A window that is over starts again with this read, as in
  -- consume_rate_limit.
  IF _platform_start < now() - _window THEN
    _platform_count := 0;
    _platform_start := now();
  END IF;
  IF _store_start < now() - _window THEN
    _store_count := 0;
    _store_start := now();
  END IF;

  -- Refused: neither counter moves. The store's own share is named first
  -- when both are used up.
  IF _store_count >= _store_cap THEN
    RETURN QUERY SELECT false, 'store'::text, _store_start + _window;
    RETURN;
  END IF;
  IF _platform_count >= _platform_cap THEN
    RETURN QUERY SELECT false, 'platform'::text, _platform_start + _window;
    RETURN;
  END IF;

  UPDATE api_rate_limits
     SET request_count = _platform_count + 1, window_start = _platform_start
   WHERE bucket_key = _platform_key;
  UPDATE api_rate_limits
     SET request_count = _store_count + 1, window_start = _store_start
   WHERE bucket_key = _store_key;

  RETURN QUERY SELECT true, NULL::text, _store_start + _window;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_gemini_budget(uuid, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_gemini_budget(uuid, integer, integer, integer) TO service_role;

COMMENT ON FUNCTION public.consume_gemini_budget(uuid, integer, integer, integer) IS
  'Spends one paid Gemini read from the platform''s day and the store''s share in one step, only when both allow. Server-side only. See audit C-02.';
