-- storefront_block_days: how far down each store page shoppers get, and what
-- they tap ("where shoppers stop" in the store editor).
--
-- Counts only: per shop, day, page and block, how many visits reached the
-- block and how many tapped something in it. The row with an empty block_id is
-- the page itself, its reached is the number of visits. No visitor, address or
-- link is kept. A visit adds to one counter per block instead of adding rows,
-- so a page costs one row per block a day however many shoppers come.
--
-- Written by record_storefront_blocks (the storefront's /api/blocks route,
-- service role) and read by the shop's own members through
-- storefront_block_numbers.

CREATE TABLE IF NOT EXISTS public.storefront_block_days (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  day date NOT NULL,
  page text NOT NULL CHECK (length(page) BETWEEN 1 AND 128),
  block_id text NOT NULL CHECK (length(block_id) <= 64),
  reached integer NOT NULL DEFAULT 0,
  tapped integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, page, day, block_id)
) WITH (fillfactor = 70);

ALTER TABLE public.storefront_block_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.storefront_block_days FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.storefront_block_days TO authenticated, service_role;

DROP POLICY IF EXISTS "tenant_isolation_select" ON public.storefront_block_days;
CREATE POLICY "tenant_isolation_select" ON public.storefront_block_days
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

-- One round trip for what a visit adds. A visit may report more than once (the
-- shopper leaves the tab and comes back), each time only what is new; _visit is
-- true the first time. Counters are always taken in the same order, so two
-- shoppers at once cannot deadlock.
--
-- The names come from the browser, so a shop gets at most 1,000 counters a
-- day: a script inventing block names cannot grow the table past that, and
-- blocks already counted that day keep counting.
CREATE OR REPLACE FUNCTION public.record_storefront_blocks(
  _tenant_id uuid,
  _page text,
  _visit boolean,
  _reached text[],
  _tapped text[],
  _visitor_limit_key text,
  _ip_key text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _allowed boolean;
  _today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
  _room integer;
BEGIN
  IF _ip_key IS NOT NULL THEN
    SELECT r.allowed INTO _allowed FROM public.consume_rate_limit(_ip_key, 600, 60) r;
    IF NOT _allowed THEN
      RETURN 'limited';
    END IF;
  END IF;
  SELECT r.allowed INTO _allowed FROM public.consume_rate_limit(_visitor_limit_key, 60, 60) r;
  IF NOT _allowed THEN
    RETURN 'limited';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tenants t
    WHERE t.id = _tenant_id AND t.status IN ('active', 'trial')
  ) THEN
    RETURN 'not_live';
  END IF;

  SELECT 1000 - count(*) INTO _room
  FROM public.storefront_block_days d
  WHERE d.tenant_id = _tenant_id AND d.day = _today;

  INSERT INTO public.storefront_block_days AS d (tenant_id, day, page, block_id, reached, tapped)
  SELECT _tenant_id, _today, _page, n.block_id, n.reached, n.tapped
  FROM (
    SELECT u.block_id, max(u.reached) AS reached, max(u.tapped) AS tapped
    FROM (
      SELECT '' AS block_id, 1 AS reached, 0 AS tapped WHERE _visit
      UNION ALL SELECT r, 1, 0 FROM unnest(_reached) r WHERE r <> ''
      UNION ALL SELECT t, 0, 1 FROM unnest(_tapped) t WHERE t <> ''
    ) u
    GROUP BY u.block_id
  ) n
  WHERE _room >= cardinality(_reached) + cardinality(_tapped) + 1
     OR EXISTS (
       SELECT 1 FROM public.storefront_block_days k
       WHERE k.tenant_id = _tenant_id AND k.page = _page AND k.day = _today AND k.block_id = n.block_id
     )
  ORDER BY n.block_id
  ON CONFLICT (tenant_id, page, day, block_id)
  DO UPDATE SET reached = d.reached + excluded.reached, tapped = d.tapped + excluded.tapped;

  RETURN 'recorded';
END;
$$;

REVOKE ALL ON FUNCTION public.record_storefront_blocks(uuid, text, boolean, text[], text[], text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_storefront_blocks(uuid, text, boolean, text[], text[], text, text) TO service_role;

-- One page's numbers over the last _days days, today included. Runs as the
-- caller, so the table's own policy decides which shop's rows are seen.
CREATE OR REPLACE FUNCTION public.storefront_block_numbers(_tenant_id uuid, _page text, _days integer)
RETURNS TABLE (block_id text, reached bigint, tapped bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT d.block_id, sum(d.reached), sum(d.tapped)
  FROM public.storefront_block_days d
  WHERE d.tenant_id = _tenant_id
    AND d.page = _page
    AND d.day > (now() AT TIME ZONE 'Asia/Baghdad')::date - least(greatest(_days, 1), 30)
  GROUP BY d.block_id
$$;

REVOKE ALL ON FUNCTION public.storefront_block_numbers(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.storefront_block_numbers(uuid, text, integer) TO authenticated, service_role;

SELECT cron.unschedule('prune-storefront-blocks')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'prune-storefront-blocks');
SELECT cron.schedule('prune-storefront-blocks', '37 1 * * *',
                     $$DELETE FROM public.storefront_block_days WHERE day < current_date - 35$$);
