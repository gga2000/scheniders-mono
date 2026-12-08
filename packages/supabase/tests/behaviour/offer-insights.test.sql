-- Behaviour test for «فيرمي لاحظ» (offers phase 2), run against the newest
-- definitions in packages/supabase/migrations (see run.sh). Every check raises
-- on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: only real orders count (alive or gone through, not test,
-- deleted, return or replacement), only paid lines no offer added, one
-- customer is one normalized phone, a non-number quantity reads as 1, a
-- member of another shop sees nothing, and «مو هسه» is written by the member
-- who pressed it, only with products.edit. offer_in_dates (the confirm
-- helper's date rule) is open-ended on a missing side, starts inclusive and
-- ends exclusive.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- The trigger that sets dismissed_by comes from the migration itself
-- (offer-insights.migrations).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_offer_suggestion_dismissals_set_by') THEN
    RAISE EXCEPTION 'FAIL trigger from migration missing';
  END IF;
END $$;

INSERT INTO public.tenants VALUES ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2');

-- Products A, B, C.
CREATE FUNCTION pg_temp.line(p text, price int, extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
    SELECT jsonb_build_object('product_id', CASE p WHEN 'A' THEN 'aaaaaaaa-0000-0000-0000-000000000001'
                                                    WHEN 'B' THEN 'bbbbbbbb-0000-0000-0000-000000000002'
                                                    ELSE 'cccccccc-0000-0000-0000-000000000003' END,
                              'price', price, 'quantity', 1) || extra
$$;

INSERT INTO public.orders (tenant_id, phone, status, items, created_at) VALUES
  -- Customer 1 and 2 order A, then B 5 days later (two spellings of one phone).
  ('00000000-0000-0000-0000-0000000000a1', '07701111111',     'completed', jsonb_build_array(pg_temp.line('A', 20000)), now() - interval '20 days'),
  ('00000000-0000-0000-0000-0000000000a1', '+9647701111111',  'delivered', jsonb_build_array(pg_temp.line('B', 15000)), now() - interval '15 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07702222222',     'confirmed', jsonb_build_array(pg_temp.line('A', 20000)), now() - interval '12 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07702222222',     'new',       jsonb_build_array(pg_temp.line('B', 15000)), now() - interval '7 days'),
  -- A and C together twice; once with a bad quantity, which reads as 1.
  ('00000000-0000-0000-0000-0000000000a1', '07703333333', 'in_transit', jsonb_build_array(pg_temp.line('A', 20000, '{"quantity": "2"}'), pg_temp.line('C', 9000)), now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07704444444', 'contacted',  jsonb_build_array(pg_temp.line('A', 20000, '{"quantity": 3}'), pg_temp.line('C', 9000)), now() - interval '2 days'),
  -- None of these count: not real orders, test, deleted, return, replacement.
  ('00000000-0000-0000-0000-0000000000a1', '07705555555', 'pending_checkout', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07705555555', 'rejected',         jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07705555555', 'no_response',      jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07705555555', 'refund_delivered', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07705555555', 'cancelled',        jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days');
INSERT INTO public.orders (tenant_id, phone, status, items, created_at, is_test, deleted_at, is_return, is_replacement) VALUES
  ('00000000-0000-0000-0000-0000000000a1', '07706666666', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days', true, NULL, false, false),
  ('00000000-0000-0000-0000-0000000000a1', '07706666666', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days', false, now(), false, false),
  ('00000000-0000-0000-0000-0000000000a1', '07706666666', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days', false, NULL, true, false),
  ('00000000-0000-0000-0000-0000000000a1', '07706666666', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000)), now() - interval '2 days', false, NULL, false, true);
-- Lines an offer added, or free, are not demand.
INSERT INTO public.orders (tenant_id, phone, status, items, created_at) VALUES
  ('00000000-0000-0000-0000-0000000000a1', '07707777777', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000, '{"offer": {"source": "bump"}}')), now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07708888888', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 15000, '{"added_after_order": "post_purchase_deal"}')), now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000a1', '07709999999', 'completed', jsonb_build_array(pg_temp.line('A', 20000), pg_temp.line('B', 0)), now() - interval '2 days');

SET ROLE authenticated;
SELECT set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', false);

DO $$
DECLARE j jsonb := public.offer_insights('00000000-0000-0000-0000-0000000000a1');
BEGIN
  PERFORM pg_temp.check(j->'later' = '[{"from_id": "aaaaaaaa-0000-0000-0000-000000000001", "to_id": "bbbbbbbb-0000-0000-0000-000000000002", "count": 2}]'::jsonb,
                        'later: 2 customers (one phone in two spellings) A then B: ' || (j->'later')::text);
  PERFORM pg_temp.check(j->'together' @> '[{"from_id": "aaaaaaaa-0000-0000-0000-000000000001", "to_id": "cccccccc-0000-0000-0000-000000000003", "count": 2}]'::jsonb
                        AND jsonb_array_length(j->'together') = 2,
                        'together: only A+C, twice: ' || (j->'together')::text);
  PERFORM pg_temp.check(j->'quantity' @> '[{"product_id": "aaaaaaaa-0000-0000-0000-000000000001", "orders": 7, "multi": 1}]'::jsonb,
                        'quantity: A in 7 real orders (its own lines count beside an offer line), 1 took 2+ (a text quantity reads as 1): ' || (j->'quantity')::text);
END $$;

-- Another shop's member sees nothing of shop A1.
SELECT set_config('test.member_of', '00000000-0000-0000-0000-0000000000b2', false);
DO $$
BEGIN
  PERFORM pg_temp.check(public.offer_insights('00000000-0000-0000-0000-0000000000a1') = '{"later": [], "together": [], "quantity": []}'::jsonb,
                        'another shop sees no insights');
END $$;

-- «مو هسه»: needs products.edit in the shop; dismissed_by is the writer.
SELECT set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', false);
SELECT set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
DO $$
BEGIN
  BEGIN
    INSERT INTO public.offer_suggestion_dismissals (tenant_id, suggestion_key, until)
    VALUES ('00000000-0000-0000-0000-0000000000a1', 'form:a:c', now() + interval '30 days');
    RAISE EXCEPTION 'FAIL a member without products.edit dismissed an idea';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
SELECT set_config('test.can_edit', 'yes', false);
INSERT INTO public.offer_suggestion_dismissals (tenant_id, suggestion_key, until, dismissed_by)
VALUES ('00000000-0000-0000-0000-0000000000a1', 'form:a:c', now() + interval '30 days', '99999999-9999-9999-9999-999999999999');
SELECT set_config('test.uid', '22222222-2222-2222-2222-222222222222', false);
INSERT INTO public.offer_suggestion_dismissals (tenant_id, suggestion_key, until)
VALUES ('00000000-0000-0000-0000-0000000000a1', 'form:a:c', now() + interval '30 days')
ON CONFLICT (tenant_id, suggestion_key) DO UPDATE SET until = excluded.until;
DO $$
BEGIN
  PERFORM pg_temp.check((SELECT dismissed_by FROM public.offer_suggestion_dismissals WHERE suggestion_key = 'form:a:c') = '22222222-2222-2222-2222-222222222222',
                        'dismissed_by is the member who last wrote the row, never a value the client sends');
END $$;
-- A member of another shop can neither read nor write shop A1's ideas.
SELECT set_config('test.member_of', '00000000-0000-0000-0000-0000000000b2', false);
DO $$
BEGIN
  PERFORM pg_temp.check((SELECT count(*) FROM public.offer_suggestion_dismissals) = 0, 'another shop reads no dismissals');
  BEGIN
    INSERT INTO public.offer_suggestion_dismissals (tenant_id, suggestion_key, until)
    VALUES ('00000000-0000-0000-0000-0000000000a1', 'x', now());
    RAISE EXCEPTION 'FAIL another shop wrote a dismissal';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

DO $$
BEGIN
  PERFORM pg_temp.check(public.offer_in_dates(NULL, NULL), 'no dates: always');
  PERFORM pg_temp.check(public.offer_in_dates(now() - interval '1 day', now() + interval '1 day'), 'inside its dates');
  PERFORM pg_temp.check(NOT public.offer_in_dates(now() + interval '1 day', NULL), 'not before its start');
  PERFORM pg_temp.check(NOT public.offer_in_dates(NULL, now() - interval '1 second'), 'not after its end');
  PERFORM pg_temp.check(public.offer_in_dates(now(), NULL), 'starts inclusive');
  PERFORM pg_temp.check(NOT public.offer_in_dates(NULL, now()), 'ends exclusive');
END $$;
