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
  -- A and C together twice; once with a bad quantity, which reads as 1, and
  -- once with C as two option lines (2 pieces of C in one order).
  ('00000000-0000-0000-0000-0000000000a1', '07703333333', 'in_transit', jsonb_build_array(pg_temp.line('A', 20000, '{"quantity": "2"}'), pg_temp.line('C', 9000), pg_temp.line('C', 9000, '{"variant_id": "x"}')), now() - interval '3 days'),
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

-- Two option lines of one product in one order are 2 pieces.
DO $$
DECLARE j jsonb;
BEGIN
  PERFORM set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', true);
  SET LOCAL ROLE authenticated;
  j := public.offer_insights('00000000-0000-0000-0000-0000000000a1');
  PERFORM pg_temp.check(j->'quantity' @> '[{"product_id": "cccccccc-0000-0000-0000-000000000003", "orders": 2, "multi": 1}]'::jsonb,
                        'quantity: C as two lines in one order took 2+: ' || (j->'quantity')::text);
  RESET ROLE;
END $$;

-- save_quantity_ladder: a quantity offer is saved only after the same cost
-- check as every offer: no cost on file is refused, a piece below cost only
-- with the member's yes. For a member who may not see cost the cost is rounded
-- up to a coarse step first, so trying prices does not find it (B-09).
INSERT INTO public.products (id, tenant_id, cost) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 10000),
  ('bbbbbbbb-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 0),
  ('cccccccc-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 5000);
INSERT INTO public.product_variants (product_id, cost, is_enabled) VALUES
  ('cccccccc-0000-0000-0000-000000000003', 8000, true),
  ('cccccccc-0000-0000-0000-000000000003', 20000, false);
INSERT INTO public.product_tiered_pricing (product_id, tenant_id, min_quantity, max_quantity, price) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 2, NULL, 30000);

CREATE FUNCTION pg_temp.save(p text, r jsonb, yes boolean DEFAULT false) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.save_quantity_ladder(p::uuid, r, yes);
  RETURN 'saved';
EXCEPTION WHEN raise_exception OR insufficient_privilege OR invalid_parameter_value THEN
  RETURN SQLERRM;
END $$;

DO $$
BEGIN
  PERFORM set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', true);
  PERFORM set_config('test.can_edit', 'yes', true);
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[{"min_quantity":1,"max_quantity":1,"price":15000},{"min_quantity":2,"max_quantity":null,"price":12000}]') = 'saved', 'ladder above cost saves');
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[{"min_quantity":2,"max_quantity":null,"price":9999}]') = 'offer_below_cost', 'below cost needs a yes');
  PERFORM pg_temp.check(pg_temp.save('bbbbbbbb-0000-0000-0000-000000000002', '[{"min_quantity":2,"max_quantity":null,"price":9000}]', true) = 'offer_cost_missing', 'a cost of 0 is not on file, even with a yes');
  -- The highest cost among the options on sale counts; a switched-off option does not.
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":7000}]') = 'offer_below_cost', 'an option costs more than the product');
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":7000}]', true) = 'saved', 'below cost saves with a yes');
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":9000}]') = 'saved', 'a switched-off option does not count');
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[{"min_quantity":2,"max_quantity":1,"price":12000}]') = 'ladder_rows_invalid', 'a top below the start is refused');
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[{"min_quantity":2,"price":12000.5}]') = 'ladder_rows_invalid', 'whole dinars only');
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[{"min_quantity":2,"max_quantity":null,"price":0}]', true) = 'ladder_rows_invalid', 'a step never sells a piece free, even with a yes');
  -- Removing the ladder needs no cost; a one-piece row alone is not a ladder.
  PERFORM pg_temp.check(pg_temp.save('bbbbbbbb-0000-0000-0000-000000000002', '[{"min_quantity":1,"max_quantity":null,"price":9000}]') = 'saved', 'no ladder, no cost check');
  RESET ROLE;
END $$;
DO $$
DECLARE v numeric[];
BEGIN
  PERFORM set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', true);
  PERFORM set_config('test.can_edit', 'yes', true);
  PERFORM set_config('test.sees_cost', 'no', true);
  SET LOCAL ROLE authenticated;
  -- Costs 8,000: the refusals stop at 10,000, not at the cost.
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":8000}]') = 'offer_below_cost', 'the cost itself is not told apart');
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":9999}]') = 'offer_below_cost', 'nor is a price above it');
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":10000}]') = 'saved', 'the step itself saves');
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":9000}]', true) = 'saved', 'a yes still saves');
  RESET ROLE;
  SELECT array_agg(public.cost_for_loss_check('00000000-0000-0000-0000-0000000000a1', c) ORDER BY n) INTO v
    FROM unnest(ARRAY[0, 1, 999, 1000, 1001, 1500, 7100, 23500, 250000]::numeric[]) WITH ORDINALITY x(c, n);
  PERFORM pg_temp.check(v = '{0,1,1000,1000,1500,1500,10000,30000,300000}', 'the steps: ' || v::text);
  SET LOCAL ROLE service_role;
  PERFORM set_config('test.role', 'service_role', true);
  PERFORM pg_temp.check(public.cost_for_loss_check('00000000-0000-0000-0000-0000000000a1', 8000) = 8000, 'our server compares with the real cost');
  -- With our server's rights the ladder is held against the real cost: 9,000
  -- is above 8,000 and saves with no yes, 7,999 does not.
  PERFORM public.save_quantity_ladder('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":9000}]');
  PERFORM pg_temp.check(pg_temp.save('cccccccc-0000-0000-0000-000000000003', '[{"min_quantity":2,"max_quantity":null,"price":7999}]') = 'offer_below_cost', 'our server is still held to the cost');
  PERFORM set_config('test.role', '', true);
  RESET ROLE;
END $$;
SELECT pg_temp.check((SELECT array_agg(price ORDER BY min_quantity) FROM public.product_tiered_pricing WHERE product_id = 'aaaaaaaa-0000-0000-0000-000000000001') = '{15000,12000}', 'the saved ladder replaced the old rows');
SELECT pg_temp.check((SELECT bool_and(tenant_id = '00000000-0000-0000-0000-0000000000a1') FROM public.product_tiered_pricing), 'rows carry the product''s shop');

DO $$
BEGIN
  PERFORM set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', true);
  PERFORM set_config('test.can_edit', 'no', true);
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[]') = 'forbidden', 'saving a ladder needs products.edit');
  PERFORM set_config('test.member_of', '00000000-0000-0000-0000-0000000000b2', true);
  PERFORM set_config('test.can_edit', 'yes', true);
  PERFORM pg_temp.check(pg_temp.save('aaaaaaaa-0000-0000-0000-000000000001', '[]') = 'forbidden', 'another shop cannot touch this product');
  RESET ROLE;
END $$;
SELECT pg_temp.check((SELECT count(*) FROM public.product_tiered_pricing WHERE product_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 2, 'refused saves wrote nothing');
