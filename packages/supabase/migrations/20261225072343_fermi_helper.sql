-- Fermi's helper (Ali, 24 Dec 2026): the merchant asks about the shop in plain
-- words. Off for every shop until staff add a row in helper_settings.
--   1. plan_limits.monthly_helper_questions: questions a Baghdad month.
--   2. helper_settings: one switch per shop, no row = off.
--   3. helper_questions: one row per question (who, tokens, cost), never the
--      words of the question or the answer.
--   4. helper_status / helper_take_question: the count and every limit in one
--      step, so two people asking together cannot pass it. A shop has a month
--      (its plan) and a day; all shops together have a day in questions, and a
--      day and a month in money.
-- Written and read by the server only (service_role).

ALTER TABLE public.plan_limits
    ADD COLUMN IF NOT EXISTS monthly_helper_questions integer NOT NULL DEFAULT 1000
        CHECK (monthly_helper_questions >= 0);

COMMENT ON COLUMN public.plan_limits.monthly_helper_questions IS
    'Questions a shop may ask Fermi''s helper per Baghdad month. Counted in helper_questions.';

UPDATE public.plan_limits SET monthly_helper_questions = 30 WHERE plan = 'starter';
UPDATE public.plan_limits SET monthly_helper_questions = 300 WHERE plan = 'growth';

CREATE TABLE IF NOT EXISTS public.helper_settings (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    enabled boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.helper_settings IS 'Which shops have Fermi''s helper. No row = off.';

CREATE TABLE IF NOT EXISTS public.helper_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    asked_at timestamptz NOT NULL DEFAULT now(),
    outcome text NOT NULL DEFAULT 'asked' CHECK (outcome IN ('asked', 'answered', 'declined', 'failed')),
    model text,
    tools text[] NOT NULL DEFAULT '{}',
    input_tokens integer NOT NULL DEFAULT 0,
    output_tokens integer NOT NULL DEFAULT 0,
    cache_write_tokens integer NOT NULL DEFAULT 0,
    cache_read_tokens integer NOT NULL DEFAULT 0,
    cost_micro_usd bigint NOT NULL DEFAULT 0
);
COMMENT ON TABLE public.helper_questions IS
    'One row per question to Fermi''s helper: who, when, tokens and cost. Holds no words. A failed one that cost nothing does not count against the shop.';

CREATE INDEX IF NOT EXISTS helper_questions_tenant_asked_idx ON public.helper_questions (tenant_id, asked_at);
CREATE INDEX IF NOT EXISTS helper_questions_asked_idx ON public.helper_questions (asked_at);

ALTER TABLE public.helper_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.helper_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.helper_settings, public.helper_questions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.helper_settings, public.helper_questions TO service_role;

CREATE OR REPLACE FUNCTION public.helper_status(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT jsonb_build_object(
        'on', COALESCE((SELECT hs.enabled FROM public.helper_settings hs WHERE hs.tenant_id = p_tenant_id), false),
        'used', (SELECT count(*) FROM public.helper_questions q
                  WHERE q.tenant_id = p_tenant_id
                    AND q.asked_at >= public.plan_month_start()
                    AND NOT (q.outcome = 'failed' AND q.cost_micro_usd = 0)),
        'limit', COALESCE((SELECT pl.monthly_helper_questions FROM public.plan_limits pl
                            WHERE pl.plan = public.tenant_effective_plan(p_tenant_id)), 0)
    );
$function$;

-- Takes one question for the shop, or says why not: off, limit (the shop's
-- month), day (the shop's day) or paused (all shops together: questions in 24
-- hours, money in 24 hours, money this month). Every question counts towards
-- the day and the money, failed ones too. One without its cost yet (still being
-- answered, or cut off) counts as p_open_micro_usd.
CREATE OR REPLACE FUNCTION public.helper_take_question(
    p_tenant_id uuid,
    p_user_id uuid,
    p_shop_daily integer,
    p_platform_daily integer,
    p_day_micro_usd bigint,
    p_month_micro_usd bigint,
    p_open_micro_usd bigint
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _status jsonb;
    _shop_today integer;
    _asked integer;
    _day_cost numeric;
    _month_cost numeric;
    _id uuid;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('helper_take_question:' || p_tenant_id::text, 0));
    _status := public.helper_status(p_tenant_id);
    IF NOT (_status->>'on')::boolean THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'off');
    END IF;
    IF (_status->>'used')::integer >= (_status->>'limit')::integer THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'limit');
    END IF;

    SELECT count(*) INTO _shop_today
      FROM public.helper_questions
     WHERE tenant_id = p_tenant_id
       AND asked_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
    IF _shop_today >= p_shop_daily THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'day');
    END IF;

    WITH spent AS (
        SELECT q.asked_at,
               CASE WHEN q.outcome = 'asked' THEN GREATEST(q.cost_micro_usd, p_open_micro_usd) ELSE q.cost_micro_usd END AS cost
          FROM public.helper_questions q
         WHERE q.asked_at >= LEAST(public.plan_month_start(), now() - interval '24 hours')
    )
    SELECT count(*) FILTER (WHERE asked_at >= now() - interval '24 hours'),
           COALESCE(sum(cost) FILTER (WHERE asked_at >= now() - interval '24 hours'), 0),
           COALESCE(sum(cost) FILTER (WHERE asked_at >= public.plan_month_start()), 0)
      INTO _asked, _day_cost, _month_cost
      FROM spent;
    IF _asked >= p_platform_daily OR _day_cost >= p_day_micro_usd OR _month_cost >= p_month_micro_usd THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'paused');
    END IF;

    INSERT INTO public.helper_questions (tenant_id, user_id) VALUES (p_tenant_id, p_user_id) RETURNING id INTO _id;
    RETURN jsonb_build_object('ok', true, 'id', _id,
        'used', (_status->>'used')::integer + 1, 'limit', (_status->>'limit')::integer);
END;
$function$;

REVOKE ALL ON FUNCTION public.helper_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.helper_status(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.helper_take_question(uuid, uuid, integer, integer, bigint, bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.helper_take_question(uuid, uuid, integer, integer, bigint, bigint, bigint) TO service_role;
