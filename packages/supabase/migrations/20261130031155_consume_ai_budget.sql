-- Round 4, Input N-01 and N-02 (security audit, 30 Nov 2026): one atomic
-- spend from a paid AI provider's platform day, with a share for each store
-- and a part of the day held back from stores that have never paid.
--
-- consume_gemini_budget (20261129211530) capped the platform's Gemini day and
-- each store's fifth of it, but any store counted the same whether it had
-- ever paid or not: about five free signups a day older could use up every
-- store's reads (N-02). The two Claude routes (ai/store-copy and
-- ai/product-copy) had no platform day at all (N-01).
--
-- consume_ai_budget is that function made general:
--   _budget names the provider's counters: 'gemini' keeps the rows the live
--   function uses ('gemini-platform', 'gemini-store:<tenant>'), so the day in
--   progress carries over when the app moves to this function; 'anthropic'
--   is the Claude routes' day.
--   A store that has never paid (no subscription month charged, the rule
--   paid_plan_months uses, and not the house's own internal store) spends
--   from its own share (_never_paid_store_cap) and from one counter all such
--   stores share (_never_paid_cap, '<budget>-never-paid'). What that counter
--   caps can never be spent by them, so paying stores always keep the rest
--   of the platform's day.
--   half_crossed is true for exactly the one spend that takes the platform's
--   counter to half its cap, so the app warns once a window.
--
-- The windows are consume_rate_limit's: a fixed window that opens at the
-- first spend after the last one closed. The never-paid counter follows the
-- platform's window rather than opening its own, so inside any one platform
-- day the stores that never paid together spend at most _never_paid_cap
-- (two windows of their own could otherwise overlap one platform day).
--
-- Fails closed in the app: an error or an unreadable answer refuses the call.
-- Server-side only: the strict service-role check and EXECUTE for
-- service_role alone.
--
-- Additive: a new function only. consume_gemini_budget stays for the code
-- deployed today; both take the platform's row first and the store's last, so
-- the two can run side by side during the deploy without a deadlock.

CREATE OR REPLACE FUNCTION public.consume_ai_budget(
  _budget text,
  _tenant uuid,
  _store_cap integer,
  _never_paid_store_cap integer,
  _never_paid_cap integer,
  _platform_cap integer,
  _window_seconds integer
)
RETURNS TABLE (allowed boolean, refused text, reset_at timestamptz, never_paid boolean, half_crossed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _platform_key text;
  _pool_key text;
  _store_key text;
  _window interval;
  _never_paid boolean;
  _share integer;
  _half integer;
  _platform_count integer;
  _platform_start timestamptz;
  _pool_count integer;
  _pool_start timestamptz;
  _store_count integer;
  _store_start timestamptz;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'consume_ai_budget is for the server only' USING ERRCODE = '42501';
  END IF;
  IF _budget IS NULL OR _budget NOT IN ('gemini', 'anthropic')
     OR _tenant IS NULL OR _window_seconds IS NULL OR _window_seconds < 1
     OR _store_cap IS NULL OR _store_cap < 0
     OR _never_paid_store_cap IS NULL OR _never_paid_store_cap < 0
     OR _never_paid_cap IS NULL OR _never_paid_cap < 0
     OR _platform_cap IS NULL OR _platform_cap < 0 THEN
    RAISE EXCEPTION 'consume_ai_budget needs a known budget, a tenant, four caps of 0 or more and a window of at least one second'
      USING ERRCODE = '22023';
  END IF;

  _platform_key := _budget || '-platform';
  _pool_key := _budget || '-never-paid';
  _store_key := _budget || '-store:' || _tenant::text;
  _window := make_interval(secs => _window_seconds);
  -- Half the cap, rounded up: the spend that reaches it crosses half.
  _half := (_platform_cap + 1) / 2;

  _never_paid := NOT EXISTS (
      SELECT 1
        FROM wallet_transactions w
       WHERE w.tenant_id = _tenant
         AND w.type = 'charge'
         AND w.reference_id LIKE 'subscription:%'
         AND w.amount_iqd < 0)
    AND NOT EXISTS (SELECT 1 FROM tenants t WHERE t.id = _tenant AND t.plan = 'internal');
  _share := CASE WHEN _never_paid THEN _never_paid_store_cap ELSE _store_cap END;

  -- Lock the platform's row, then (for a store that never paid) the shared
  -- never-paid row, then the store's, making each when it is missing. Every
  -- caller takes them in this order, so two calls can wait on each other but
  -- never deadlock. The update writes the count back unchanged: it only
  -- takes the lock, nothing is spent yet.
  INSERT INTO api_rate_limits AS l (bucket_key, window_start, request_count)
  VALUES (_platform_key, now(), 0)
  ON CONFLICT (bucket_key) DO UPDATE SET request_count = l.request_count
  RETURNING l.request_count, l.window_start INTO _platform_count, _platform_start;

  IF _never_paid THEN
    INSERT INTO api_rate_limits AS l (bucket_key, window_start, request_count)
    VALUES (_pool_key, now(), 0)
    ON CONFLICT (bucket_key) DO UPDATE SET request_count = l.request_count
    RETURNING l.request_count, l.window_start INTO _pool_count, _pool_start;
  END IF;

  INSERT INTO api_rate_limits AS l (bucket_key, window_start, request_count)
  VALUES (_store_key, now(), 0)
  ON CONFLICT (bucket_key) DO UPDATE SET request_count = l.request_count
  RETURNING l.request_count, l.window_start INTO _store_count, _store_start;

  -- A window that is over starts again with this call, as in
  -- consume_rate_limit. The never-paid counter counts the platform's window:
  -- it starts again whenever that window is not the one it counted.
  IF _platform_start < now() - _window THEN
    _platform_count := 0;
    _platform_start := now();
  END IF;
  IF _never_paid AND _pool_start IS DISTINCT FROM _platform_start THEN
    _pool_count := 0;
    _pool_start := _platform_start;
  END IF;
  IF _store_start < now() - _window THEN
    _store_count := 0;
    _store_start := now();
  END IF;

  -- Refused: no counter moves. The store's own share is named first, then
  -- the part of the day stores that never paid share, then the platform.
  IF _store_count >= _share THEN
    RETURN QUERY SELECT false, 'store'::text, _store_start + _window, _never_paid, false;
    RETURN;
  END IF;
  IF _never_paid AND _pool_count >= _never_paid_cap THEN
    RETURN QUERY SELECT false, 'never_paid'::text, _platform_start + _window, _never_paid, false;
    RETURN;
  END IF;
  IF _platform_count >= _platform_cap THEN
    RETURN QUERY SELECT false, 'platform'::text, _platform_start + _window, _never_paid, false;
    RETURN;
  END IF;

  UPDATE api_rate_limits
     SET request_count = _platform_count + 1, window_start = _platform_start
   WHERE bucket_key = _platform_key;
  IF _never_paid THEN
    UPDATE api_rate_limits
       SET request_count = _pool_count + 1, window_start = _pool_start
     WHERE bucket_key = _pool_key;
  END IF;
  UPDATE api_rate_limits
     SET request_count = _store_count + 1, window_start = _store_start
   WHERE bucket_key = _store_key;

  RETURN QUERY SELECT true, NULL::text, _store_start + _window, _never_paid,
    (_platform_count < _half AND _platform_count + 1 >= _half);
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_ai_budget(text, uuid, integer, integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_budget(text, uuid, integer, integer, integer, integer, integer) TO service_role;

COMMENT ON FUNCTION public.consume_ai_budget(text, uuid, integer, integer, integer, integer, integer) IS
  'Spends one paid AI call (gemini or anthropic) from the platform''s day, the part of it stores that never paid share, and the store''s share, in one step and only when all allow. Server-side only. See audit round 4 N-01, N-02.';
