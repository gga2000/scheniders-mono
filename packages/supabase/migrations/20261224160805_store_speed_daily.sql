-- store_speed_daily: how fast store pages are on shoppers' real phones.
--
-- Counts only: per day, page kind, phone kind and measure, how many page loads
-- landed in each time step. No visitor, address, link or store is kept, so
-- nothing here can be tied to a person. A page load adds to a handful of
-- counters instead of adding rows, which keeps the table to a few hundred rows
-- a day however many shoppers come.
--
-- Written by record_store_speed (the storefront's /api/speed route) and read
-- by staff tooling, both with the service role. No policies: no browser reads it.

CREATE TABLE IF NOT EXISTS public.store_speed_daily (
  day date NOT NULL,
  page text NOT NULL CHECK (page IN ('home', 'product', 'cart', 'checkout', 'other')),
  phone text NOT NULL CHECK (phone IN ('android', 'ios', 'other')),
  -- first_view: something shows; main_view: the biggest thing shows;
  -- ready: the page answers taps; early_tap: 1 when the shopper tapped before that, else 0.
  measure text NOT NULL CHECK (measure IN ('first_view', 'main_view', 'ready', 'early_tap')),
  -- Upper end of the time step in milliseconds (early_tap: 0 or 1).
  step integer NOT NULL CHECK (step >= 0),
  loads integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page, phone, measure, step)
);

ALTER TABLE public.store_speed_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_speed_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.store_speed_daily TO service_role;

-- One round trip: spends the address window, then counts. `_steps` is
-- {"first_view": 1400, "ready": 3200, "early_tap": 0}. Counters are always taken
-- in the same order, so two shoppers at once cannot deadlock.
CREATE OR REPLACE FUNCTION public.record_store_speed(
  _page text,
  _phone text,
  _steps jsonb,
  _ip_key text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _allowed boolean;
BEGIN
  IF _ip_key IS NOT NULL THEN
    SELECT r.allowed INTO _allowed FROM public.consume_rate_limit(_ip_key, 60, 60) r;
    IF NOT _allowed THEN
      RETURN 'limited';
    END IF;
  END IF;

  INSERT INTO public.store_speed_daily AS d (day, page, phone, measure, step, loads)
  SELECT (now() AT TIME ZONE 'Asia/Baghdad')::date, _page, _phone, s.key, s.value::integer, 1
  FROM jsonb_each_text(_steps) s
  ORDER BY s.key
  ON CONFLICT (day, page, phone, measure, step) DO UPDATE SET loads = d.loads + 1;

  RETURN 'recorded';
END;
$$;

REVOKE ALL ON FUNCTION public.record_store_speed(text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_speed(text, text, jsonb, text) TO service_role;

SELECT cron.unschedule('prune-store-speed')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'prune-store-speed');
SELECT cron.schedule('prune-store-speed', '27 1 * * 0',
                     $$DELETE FROM public.store_speed_daily WHERE day < current_date - 180$$);
