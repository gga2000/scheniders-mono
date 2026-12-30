-- Behaviour test for wholesale, round one. Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: a payment closes the oldest debt first; late = past the
-- agreed day or older than 30 days; a list takes its pieces off the shelf and
-- never more than are free; the same request sent twice is written once; a
-- list can change or be cancelled only before it leaves and before goods come
-- back from it; goods come back at the price of their list, newest first, with
-- their share of its discount, and all of them back is exactly zero; every
-- move can be taken back and put back; a payment stands in one book only; a
-- price written by hand stays with the shop; the stock pages count the pieces
-- as sold; another shop, a member without money rights, a support look and a
-- shop that is not switched on get nothing. At the end 250 random moves are
-- compared with the rules worked out again the slow way.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.eq(p_got anyelement, p_want anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;
CREATE FUNCTION pg_temp.fails(p_sql text, p_state text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> p_state THEN RAISE EXCEPTION 'FAIL %: failed with % (%), want %', p_label, SQLSTATE, SQLERRM, p_state; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: went through', p_label;
END $$;

\set A '00000000-0000-0000-0000-0000000000a1'
\set B '00000000-0000-0000-0000-0000000000b1'
\set WEAVER '10000000-0000-0000-0000-000000000001'
\set IDENTITY '10000000-0000-0000-0000-000000000002'
\set VOLARIS '10000000-0000-0000-0000-000000000003'
\set SHIRT '10000000-0000-0000-0000-000000000004'
\set THEIRS '10000000-0000-0000-0000-000000000009'
\set M '20000000-0000-0000-0000-000000000001'
\set NOOR '40000000-0000-0000-0000-000000000001'
\set ZAHRA '40000000-0000-0000-0000-000000000002'
\set RIGHTS 'system.financials.view,system.financials.edit,products.manage,products.edit'

SELECT set_config('test.member_of', :'A', false), set_config('test.rights', :'RIGHTS', false), set_config('test.user', '90000000-0000-0000-0000-000000000001', false);

-- Short ways to write a test: u(5) is the id of move 5, li() one line of a list.
CREATE FUNCTION pg_temp.u(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('50000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.li(p uuid, q int, price int, v uuid DEFAULT NULL, keep text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('product_id', p, 'variant_id', v, 'qty', q, 'price', price, 'keep', keep) $$;
CREATE FUNCTION pg_temp.list(n int, shop uuid, lines jsonb, more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.wholesale_save_list('00000000-0000-0000-0000-0000000000a1', jsonb_build_object('id', pg_temp.u(n), 'shop_id', shop, 'lines', lines) || more) $$;
CREATE FUNCTION pg_temp.pay(n int, shop uuid, a bigint) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.wholesale_save_payment('00000000-0000-0000-0000-0000000000a1', pg_temp.u(n), shop, a, 'cash') $$;
CREATE FUNCTION pg_temp.back(n int, shop uuid, lines jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.wholesale_save_return('00000000-0000-0000-0000-0000000000a1', pg_temp.u(n), shop, lines) $$;
CREATE FUNCTION pg_temp.void(n int, yes boolean) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.wholesale_void('00000000-0000-0000-0000-0000000000a1', pg_temp.u(n), yes) $$;
CREATE FUNCTION pg_temp.bal(shop uuid) RETURNS bigint LANGUAGE sql AS $$
  SELECT coalesce(sum(b.adds), 0)::bigint FROM public.wholesale_book('00000000-0000-0000-0000-0000000000a1', shop) b $$;
CREATE FUNCTION pg_temp.owed(n int) RETURNS bigint LANGUAGE sql AS $$
  SELECT b.owed FROM public.wholesale_book('00000000-0000-0000-0000-0000000000a1', NULL) b WHERE b.move_id = pg_temp.u(n) $$;
CREATE FUNCTION pg_temp.late(n int) RETURNS boolean LANGUAGE sql AS $$
  SELECT b.late FROM public.wholesale_book('00000000-0000-0000-0000-0000000000a1', NULL) b WHERE b.move_id = pg_temp.u(n) $$;
CREATE FUNCTION pg_temp.stock(p uuid) RETURNS int LANGUAGE sql AS $$
  SELECT coalesce((SELECT stock_quantity FROM public.products WHERE id = p), (SELECT stock_quantity FROM public.product_variants WHERE id = p)) $$;
-- The same move, some days ago.
CREATE FUNCTION pg_temp.ago(n int, days int) RETURNS void LANGUAGE sql AS $$
  UPDATE public.wholesale_moves SET day = public.wholesale_today() - days, due_on = due_on - days WHERE id = pg_temp.u(n) $$;

-- 1. Closed until Fermi opens it ---------------------------------------------------
SELECT pg_temp.fails(format('SELECT public.wholesale_home(%L)', :'A'), '42501', 'not switched on yet');
UPDATE public.tenants SET wholesale_on = true WHERE id = :'A';
SELECT pg_temp.eq(public.wholesale_home(:'A')->'shops', '[]'::jsonb, 'an empty book');
SELECT pg_temp.eq(jsonb_array_length(public.wholesale_home(:'A')->'owed'), 8, 'eight points on the hill');

SELECT set_config('test.rights', 'system.financials.view,system.settings.access', false);
SELECT pg_temp.eq(public.wholesale_home(:'A')->'shops', '[]'::jsonb, 'a support look reads');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_shop(%L, %L)', :'A', jsonb_build_object('id', :'NOOR', 'name', 'x', 'debt_limit', 0)), '42501', 'a support look writes nothing');
SELECT set_config('test.rights', 'products.manage,products.edit', false);
SELECT pg_temp.fails(format('SELECT public.wholesale_home(%L)', :'A'), '42501', 'no money rights, no book');
SELECT pg_temp.fails(format('SELECT public.wholesale_goods(%L)', :'A'), '42501', 'no money rights, no wholesale prices');
SELECT set_config('test.rights', :'RIGHTS', false), set_config('test.member_of', :'B', false);
SELECT pg_temp.fails(format('SELECT public.wholesale_home(%L)', :'A'), '42501', 'another shop''s member');
SELECT pg_temp.fails(format('SELECT public.wholesale_home(%L)', :'B'), '42501', 'their own shop is not switched on');
SELECT set_config('test.member_of', :'A', false);
UPDATE public.tenants SET locked = true WHERE id = :'A';
SELECT pg_temp.fails(format('SELECT public.wholesale_home(%L)', :'A'), 'PT402', 'locked with the finances');
UPDATE public.tenants SET locked = false WHERE id = :'A';

SET ROLE authenticated;
SELECT pg_temp.fails('SELECT * FROM public.wholesale_moves', '42501', 'the book is closed to the API');
SELECT pg_temp.fails('SELECT * FROM public.wholesale_shops', '42501', 'the shops are closed to the API');
SELECT pg_temp.fails('SELECT * FROM public.wholesale_prices', '42501', 'the prices are closed to the API');
SELECT pg_temp.fails(format('SELECT * FROM public.wholesale_book(%L, NULL)', :'A'), '42501', 'the parts are closed to the API');
SELECT pg_temp.fails(format('SELECT public.wholesale_stock_move(%L, ''[]'', ''x'', NULL, NULL)', :'A'), '42501', 'nobody moves stock through a part');
SELECT pg_temp.eq(public.wholesale_home(:'A')->'shops', '[]'::jsonb, 'the page opens for the member');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails(format('SELECT public.wholesale_home(%L)', :'A'), '42501', 'a visitor');
RESET ROLE;

-- 2. Shops ------------------------------------------------------------------------
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'NOOR', 'name', ' محل النور ', 'contact', 'أبو علي', 'city', 'بغداد', 'phone', '07700000101', 'debt_limit', 2500000));
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'ZAHRA', 'name', 'أسواق الزهراء', 'level', 'big', 'debt_limit', 3500000, 'open_amount', 300000, 'open_days', 45));
SELECT pg_temp.eq((SELECT name FROM public.wholesale_shops WHERE id = :'NOOR'), 'محل النور', 'the name is tidy');
SELECT pg_temp.eq(pg_temp.bal(:'ZAHRA'), 300000::bigint, 'the old debt is on the account');
SELECT pg_temp.eq((SELECT late FROM public.wholesale_book(:'A', :'ZAHRA')), true, 'and it is 45 days old, so late');
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'ZAHRA', 'name', 'أسواق الزهراء', 'level', 'big', 'debt_limit', 3500000));
SELECT pg_temp.eq(pg_temp.bal(:'ZAHRA'), 300000::bigint, 'a change with no old debt named leaves it');
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'ZAHRA', 'name', 'أسواق الزهراء', 'level', 'big', 'debt_limit', 3500000, 'open_amount', 250000));
SELECT pg_temp.eq((SELECT was_amount FROM public.wholesale_moves WHERE shop_id = :'ZAHRA'), 300000::bigint, 'the first number is kept');
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'ZAHRA', 'name', 'أسواق الزهراء', 'level', 'big', 'debt_limit', 3500000, 'open_amount', 0));
SELECT pg_temp.eq(pg_temp.bal(:'ZAHRA'), 0::bigint, 'no old debt after all');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_shop(%L, %L)', :'A', jsonb_build_object('id', gen_random_uuid(), 'name', '  ', 'debt_limit', 0)), '22023', 'a shop needs a name');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_shop(%L, %L)', :'A', jsonb_build_object('id', gen_random_uuid(), 'name', 'x', 'phone', '123', 'debt_limit', 0)), '23514', 'a phone is 07 and nine digits');

-- 3. A list -----------------------------------------------------------------------
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 24, 18500), pg_temp.li(:'SHIRT', 6, 12500, :'M')), '{"off": 9000, "note": " للعيد ", "due_days": 14}')->>'list_no', '1001', 'the first number');
SELECT pg_temp.eq(pg_temp.bal(:'NOOR'), (24 * 18500 + 6 * 12500 - 9000)::bigint, 'the account has it, less the discount');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER'), 76, 'two dozen left the shelf');
SELECT pg_temp.eq(pg_temp.stock(:'M'), 34, 'six shirts of size M left');
SELECT pg_temp.eq(pg_temp.stock(:'SHIRT'), 0, 'the shirt itself did not move');
SELECT pg_temp.eq((SELECT sum(delta_stock) FROM public.inventory_ledger WHERE reason = 'wholesale:list')::int, -30, 'both stock books: the ledger');
SELECT pg_temp.eq((SELECT string_agg(change_type || quantity_before || '>' || quantity_after || notes, ',' ORDER BY quantity_after) FROM public.inventory_history), 'sold40>34#1001 · محل النور,sold100>76#1001 · محل النور', 'both stock books: the history');
SELECT pg_temp.eq((SELECT note || due_on - day || stage || cartons || carrier FROM public.wholesale_moves WHERE id = pg_temp.u(1)), 'للعيد14pack1driver', 'the list''s own words');
SELECT pg_temp.eq((SELECT string_agg(name || coalesce(cost::text, '-'), ',' ORDER BY id) FROM public.wholesale_lines), 'Weaver11005,Shirt · M7000', 'name and cost come from the product');
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 24, 18500)))->>'list_no', '1001', 'sent twice');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER'), 76, 'written once');

-- More than is free: 76 on the shelf, 4 held by orders. The same perfume on two lines counts together.
SELECT pg_temp.eq(pg_temp.list(2, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 40, 18500), pg_temp.li(:'WEAVER', 33, 17000), pg_temp.li(:'IDENTITY', 12, 19000))),
                  jsonb_build_object('ok', false, 'reason', 'short', 'items', jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'variant_id', NULL, 'free', 72, 'missing', 1))), 'one piece short');
SELECT pg_temp.eq(pg_temp.stock(:'IDENTITY'), 60, 'and nothing was taken');
SELECT pg_temp.eq((SELECT last_list_no FROM public.wholesale_settings), 1001, 'and no number was used');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_list(%L, %L)', :'A', jsonb_build_object('id', pg_temp.u(3), 'shop_id', :'NOOR', 'lines', jsonb_build_array(pg_temp.li(:'THEIRS', 1, 500)))), '22023', 'another shop''s product');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_list(%L, %L)', :'A', jsonb_build_object('id', pg_temp.u(3), 'shop_id', :'NOOR', 'lines', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 500, :'M')))), '22023', 'a size of another product');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_list(%L, %L)', :'A', jsonb_build_object('id', pg_temp.u(3), 'shop_id', :'NOOR', 'lines', jsonb_build_array(pg_temp.li(:'WEAVER', 0, 500)))), '22023', 'no pieces');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_list(%L, %L)', :'A', jsonb_build_object('id', pg_temp.u(3), 'shop_id', gen_random_uuid(), 'lines', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 500)))), 'P0002', 'an unknown shop');

-- Changing it: 24 becomes 30, the shirts go, a perfume with no cost comes in. The cost of the day stays.
UPDATE public.products SET cost = 99999 WHERE id = :'WEAVER';
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 30, 18500), pg_temp.li(:'VOLARIS', 2, 21500)), '{"rev": 1}')->>'rev', '2', 'changed');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ',' || pg_temp.stock(:'M') || ',' || pg_temp.stock(:'VOLARIS'), '70,40,48', 'the shelf followed');
SELECT pg_temp.eq(pg_temp.bal(:'NOOR'), (30 * 18500 + 2 * 21500)::bigint, 'the account followed, and the discount is gone');
SELECT pg_temp.eq((SELECT string_agg(coalesce(cost::text, '-'), ',' ORDER BY id) FROM public.wholesale_lines WHERE move_id = pg_temp.u(1)), '11005,-', 'the cost of the first day');
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 18500)), '{"rev": 1}')->>'reason', 'changed', 'someone else changed it first');
UPDATE public.products SET cost = 11005 WHERE id = :'WEAVER';
-- What the list itself holds may be used again: 66 free + 30 on the list.
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 96, 18500)), '{"rev": 2}')->>'ok', 'true', 'all of them');
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 97, 18500)), '{"rev": 3}')->>'reason', 'short', 'one more is too many');
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 24, 18500)), '{"rev": 3}')->>'ok', 'true', 'back to two dozen');

-- On the road it stays as it is, until it is back in the shop.
SELECT pg_temp.eq(public.wholesale_set_stage(:'A', pg_temp.u(1), 'road', 3, 'garage')->>'ok', 'true', 'left');
SELECT pg_temp.eq(pg_temp.void(1, true)->>'reason', 'left', 'a list on the road is not cancelled');
SELECT pg_temp.eq(pg_temp.list(1, :'NOOR', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 18500)), '{"rev": 5}')->>'reason', 'left', 'nor changed');
SELECT public.wholesale_set_stage(:'A', pg_temp.u(1), 'pack');
SELECT pg_temp.eq((SELECT cartons || carrier FROM public.wholesale_moves WHERE id = pg_temp.u(1)), '3garage', 'a step back keeps the cartons');
SELECT pg_temp.eq(pg_temp.void(1, true)->>'ok', 'true', 'cancelled');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ',' || pg_temp.bal(:'NOOR'), '100,0', 'the goods and the account are back');
SELECT pg_temp.eq(pg_temp.void(1, true)->>'ok', 'true', 'cancelled twice');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER'), 100, 'counted once');
UPDATE public.products SET stock_quantity = 20 WHERE id = :'WEAVER';
SELECT pg_temp.eq(pg_temp.void(1, false)->>'reason', 'short', 'not enough left to bring it back');
UPDATE public.products SET stock_quantity = 100 WHERE id = :'WEAVER';
SELECT pg_temp.eq(pg_temp.void(1, false)->>'ok', 'true', 'brought back');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ',' || pg_temp.bal(:'NOOR'), '76,444000', 'and it counts again');

-- 4. Money, the oldest first ------------------------------------------------------
SELECT pg_temp.ago(1, 40);
SELECT pg_temp.list(4, :'NOOR', jsonb_build_array(pg_temp.li(:'IDENTITY', 12, 19250)), jsonb_build_object('pay', jsonb_build_object('id', pg_temp.u(5), 'amount', 100000)));
SELECT pg_temp.eq(pg_temp.owed(1) || ',' || pg_temp.owed(4), '344000,231000', 'the oldest list takes the money');
SELECT pg_temp.eq(pg_temp.late(1)::text || pg_temp.late(4)::text, 'truefalse', '40 days is late, today is not');
SELECT pg_temp.eq(public.wholesale_paper(:'A', pg_temp.u(4)) - ARRAY['at','lines','shop','id'], jsonb_build_object('kind', 'list', 'day', public.wholesale_today(), 'amount', 231000, 'off', 0, 'note', NULL, 'voided', false, 'rev', 1, 'list_no', 1002, 'due_on', NULL, 'stage', 'pack', 'cartons', 1, 'carrier', 'driver', 'method', NULL, 'before', 444000, 'paid', 100000, 'after', 575000, 'closed', NULL, 'returned', false), 'the paper says before, paid and after');
SELECT pg_temp.pay(6, :'NOOR', 400000);
SELECT pg_temp.eq(pg_temp.owed(1) || ',' || pg_temp.owed(4), '0,175000', 'closed the first and part of the second');
SELECT pg_temp.eq(public.wholesale_paper(:'A', pg_temp.u(6))->'closed', '[{"kind": "list", "list_no": 1001, "paid": 344000, "left": 0}, {"kind": "list", "list_no": 1002, "paid": 56000, "left": 175000}]'::jsonb, 'the receipt says what it closed');
SELECT pg_temp.eq((public.wholesale_paper(:'A', pg_temp.u(6))->>'after')::int, 175000, 'and what is left');
SELECT pg_temp.eq(pg_temp.pay(6, :'NOOR', 400000)->>'ok', 'true', 'the same payment twice');
SELECT pg_temp.eq(pg_temp.bal(:'NOOR'), 175000::bigint, 'is one payment');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_payment(%L, %L, %L, 0)', :'A', gen_random_uuid(), :'NOOR'), '22023', 'nothing is not a payment');

-- Wrong amount, wrong shop, never received.
SELECT pg_temp.eq(public.wholesale_correct_payment(:'A', pg_temp.u(6), 1, 40000)->>'rev', '2', 'the amount');
SELECT pg_temp.eq(pg_temp.bal(:'NOOR'), 535000::bigint, 'one zero too many');
SELECT pg_temp.eq((SELECT was_amount FROM public.wholesale_moves WHERE id = pg_temp.u(6)), 400000::bigint, 'the first number stays on the line');
SELECT pg_temp.eq(public.wholesale_correct_payment(:'A', pg_temp.u(6), 1, 5)->>'reason', 'changed', 'an old page cannot write over it');
SELECT public.wholesale_mark_shop(:'A', :'NOOR', 'promise', public.wholesale_today() + 1, 50000);
SELECT public.wholesale_mark_shop(:'A', :'ZAHRA', 'promise', public.wholesale_today(), 70000);
SELECT pg_temp.ago(6, 3);
SELECT pg_temp.eq(public.wholesale_move_payment(:'A', pg_temp.u(6), 2, pg_temp.u(7), :'ZAHRA')->>'ok', 'true', 'it was the other shop');
SELECT pg_temp.eq(pg_temp.bal(:'NOOR') || ',' || pg_temp.bal(:'ZAHRA'), '575000,-40000', 'it stands in the other book');
SELECT pg_temp.eq((SELECT public.wholesale_today() - day FROM public.wholesale_moves WHERE id = pg_temp.u(7)), 3, 'on its own day');
SELECT pg_temp.eq((SELECT promise_on FROM public.wholesale_shops WHERE id = :'ZAHRA'), NULL::date, 'and it kept that shop''s promise');
SELECT pg_temp.eq(pg_temp.void(6, false)->>'reason', 'moved', 'one payment is never in two books');
SELECT pg_temp.eq(public.wholesale_move_payment(:'A', pg_temp.u(6), 2, pg_temp.u(7), :'ZAHRA')->>'ok', 'true', 'moved twice');
SELECT pg_temp.eq(pg_temp.bal(:'ZAHRA'), -40000::bigint, 'is one move');
-- Dropped there and brought back here: it cannot be brought back there as well.
SELECT pg_temp.void(7, true);
SELECT pg_temp.void(6, false);
SELECT pg_temp.eq(pg_temp.void(7, false)->>'reason', 'moved', 'nor the other way round');
SELECT pg_temp.void(6, true);
SELECT pg_temp.void(7, false);
SELECT pg_temp.eq(pg_temp.bal(:'NOOR') || ',' || pg_temp.bal(:'ZAHRA'), '575000,-40000', 'it stands there again');
SELECT pg_temp.eq(public.wholesale_unmove_payment(:'A', pg_temp.u(7))->>'reason', 'changed', 'undoing the move is for the moment it was made');
SELECT pg_temp.void(7, true);
SELECT pg_temp.void(6, false);
SELECT public.wholesale_mark_shop(:'A', :'ZAHRA', 'promise', public.wholesale_today(), 70000);
SELECT public.wholesale_move_payment(:'A', pg_temp.u(6), (SELECT rev FROM public.wholesale_moves WHERE id = pg_temp.u(6)), pg_temp.u(10), :'ZAHRA');
SELECT pg_temp.eq(public.wholesale_unmove_payment(:'A', pg_temp.u(10))->>'ok', 'true', 'the move was the mistake');
SELECT pg_temp.eq(pg_temp.bal(:'NOOR') || ',' || pg_temp.bal(:'ZAHRA'), '535000,0', 'as if it never moved');
SELECT pg_temp.eq((SELECT promise_amount FROM public.wholesale_shops WHERE id = :'ZAHRA'), 70000::bigint, 'the promise is back too');
SELECT pg_temp.eq(jsonb_array_length(public.wholesale_account(:'A', :'ZAHRA')->'moves'), 2, 'and only the old debt that was not, and the line dropped there, show');
SELECT pg_temp.void(6, true);
SELECT pg_temp.eq(pg_temp.bal(:'NOOR'), 575000::bigint, 'never received');
SELECT pg_temp.void(6, false);
SELECT pg_temp.eq(pg_temp.bal(:'NOOR'), 535000::bigint, 'received after all');
SELECT pg_temp.pay(8, :'NOOR', 1000);
SELECT pg_temp.eq((SELECT promise_on FROM public.wholesale_shops WHERE id = :'NOOR'), NULL::date, 'a payment answers the promise');
SELECT pg_temp.void(8, true);
SELECT pg_temp.eq((SELECT promise_amount FROM public.wholesale_shops WHERE id = :'NOOR'), 50000::bigint, 'dropped, the promise stands again');

-- An agreed day beats the 30 days, both ways.
SELECT pg_temp.list(9, :'ZAHRA', jsonb_build_array(pg_temp.li(:'IDENTITY', 1, 19000)), '{"due_days": 7}');
SELECT pg_temp.eq(pg_temp.late(9), false, 'its day has not come');
UPDATE public.wholesale_moves SET day = day - 7, due_on = due_on - 7 WHERE id = pg_temp.u(9);
SELECT pg_temp.eq(pg_temp.late(9), false, 'today is its day');
UPDATE public.wholesale_moves SET day = day - 1, due_on = due_on - 1 WHERE id = pg_temp.u(9);
SELECT pg_temp.eq(pg_temp.late(9), true, 'yesterday was its day');

-- 5. Goods that came back ---------------------------------------------------------
\set BABEL '40000000-0000-0000-0000-000000000003'
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'BABEL', 'name', 'شموع بابل', 'debt_limit', 0));
UPDATE public.products SET stock_quantity = 200 WHERE id = :'VOLARIS';
SELECT pg_temp.list(20, :'BABEL', jsonb_build_array(pg_temp.li(:'VOLARIS', 12, 21000)));
SELECT pg_temp.ago(20, 5);
SELECT pg_temp.list(21, :'BABEL', jsonb_build_array(pg_temp.li(:'VOLARIS', 10, 20000), pg_temp.li(:'SHIRT', 3, 10000, :'M')), '{"off": 10001}');
SELECT pg_temp.eq(pg_temp.bal(:'BABEL'), (252000 + 219999)::bigint, 'two lists');
SELECT pg_temp.eq(pg_temp.back(22, :'BABEL', jsonb_build_array(pg_temp.li(:'VOLARIS', 23, 1))), '{"ok": false, "reason": "gone"}'::jsonb, 'more than it took');
SELECT pg_temp.eq(pg_temp.back(22, :'BABEL', jsonb_build_array(pg_temp.li(:'VOLARIS', 13, 1)))->>'amount', (200000 + 3 * 21000 - round(10001 * 200000 / 230000.0))::int::text, 'ten at the new price, three at the old one, less the share of the discount');
SELECT pg_temp.eq(pg_temp.stock(:'VOLARIS'), 191, 'on the shelf again');
SELECT pg_temp.eq((SELECT string_agg(l.qty || 'x' || l.price || '@' || s.list_no, ',' ORDER BY l.id) FROM public.wholesale_lines l JOIN public.wholesale_moves s ON s.id = l.source_id WHERE l.move_id = pg_temp.u(22)), '10x20000@1005,3x21000@1004', 'each remembers its list');
SELECT pg_temp.eq(pg_temp.void(21, true)->>'reason', 'returned', 'a list with a return is locked');
SELECT pg_temp.eq(pg_temp.list(21, :'BABEL', jsonb_build_array(pg_temp.li(:'VOLARIS', 1, 20000)), '{"rev": 1}')->>'reason', 'returned', 'both ways');
SELECT pg_temp.eq((SELECT (d->>'returned')::boolean FROM jsonb_array_elements(public.wholesale_account(:'A', :'BABEL')->'moves') d WHERE d->>'id' = pg_temp.u(21)::text), true, 'and the page knows');
SELECT pg_temp.back(23, :'BABEL', jsonb_build_array(pg_temp.li(:'SHIRT', 3, 1, :'M'), pg_temp.li(:'VOLARIS', 9, 1)));
SELECT pg_temp.eq(pg_temp.bal(:'BABEL'), 0::bigint, 'everything back is exactly zero');
SELECT pg_temp.eq(public.wholesale_account(:'A', :'BABEL')->'lots', '[]'::jsonb, 'and nothing is with the shop');
SELECT pg_temp.eq((SELECT sum(owed) FROM public.wholesale_book(:'A', :'BABEL'))::int, 0, 'and nothing is open');
SELECT pg_temp.void(22, true);
SELECT pg_temp.eq(pg_temp.stock(:'VOLARIS'), 187, 'a return taken back sends the goods out again');
SELECT pg_temp.back(24, :'BABEL', jsonb_build_array(pg_temp.li(:'VOLARIS', 1, 1)));
SELECT pg_temp.eq(pg_temp.void(22, false)->>'reason', 'gone', 'one of them came back another way');
SELECT pg_temp.void(24, true);
SELECT pg_temp.eq(pg_temp.void(22, false)->>'ok', 'true', 'now it fits');
SELECT pg_temp.eq(pg_temp.bal(:'BABEL'), 0::bigint, 'and it is exactly zero again');
SELECT pg_temp.void(22, true);
UPDATE public.products SET stock_quantity = 5 WHERE id = :'VOLARIS';
SELECT pg_temp.void(22, false);
SELECT pg_temp.eq(pg_temp.stock(:'VOLARIS'), 18, 'back on the shelf');
UPDATE public.products SET stock_quantity = 5 WHERE id = :'VOLARIS';
SELECT pg_temp.eq(pg_temp.void(22, true)->>'reason', 'short', 'sold online since: the return stays');

-- 6. Prices -----------------------------------------------------------------------
SELECT pg_temp.eq(public.wholesale_goods(:'A')->'settings', '{"price_percent": 50, "big_off": 1000, "bulk_dozens": 3, "bulk_off": 500}'::jsonb, 'the first settings');
SELECT pg_temp.eq((SELECT string_agg(i->>'name' || coalesce(i->>'variant_name', '') || (i->>'online') || '/' || coalesce(i->>'cost', '-'), ',' ORDER BY i->>'name', i->>'variant_name') FROM jsonb_array_elements(public.wholesale_goods(:'A')->'items') i),
                  'Identity38500/14200,ShirtL27000/8000,ShirtM25000/7000,Volaris43000/-,Weaver36750/11005', 'only what is sold by the piece, each size on its own');
SELECT public.wholesale_save_prices(:'A', '{"price_percent": 60, "big_off": 0, "bulk_dozens": 2, "bulk_off": 250}', jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'price', 17000, 'keep_online', 6), jsonb_build_object('product_id', :'SHIRT', 'variant_id', :'M', 'keep_online', 2)));
SELECT pg_temp.eq((SELECT string_agg(coalesce(i->>'price', '-') || '/' || (i->>'keep_online'), ',' ORDER BY i->>'name', i->>'variant_name') FROM jsonb_array_elements(public.wholesale_goods(:'A')->'items') i), '-/0,-/0,-/2,-/0,17000/6', 'his own numbers');
SELECT public.wholesale_save_prices(:'A', NULL, jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'price', NULL, 'keep_online', 6)));
SELECT pg_temp.eq((SELECT price_percent FROM public.wholesale_settings), 60, 'the lines stay when only a price is saved');
SELECT pg_temp.eq((SELECT price FROM public.wholesale_prices WHERE product_id = :'WEAVER'), NULL::int, 'and the price follows the line again');
SELECT pg_temp.eq((SELECT last_list_no FROM public.wholesale_settings) > 1001, true, 'the numbers go on');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_prices(%L, NULL, %L)', :'A', jsonb_build_array(jsonb_build_object('product_id', :'THEIRS', 'price', 1))), 'P0002', 'another shop''s product has no price here');

CREATE FUNCTION pg_temp.special(shop uuid, p uuid) RETURNS int LANGUAGE sql AS $$
  SELECT x.price FROM public.wholesale_specials('00000000-0000-0000-0000-0000000000a1', shop) x WHERE x.product_id = p $$;
UPDATE public.products SET stock_quantity = 100 WHERE id IN (:'WEAVER', :'IDENTITY', :'VOLARIS');
SELECT pg_temp.list(30, :'ZAHRA', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 16000, NULL, 'set'), pg_temp.li(:'IDENTITY', 1, 19000)));
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), 16000, 'a price by hand stays with the shop');
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'IDENTITY'), NULL, 'a plain price does not');
SELECT pg_temp.list(31, :'ZAHRA', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 15000, NULL, 'set')));
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), 15000, 'the newer one wins');
SELECT pg_temp.void(31, true);
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), 16000, 'cancelled, the older one is back');
SELECT pg_temp.void(31, false);
SELECT public.wholesale_set_special(:'A', :'ZAHRA', :'WEAVER', NULL, 14000);
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), 14000, 'written on the shop''s page');
SELECT pg_temp.list(30, :'ZAHRA', jsonb_build_array(pg_temp.li(:'WEAVER', 5, 16000), pg_temp.li(:'IDENTITY', 1, 19000)), '{"rev": 1}');
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), 14000, 'an older list changed in another way says nothing new');
SELECT pg_temp.list(30, :'ZAHRA', jsonb_build_array(pg_temp.li(:'WEAVER', 5, 13000, NULL, 'set')), '{"rev": 2}');
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), 13000, 'a price he writes on it now is the last word');
SELECT pg_temp.list(32, :'ZAHRA', jsonb_build_array(pg_temp.li(:'WEAVER', 1, 18000, NULL, 'clear')));
SELECT pg_temp.eq(pg_temp.special(:'ZAHRA', :'WEAVER'), NULL, 'back to the price of its level');

-- 7. Small notes ------------------------------------------------------------------
SELECT pg_temp.eq(public.wholesale_mark_shop(:'A', :'ZAHRA', 'archive')->>'reason', 'not_clean', 'a shop that owes stays');
SELECT pg_temp.eq(public.wholesale_mark_shop(:'A', :'BABEL', 'archive')->>'ok', 'true', 'a clean one can be put away');
SELECT pg_temp.eq(jsonb_array_length(public.wholesale_home(:'A')->'shops'), 2, 'out of the page');
SELECT pg_temp.eq((SELECT string_agg(a->>'id', ',') FROM jsonb_array_elements(public.wholesale_home(:'A')->'away') a), :'BABEL', 'and among the ones put away');
SELECT public.wholesale_mark_shop(:'A', :'BABEL', 'bring_back');
SELECT public.wholesale_mark_shop(:'A', :'NOOR', 'settled');
SELECT pg_temp.pay(33, :'NOOR', 5000);
SELECT pg_temp.eq((public.wholesale_account(:'A', :'NOOR')->'shop'->>'settled_balance') || '/' || (public.wholesale_account(:'A', :'NOOR')->'shop'->>'moves_after_settled'), '535000/1', 'agreed on a number, one move since');
SELECT pg_temp.fails(format('SELECT public.wholesale_mark_shop(%L, %L, ''nonsense'')', :'A', :'NOOR'), '22023', 'an unknown note');

-- 8. The pages --------------------------------------------------------------------
SELECT pg_temp.eq((SELECT (x->>'balance') || '/' || (x->>'late') || '/' || (x->>'promise_amount') FROM jsonb_array_elements(public.wholesale_home(:'A')->'shops') x WHERE x->>'id' = :'NOOR'), NULL, 'the paid promise is gone');
SELECT pg_temp.eq((SELECT (x->>'balance')::int FROM jsonb_array_elements(public.wholesale_home(:'A')->'shops') x WHERE x->>'id' = :'NOOR'), 530000, 'the page and the book agree');
SELECT pg_temp.eq((SELECT (o->>'owed')::bigint FROM jsonb_array_elements(public.wholesale_home(:'A')->'owed') o WHERE o->>'day' = public.wholesale_today()::text),
                  (SELECT sum(owed)::bigint FROM public.wholesale_book(:'A', NULL)), 'the hill ends at what is open');
SELECT pg_temp.eq((SELECT count(*)::int FROM jsonb_array_elements(public.wholesale_lists(:'A')->'lists')), (SELECT count(*)::int FROM public.wholesale_moves WHERE kind = 'list' AND voided_at IS NULL), 'every list has a lane');
INSERT INTO public.orders (tenant_id, status, price, delivered_at, till_session_id, is_return, refund_paid_at, items) VALUES
    (:'A', 'delivered', 40000, now(), NULL, false, NULL, jsonb_build_array(jsonb_build_object('product_id', :'IDENTITY', 'quantity', 2))),
    (:'A', 'completed', 25000, now(), gen_random_uuid(), false, NULL, '[]'),
    (:'A', 'refund_delivered', -10000, now(), NULL, true, now(), '[]'),
    (:'A', 'delivered', 99000, now() - interval '3 days', NULL, false, NULL, '[]'),
    (:'B', 'delivered', 77000, now(), NULL, false, NULL, '[]');
SELECT pg_temp.eq(public.wholesale_money(:'A')->'hours',
                  (SELECT jsonb_build_array(jsonb_build_object('hour', extract(hour FROM delivered_at AT TIME ZONE 'Asia/Baghdad')::int, 'online', 30000, 'till', 25000)) FROM public.orders WHERE price = 40000),
                  'tonight: online less the refund, and the till, in their hour');
SELECT pg_temp.eq((SELECT sum((x->>'owed')::bigint) FROM jsonb_array_elements(public.wholesale_money(:'A')->'debts') x), (SELECT sum(owed) FROM public.wholesale_book(:'A', NULL)), 'every open debt has its age');
SELECT pg_temp.eq((SELECT (i->>'sold_60d')::int FROM jsonb_array_elements(public.wholesale_goods(:'A', true)->'items') i WHERE i->>'product_id' = :'IDENTITY'), 2, 'what the store sold');

SELECT pg_temp.eq(public.wholesale_report(:'A', public.wholesale_today() - 90, public.wholesale_today()) - ARRAY['owed_now'],
    (SELECT jsonb_build_object('lists', count(*) FILTER (WHERE m.kind = 'list'), 'sold', sum(m.amount) FILTER (WHERE m.kind = 'list'), 'returned', sum(m.amount) FILTER (WHERE m.kind = 'back'), 'paid', sum(m.amount) FILTER (WHERE m.kind = 'pay'),
        'cost', (SELECT sum(l.qty * coalesce(l.cost, 0) * CASE x.kind WHEN 'back' THEN -1 ELSE 1 END) FROM public.wholesale_lines l JOIN public.wholesale_moves x ON x.id = l.move_id WHERE x.voided_at IS NULL),
        'pieces', (SELECT sum(l.qty * CASE x.kind WHEN 'back' THEN -1 ELSE 1 END) FROM public.wholesale_lines l JOIN public.wholesale_moves x ON x.id = l.move_id WHERE x.voided_at IS NULL),
        'pieces_without_cost', 0) FROM public.wholesale_moves m WHERE m.voided_at IS NULL), 'the Finances card');

-- 9. The stock pages ---------------------------------------------------------------
SELECT pg_temp.eq((SELECT sum(pieces)::int FROM public.stock_exit_months(:'A', 1) WHERE kind = 'sold'), (SELECT -sum(delta_stock)::int FROM public.inventory_ledger), 'every piece on a list left as sold, every one that came back did not');
SELECT pg_temp.eq((SELECT string_agg(DISTINCT kind, ',') FROM public.stock_exit_months(:'A', 1)), 'sold', 'and for no other reason');
SELECT pg_temp.eq((SELECT sold_30d::int FROM public.stock_pulse_rows(:'A') WHERE product_id = :'WEAVER' AND variant_id IS NULL), (SELECT -sum(delta_stock)::int FROM public.inventory_ledger WHERE product_id = :'WEAVER'), 'the Stock tab counts them as demand');

-- 10. Random days ------------------------------------------------------------------
-- Five shops, five kinds of goods, every button, in no order. After each press
-- the shelf, the accounts and the open debts are worked out again from the rows.
CREATE TEMP TABLE item AS
SELECT row_number() OVER () AS n, x.p::uuid AS p, x.v::uuid AS v, 0 AS start FROM (VALUES (:'WEAVER', NULL), (:'IDENTITY', NULL), (:'VOLARIS', NULL), (:'SHIRT', :'M'), (:'SHIRT', '20000000-0000-0000-0000-000000000002')) x(p, v);
CREATE TEMP TABLE pressed (what text, answer text);
CREATE FUNCTION pg_temp.check_all(p_step text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  i record; s record; d record; v_paid bigint; v_left bigint; v_sum bigint;
BEGIN
  FOR i IN SELECT * FROM item LOOP
    IF pg_temp.stock(coalesce(i.v, i.p)) IS DISTINCT FROM i.start
        - coalesce((SELECT sum(CASE m.kind WHEN 'list' THEN l.qty ELSE -l.qty END) FROM public.wholesale_lines l JOIN public.wholesale_moves m ON m.id = l.move_id
                     WHERE m.voided_at IS NULL AND l.product_id = i.p AND l.variant_id IS NOT DISTINCT FROM i.v), 0)::int THEN
      RAISE EXCEPTION 'FAIL after %: the shelf of % is off', p_step, i.n;
    END IF;
    IF pg_temp.stock(coalesce(i.v, i.p)) < (CASE WHEN i.n = 1 THEN 4 ELSE 0 END) THEN RAISE EXCEPTION 'FAIL after %: sold what an order holds', p_step; END IF;
  END LOOP;
  FOR s IN SELECT id FROM public.wholesale_shops LOOP
    SELECT coalesce(sum(CASE WHEN kind IN ('pay', 'back') THEN amount ELSE 0 END), 0) INTO v_paid FROM public.wholesale_moves WHERE shop_id = s.id AND voided_at IS NULL;
    v_sum := 0;
    FOR d IN SELECT m.id, m.amount, b.owed FROM public.wholesale_moves m LEFT JOIN public.wholesale_book('00000000-0000-0000-0000-0000000000a1', s.id) b ON b.move_id = m.id
              WHERE m.shop_id = s.id AND m.voided_at IS NULL AND m.kind IN ('open', 'list') ORDER BY m.day, m.seq LOOP
      v_left := d.amount - least(v_paid, d.amount); v_paid := v_paid - least(v_paid, d.amount); v_sum := v_sum + v_left;
      IF d.owed IS DISTINCT FROM v_left THEN RAISE EXCEPTION 'FAIL after %: open % want %', p_step, d.owed, v_left; END IF;
    END LOOP;
    IF v_sum - v_paid <> pg_temp.bal(s.id) THEN RAISE EXCEPTION 'FAIL after %: balance % want %', p_step, pg_temp.bal(s.id), v_sum - v_paid; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.kind = 'list' AND m.voided_at IS NULL
               AND (SELECT coalesce(sum(l.qty * l.price), 0) FROM public.wholesale_lines l WHERE l.move_id = m.id)
                 = (SELECT coalesce(sum(l.qty * l.price), -1) FROM public.wholesale_lines l JOIN public.wholesale_moves b ON b.id = l.move_id AND b.voided_at IS NULL WHERE l.source_id = m.id)
               AND m.off <> (SELECT sum(l.off) FROM public.wholesale_lines l JOIN public.wholesale_moves b ON b.id = l.move_id AND b.voided_at IS NULL WHERE l.source_id = m.id)) THEN
    RAISE EXCEPTION 'FAIL after %: a list that came back whole is not zero', p_step;
  END IF;
  IF EXISTS (SELECT 1 FROM public.wholesale_lines l JOIN public.wholesale_moves b ON b.id = l.move_id AND b.voided_at IS NULL JOIN public.wholesale_moves m ON m.id = l.source_id WHERE m.voided_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FAIL after %: goods came back from a cancelled list', p_step;
  END IF;
  IF EXISTS (SELECT 1 FROM (SELECT l.source_id, l.product_id, l.variant_id, l.price, sum(l.qty) AS n FROM public.wholesale_lines l JOIN public.wholesale_moves b ON b.id = l.move_id AND b.voided_at IS NULL WHERE l.source_id IS NOT NULL GROUP BY 1, 2, 3, 4) r
              WHERE r.n > (SELECT coalesce(sum(t.qty), 0) FROM public.wholesale_lines t WHERE t.move_id = r.source_id AND t.product_id = r.product_id AND t.variant_id IS NOT DISTINCT FROM r.variant_id AND t.price = r.price)) THEN
    RAISE EXCEPTION 'FAIL after %: more came back than was taken', p_step;
  END IF;
  IF EXISTS (SELECT 1 FROM public.wholesale_moves o JOIN public.wholesale_moves n ON n.moved_from = o.id WHERE o.voided_at IS NULL AND n.voided_at IS NULL) THEN
    RAISE EXCEPTION 'FAIL after %: one payment in two books', p_step;
  END IF;
  IF EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.kind = 'back' AND m.amount <> (SELECT sum(l.qty * l.price - l.off) FROM public.wholesale_lines l WHERE l.move_id = m.id)) THEN
    RAISE EXCEPTION 'FAIL after %: a return does not add up', p_step;
  END IF;
END $$;

SELECT setseed(0.2612);
DO $$
DECLARE
  a constant uuid := '00000000-0000-0000-0000-0000000000a1';
  sh uuid[]; k int; step int; r float; m public.wholesale_moves%ROWTYPE; ans jsonb; lines jsonb; what text;
BEGIN
  TRUNCATE public.wholesale_lines, public.wholesale_moves, public.wholesale_shops, public.wholesale_shop_prices CASCADE;
  TRUNCATE public.inventory_ledger, public.inventory_history;
  UPDATE public.products SET stock_quantity = 90 WHERE id IN (SELECT p FROM item WHERE v IS NULL);
  UPDATE public.product_variants SET stock_quantity = 45;
  UPDATE item SET start = pg_temp.stock(coalesce(v, p));
  sh := ARRAY(SELECT ('41000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid FROM generate_series(1, 5) g);
  FOR k IN 1..5 LOOP
    PERFORM public.wholesale_save_shop(a, jsonb_build_object('id', sh[k], 'name', 'S' || k, 'debt_limit', 100000, 'open_amount', k * 10000 - 10000, 'open_days', k * 9));
  END LOOP;
  FOR step IN 1..250 LOOP
    r := random();
    -- A move to press on: any of them, live or taken back.
    SELECT * INTO m FROM public.wholesale_moves WHERE NOT hidden ORDER BY random() LIMIT 1;
    SELECT jsonb_agg(jsonb_build_object('product_id', i.p, 'variant_id', i.v, 'qty', 1 + floor(random() * 14)::int, 'price', 250 * (4 + floor(random() * 60)::int), 'keep', CASE WHEN random() < 0.2 THEN 'set' END))
      INTO lines FROM (SELECT * FROM item, generate_series(1, 2) ORDER BY random() LIMIT 1 + floor(random() * 4)::int) i;
    IF r < 0.24 THEN what := 'list';
      ans := public.wholesale_save_list(a, jsonb_build_object('id', gen_random_uuid(), 'shop_id', sh[1 + floor(random() * 5)::int], 'lines', lines, 'off', CASE WHEN random() < 0.4 THEN floor(random() * 60000)::int ELSE 0 END, 'due_days', (ARRAY[0, 7, 14, 30])[1 + floor(random() * 4)::int],
               'pay', CASE WHEN random() < 0.25 THEN jsonb_build_object('id', gen_random_uuid(), 'amount', 1 + floor(random() * 90000)::int) END));
    ELSIF r < 0.38 THEN what := 'pay';
      ans := public.wholesale_save_payment(a, gen_random_uuid(), sh[1 + floor(random() * 5)::int], 1 + floor(random() * 200000)::bigint, 'cash');
    ELSIF r < 0.52 THEN what := 'back';
      SELECT jsonb_agg(jsonb_build_object('product_id', t.product_id, 'variant_id', t.variant_id, 'qty', 1 + floor(random() * t.n)::int)) INTO lines
        FROM (SELECT product_id, variant_id, sum(pieces) AS n FROM public.wholesale_lots(a, m.shop_id) GROUP BY 1, 2 ORDER BY random() LIMIT 1 + floor(random() * 3)::int) t;
      CONTINUE WHEN lines IS NULL;
      ans := public.wholesale_save_return(a, gen_random_uuid(), m.shop_id, lines);
    ELSIF r < 0.70 THEN what := 'void ' || m.kind;
      ans := public.wholesale_void(a, m.id, m.voided_at IS NULL);
    ELSIF r < 0.88 AND m.kind = 'list' THEN what := 'edit';
      ans := public.wholesale_save_list(a, jsonb_build_object('id', m.id, 'rev', m.rev, 'shop_id', m.shop_id, 'lines', lines, 'off', floor(random() * 20000)::int));
    ELSIF r < 0.85 AND m.kind = 'pay' THEN what := 'move';
      CONTINUE WHEN m.shop_id = sh[1];
      ans := public.wholesale_move_payment(a, m.id, m.rev, gen_random_uuid(), sh[1]);
      IF random() < 0.5 AND (ans->>'ok')::boolean THEN what := 'unmove'; ans := public.wholesale_unmove_payment(a, (ans->>'id')::uuid); END IF;
    ELSIF m.kind = 'pay' THEN what := 'correct';
      ans := public.wholesale_correct_payment(a, m.id, m.rev, 1 + floor(random() * 90000)::bigint);
    ELSIF m.kind = 'list' THEN what := 'stage';
      ans := public.wholesale_set_stage(a, m.id, (ARRAY['pack', 'pack', 'road', 'done'])[1 + floor(random() * 4)::int]);
    ELSE CONTINUE;
    END IF;
    -- Days pass: now and then everything gets older.
    IF random() < 0.1 THEN UPDATE public.wholesale_moves SET day = day - 1, due_on = due_on - 1; END IF;
    INSERT INTO pressed VALUES (what, coalesce(ans->>'reason', 'ok'));
    PERFORM pg_temp.check_all(step || ' ' || what);
  END LOOP;
END $$;
-- The days were really mixed: the buttons worked, and were refused, more than once.
SELECT pg_temp.eq((SELECT count(DISTINCT what)::int FROM pressed WHERE answer = 'ok' AND what IN ('list', 'pay', 'back', 'edit', 'correct', 'stage', 'move', 'void list', 'void pay', 'void back')), 10, 'every button was pressed');
SELECT pg_temp.eq((SELECT count(DISTINCT answer) >= 4 FROM pressed), true, 'refusals were met');
SELECT pg_temp.eq((SELECT sum(delta_stock)::int FROM public.inventory_ledger), (SELECT (sum(pg_temp.stock(coalesce(v, p))) - sum(start))::int FROM item), 'the stock book adds up to the shelf');
SELECT pg_temp.eq((SELECT sum(quantity_change)::int FROM public.inventory_history), (SELECT sum(delta_stock)::int FROM public.inventory_ledger), 'and both stock books agree');

-- 11. With a member's own rights ---------------------------------------------------
-- Everything the app calls, called as the app calls it: signed in, not as the
-- owner of the database. The parts stay closed.
UPDATE public.products SET stock_quantity = 100, reserved_quantity = 0 WHERE id = :'WEAVER';
\set S1 '42000000-0000-0000-0000-000000000001'
\set S2 '42000000-0000-0000-0000-000000000002'
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_save_shop(:'A', jsonb_build_object('id', :'S1', 'name', 'واحد', 'debt_limit', 500000))->>'ok', 'true', 'a member adds a shop');
SELECT pg_temp.eq(public.wholesale_save_shop(:'A', jsonb_build_object('id', :'S2', 'name', 'اثنين', 'debt_limit', 500000))->>'ok', 'true', 'and another');
SELECT pg_temp.eq(public.wholesale_mark_shop(:'A', :'S1', 'big')->>'ok', 'true', 'makes it a big one');
SELECT pg_temp.eq(public.wholesale_save_prices(:'A', '{"price_percent": 50, "big_off": 1000, "bulk_dozens": 3, "bulk_off": 500}', jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'price', 20000)))->>'ok', 'true', 'sets the prices');
SELECT pg_temp.eq(public.wholesale_set_special(:'A', :'S1', :'WEAVER', NULL, 19000)->>'ok', 'true', 'and one for this shop');
SELECT pg_temp.eq(public.wholesale_save_list(:'A', jsonb_build_object('id', pg_temp.u(901), 'shop_id', :'S1', 'lines', jsonb_build_array(pg_temp.li(:'WEAVER', 12, 19000))))->>'ok', 'true', 'writes a list');
SELECT pg_temp.eq(public.wholesale_set_stage(:'A', pg_temp.u(901), 'road')->>'ok', 'true', 'sends it');
SELECT pg_temp.eq(public.wholesale_save_payment(:'A', pg_temp.u(902), :'S1', 50000)->>'ok', 'true', 'takes money');
SELECT pg_temp.eq(public.wholesale_correct_payment(:'A', pg_temp.u(902), 1, 60000)->>'ok', 'true', 'corrects it');
SELECT pg_temp.eq(public.wholesale_move_payment(:'A', pg_temp.u(902), 2, pg_temp.u(903), :'S2')->>'ok', 'true', 'moves it to the right shop');
SELECT pg_temp.eq(public.wholesale_unmove_payment(:'A', pg_temp.u(903))->>'ok', 'true', 'and back');
SELECT pg_temp.eq(public.wholesale_save_return(:'A', pg_temp.u(904), :'S1', jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'qty', 2)))->>'amount', '38000', 'takes two pieces back');
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.u(904), true)->>'ok', 'true', 'and undoes it');
SELECT pg_temp.eq((SELECT (e->>'balance')::int FROM jsonb_array_elements(public.wholesale_home(:'A')->'shops') e WHERE e->>'id' = :'S1'), 12 * 19000 - 60000, 'reads the shops');
SELECT pg_temp.eq(jsonb_array_length(public.wholesale_account(:'A', :'S1')->'moves'), 3, 'one account');
SELECT pg_temp.eq(public.wholesale_paper(:'A', pg_temp.u(901))->>'amount', '228000', 'one paper');
SELECT pg_temp.eq((SELECT count(*)::int FROM jsonb_array_elements(public.wholesale_lists(:'A')->'lists') e WHERE e->>'id' = pg_temp.u(901)::text), 1, 'the lists');
SELECT pg_temp.eq((SELECT (e->>'price')::int FROM jsonb_array_elements(public.wholesale_goods(:'A', true)->'items') e WHERE e->>'product_id' = :'WEAVER'), 20000, 'the prices');
SELECT pg_temp.eq((SELECT (e->>'amount')::int FROM jsonb_array_elements(public.wholesale_money(:'A')->'pays') e WHERE e->>'id' = pg_temp.u(902)::text), 60000, 'today''s money');
SELECT pg_temp.eq((public.wholesale_report(:'A', current_date - 1, current_date + 1)->>'paid')::bigint >= 60000, true, 'the numbers for Finances');
SELECT pg_temp.fails(format('SELECT public.wholesale_is_open(%L)', :'A'), '42501', 'a part: is it open');
SELECT pg_temp.fails('SELECT public.wholesale_today()', '42501', 'a part: the day');
SELECT pg_temp.fails(format('SELECT public.wholesale_lots(%L, %L)', :'A', :'S1'), '42501', 'a part: what the shop has');
SELECT pg_temp.fails(format('SELECT public.wholesale_specials(%L, %L)', :'A', :'S1'), '42501', 'a part: its prices');
SELECT pg_temp.fails(format('SELECT public.wholesale_discount_share(%L, 1, NULL)', pg_temp.u(901)), '42501', 'a part: the discount');
SELECT pg_temp.fails(format('SELECT public.wholesale_goods_of(%L, 1)', pg_temp.u(901)), '42501', 'a part: the goods of a move');
SELECT pg_temp.fails(format('SELECT public.wholesale_stock_short(%L, ''[]'')', :'A'), '42501', 'a part: the stock lock');
RESET ROLE;
