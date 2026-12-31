-- Behaviour test for wholesale. Every check raises on a wrong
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
-- shop that is not switched on get nothing; 300 random moves and more are compared with
-- the rules worked out again the slow way. Then goods on trial (they owe
-- nothing until they are counted, and a count goes and comes back whole), each
-- shop's own page (never a cost, never another shop, nothing in the book until
-- the merchant accepts), and prices that follow the dollar there and back. Then
-- the shutter (no price and no list from a shop while it is down), a debt in
-- steps (it moves no money, and is late only by its own steps), what a debt lost
-- to the dollar, and new goods on the pages of the shops that were told.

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
SELECT pg_temp.eq(public.wholesale_paper(:'A', pg_temp.u(4)) - ARRAY['at','lines','shop','id'], jsonb_build_object('kind', 'list', 'day', public.wholesale_today(), 'amount', 231000, 'off', 0, 'note', NULL, 'voided', false, 'rev', 1, 'list_no', 1002, 'due_on', NULL, 'stage', 'pack', 'cartons', 1, 'carrier', 'driver', 'method', NULL, 'before', 444000, 'paid', 100000, 'after', 575000, 'closed', NULL, 'returned', false, 'counted', false), 'the paper says before, paid and after');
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
SELECT pg_temp.eq((public.wholesale_goods(:'A')->'settings') - ARRAY['usd_at','usd_rate','price_rate','percent_rate','usd_follow','usd_costs'], '{"price_percent": 50, "big_off": 1000, "bulk_dozens": 3, "bulk_off": 500}'::jsonb, 'the first settings');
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
        - coalesce((SELECT sum(CASE WHEN m.kind IN ('list', 'trial') THEN l.qty WHEN m.kind IN ('back', 'tback') THEN -l.qty ELSE 0 END) FROM public.wholesale_lines l JOIN public.wholesale_moves m ON m.id = l.move_id
                     WHERE m.voided_at IS NULL AND l.product_id = i.p AND l.variant_id IS NOT DISTINCT FROM i.v), 0)::int THEN
      RAISE EXCEPTION 'FAIL after %: the shelf of % is off', p_step, i.n;
    END IF;
    IF pg_temp.stock(coalesce(i.v, i.p)) < (CASE WHEN i.n = 1 THEN 4 ELSE 0 END) THEN RAISE EXCEPTION 'FAIL after %: sold what an order holds', p_step; END IF;
  END LOOP;
  FOR s IN SELECT id FROM public.wholesale_shops LOOP
    SELECT coalesce(sum(CASE WHEN kind IN ('pay', 'back') THEN amount ELSE 0 END), 0) INTO v_paid FROM public.wholesale_moves WHERE shop_id = s.id AND voided_at IS NULL;
    v_sum := 0;
    FOR d IN SELECT m.id, m.amount, b.owed FROM public.wholesale_moves m LEFT JOIN public.wholesale_book('00000000-0000-0000-0000-0000000000a1', s.id) b ON b.move_id = m.id
              WHERE m.shop_id = s.id AND m.voided_at IS NULL AND m.kind IN ('open', 'list', 'sold') ORDER BY m.day, m.seq LOOP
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
  -- Goods on trial, worked out piece by piece.
  IF EXISTS (SELECT 1 FROM (SELECT m.shop_id, l.item_ref, sum(CASE m.kind WHEN 'trial' THEN l.qty ELSE -l.qty END) AS n FROM public.wholesale_lines l JOIN public.wholesale_moves m ON m.id = l.move_id
                             WHERE m.voided_at IS NULL AND m.kind IN ('trial', 'sold', 'tback') GROUP BY 1, 2) x
              FULL JOIN public.wholesale_trial('00000000-0000-0000-0000-0000000000a1', NULL) t ON t.shop_id = x.shop_id AND t.item_ref = x.item_ref
             WHERE x.n < 0 OR coalesce(x.n, 0) <> coalesce(t.pieces, 0)) THEN
    RAISE EXCEPTION 'FAIL after %: goods on trial are off', p_step;
  END IF;
  IF EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.kind IN ('trial', 'sold', 'tback') AND m.amount <> (SELECT sum(l.qty * l.price) FROM public.wholesale_lines l WHERE l.move_id = m.id)) THEN
    RAISE EXCEPTION 'FAIL after %: goods on trial do not add up', p_step;
  END IF;
  IF EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.count_id IS NOT NULL GROUP BY m.count_id HAVING count(DISTINCT m.voided_at IS NULL) > 1) THEN
    RAISE EXCEPTION 'FAIL after %: half a count', p_step;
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
  FOR step IN 1..1500 LOOP
    -- At least 300 presses, and on until every button worked.
    EXIT WHEN step > 300 AND (SELECT count(DISTINCT p.what) FROM pressed p WHERE p.answer = 'ok' AND p.what NOT IN ('unmove', 'void open')) = 15;
    r := random();
    -- A move to press on: any of them, live or taken back.
    SELECT * INTO m FROM public.wholesale_moves WHERE NOT hidden ORDER BY random() LIMIT 1;
    SELECT jsonb_agg(jsonb_build_object('product_id', i.p, 'variant_id', i.v, 'qty', 1 + floor(random() * 14)::int, 'price', 250 * (4 + floor(random() * 60)::int), 'keep', CASE WHEN random() < 0.2 THEN 'set' END))
      INTO lines FROM (SELECT * FROM item, generate_series(1, 2) ORDER BY random() LIMIT 1 + floor(random() * 4)::int) i;
    IF r < 0.24 THEN what := CASE WHEN r < 0.08 THEN 'trial' ELSE 'list' END;
      ans := public.wholesale_save_list(a, jsonb_build_object('id', gen_random_uuid(), 'shop_id', sh[1 + floor(random() * 5)::int], 'lines', lines, 'trial', what = 'trial', 'off', CASE WHEN random() < 0.4 THEN floor(random() * 60000)::int ELSE 0 END, 'due_days', (ARRAY[0, 7, 14, 30])[1 + floor(random() * 4)::int],
               'pay', CASE WHEN random() < 0.25 THEN jsonb_build_object('id', gen_random_uuid(), 'amount', 1 + floor(random() * 90000)::int) END));
    ELSIF r < 0.36 THEN what := 'pay';
      ans := public.wholesale_save_payment(a, gen_random_uuid(), sh[1 + floor(random() * 5)::int], 1 + floor(random() * 200000)::bigint, 'cash');
    ELSIF r < 0.47 THEN what := 'back';
      SELECT jsonb_agg(jsonb_build_object('product_id', t.product_id, 'variant_id', t.variant_id, 'qty', 1 + floor(random() * t.n)::int)) INTO lines
        FROM (SELECT product_id, variant_id, sum(pieces) AS n FROM public.wholesale_lots(a, m.shop_id) GROUP BY 1, 2 ORDER BY random() LIMIT 1 + floor(random() * 3)::int) t;
      CONTINUE WHEN lines IS NULL;
      ans := public.wholesale_save_return(a, gen_random_uuid(), m.shop_id, lines);
    ELSIF r < 0.56 THEN what := 'count';
      SELECT jsonb_agg(jsonb_build_object('item_ref', t.item_ref, 'had', t.pieces, 'left', floor(random() * (t.pieces + 1))::int)) INTO lines FROM public.wholesale_trial(a, m.shop_id) t;
      CONTINUE WHEN lines IS NULL;
      ans := public.wholesale_save_count(a, gen_random_uuid(), m.shop_id, lines, random() < 0.6);
    ELSIF r < 0.76 THEN
      IF random() < 0.4 THEN SELECT * INTO m FROM public.wholesale_moves ORDER BY count_id IS NULL, random() LIMIT 1; END IF;
      what := 'void ' || m.kind;
      ans := public.wholesale_void(a, m.id, m.voided_at IS NULL);
    ELSIF r < 0.90 AND m.kind IN ('list', 'trial') THEN what := 'edit';
      ans := public.wholesale_save_list(a, jsonb_build_object('id', m.id, 'rev', m.rev, 'shop_id', m.shop_id, 'lines', lines, 'off', floor(random() * 20000)::int));
    ELSIF r < 0.87 AND m.kind = 'pay' THEN what := 'move';
      CONTINUE WHEN m.shop_id = sh[1];
      ans := public.wholesale_move_payment(a, m.id, m.rev, gen_random_uuid(), sh[1]);
      IF random() < 0.5 AND (ans->>'ok')::boolean THEN what := 'unmove'; ans := public.wholesale_unmove_payment(a, (ans->>'id')::uuid); END IF;
    ELSIF m.kind = 'pay' THEN what := 'correct';
      ans := public.wholesale_correct_payment(a, m.id, m.rev, 1 + floor(random() * 90000)::bigint);
    ELSIF m.kind IN ('list', 'trial') THEN what := 'stage';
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
SELECT pg_temp.eq((SELECT string_agg(DISTINCT what, ', ' ORDER BY what) FROM pressed WHERE answer = 'ok' AND what NOT IN ('unmove', 'void open')),
                  'back, correct, count, edit, list, move, pay, stage, trial, void back, void list, void pay, void sold, void tback, void trial', 'every button was pressed');
SELECT pg_temp.eq((SELECT count(DISTINCT answer) >= 6 FROM pressed), true, 'refusals were met');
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

-- 12. Goods on trial ---------------------------------------------------------------
\set RAWAN '43000000-0000-0000-0000-000000000001'
\set DUHOK '43000000-0000-0000-0000-000000000002'
UPDATE public.products SET stock_quantity = 100, reserved_quantity = 0 WHERE id IN (:'WEAVER', :'IDENTITY');
UPDATE public.product_variants SET stock_quantity = 40 WHERE id = :'M';
CREATE FUNCTION pg_temp.count(n int, shop uuid, items jsonb, back boolean DEFAULT false) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.wholesale_save_count('00000000-0000-0000-0000-0000000000a1', pg_temp.u(n), shop, items, back) $$;
CREATE FUNCTION pg_temp.ct(ref uuid, had int, "left" int) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('item_ref', ref, 'had', had, 'left', "left") $$;
CREATE FUNCTION pg_temp.there(shop uuid) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(t.pieces || 'x' || t.price, ',' ORDER BY t.pieces DESC) FROM public.wholesale_trial('00000000-0000-0000-0000-0000000000a1', shop) t $$;
CREATE FUNCTION pg_temp.of(n int, k text) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$ SELECT id FROM public.wholesale_moves WHERE count_id = pg_temp.u(n) AND kind = k $$;
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'RAWAN', 'name', 'روان', 'debt_limit', 500000)), public.wholesale_save_shop(:'A', jsonb_build_object('id', :'DUHOK', 'name', 'دهوك', 'debt_limit', 500000));
SELECT setval('public.wholesale_seq', 100000);
CREATE TEMP TABLE before_trial AS SELECT coalesce(sum(delta_stock), 0)::int AS n, (SELECT coalesce(sum(pieces), 0)::int FROM public.stock_exit_months(:'A', 1) WHERE kind = 'sold') AS sold FROM public.inventory_ledger;

SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.list(1201, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 24, 18000), pg_temp.li(:'SHIRT', 12, 12000, :'M')), '{"trial": true, "off": 5000, "due_days": 14}')->>'ok', 'true', 'goods left on trial');
RESET ROLE;
SELECT pg_temp.eq((SELECT kind || '/' || amount || '/' || off || '/' || coalesce(due_on::text, 'no day') FROM public.wholesale_moves WHERE id = pg_temp.u(1201)), 'trial/576000/0/no day', 'worth something, with no discount and no day');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ',' || pg_temp.stock(:'M') || ',' || pg_temp.bal(:'RAWAN'), '76,28,0', 'they left the shelf and nothing is owed');
SELECT pg_temp.eq(pg_temp.there(:'RAWAN'), '24x18000,12x12000', 'and they stand at the shop');
SELECT pg_temp.eq((SELECT coalesce(sum(pieces), 0)::int FROM public.stock_exit_months(:'A', 1) WHERE kind = 'sold') - (SELECT sold FROM before_trial), 0, 'the stock page does not call them sold');
SELECT pg_temp.eq(pg_temp.list(1201, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 24, 18000), pg_temp.li(:'SHIRT', 6, 12000, :'M')), '{"rev": 1}')->>'ok', 'true', 'a trial list can change before it leaves');
SELECT pg_temp.eq((SELECT kind FROM public.wholesale_moves WHERE id = pg_temp.u(1201)) || pg_temp.stock(:'M') || pg_temp.there(:'RAWAN'), 'trial3424x18000,6x12000', 'and stays a trial list');
SELECT pg_temp.ago(1201, 9);
SELECT pg_temp.eq(public.wholesale_account(:'A', :'RAWAN')->'trial_since', jsonb_build_object('day', public.wholesale_today() - 9, 'counted', false), 'nine days and nobody counted');
SELECT pg_temp.eq(pg_temp.count(1210, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 24, 20)))->>'reason', 'changed', 'every kind has to be counted');
SELECT pg_temp.eq(pg_temp.count(1210, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 23, 20), pg_temp.ct(:'M', 6, 6)))->>'reason', 'changed', 'and against what is really there');
SELECT pg_temp.fails(format('SELECT pg_temp.count(1210, %L, jsonb_build_array(pg_temp.ct(%L, 24, 25), pg_temp.ct(%L, 6, 6)))', :'RAWAN', :'WEAVER', :'M'), '22023', 'more left than there was');
SELECT pg_temp.eq(pg_temp.count(1210, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 24, 24), pg_temp.ct(:'M', 6, 6)))->>'reason', 'nothing', 'everything still there: nothing to write');
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.count(1210, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 24, 14), pg_temp.ct(:'M', 6, 6)))->>'ok', 'true', 'ten sold');
SELECT pg_temp.eq(pg_temp.count(1210, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 24, 14), pg_temp.ct(:'M', 6, 6)))->>'ok', 'true', 'the same count sent twice');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN') || ',' || pg_temp.there(:'RAWAN') || ',' || pg_temp.stock(:'WEAVER'), '180000,14x18000,6x12000,76', 'only what was sold is owed, once, and the shelf did not move');
SELECT pg_temp.eq((SELECT coalesce(sum(pieces), 0)::int FROM public.stock_exit_months(:'A', 1) WHERE kind = 'sold') - (SELECT sold FROM before_trial), 10, 'now the stock page calls ten sold');
SELECT pg_temp.eq((SELECT sum(m.sold)::int FROM (SELECT sold_30d AS sold FROM public.stock_pulse_rows(:'A') WHERE product_id = :'WEAVER' AND variant_id IS NULL) m), (SELECT -sum(delta_stock)::int FROM public.inventory_ledger WHERE product_id = :'WEAVER' AND reason LIKE 'wholesale:%')
                + (SELECT sum(l.qty)::int FROM public.wholesale_lines l JOIN public.wholesale_moves m ON m.id = l.move_id WHERE m.kind = 'sold' AND m.voided_at IS NULL AND l.product_id = :'WEAVER'), 'and the Stock tab counts them as demand');
SELECT pg_temp.eq((public.wholesale_paper(:'A', pg_temp.of(1210, 'sold')) - ARRAY['id','at','shop','lines','note','rev','cartons','carrier','stage','off','method','due_on']), jsonb_build_object('kind', 'sold', 'day', public.wholesale_today(), 'amount', 180000, 'voided', false, 'list_no', NULL, 'before', 0, 'paid', 0, 'after', 180000, 'closed', NULL, 'returned', false, 'counted', false), 'the paper of what was sold');
SELECT pg_temp.eq(public.wholesale_account(:'A', :'RAWAN')->'trial_since'->>'counted', 'true', 'counted today');
SELECT pg_temp.eq(pg_temp.list(1201, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 30, 18000)), '{"rev": 2}')->>'reason', 'counted', 'the list is locked by the count');
SELECT pg_temp.eq(pg_temp.void(1201, true)->>'reason', 'counted', 'and cannot be crossed out');
-- A second visit: two more sold, and he takes the rest home.
SELECT pg_temp.eq(pg_temp.count(1211, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 14, 12), pg_temp.ct(:'M', 6, 6)), true)->>'ok', 'true', 'two more, and the rest back');
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN') || ',' || coalesce(pg_temp.there(:'RAWAN'), 'nothing') || ',' || pg_temp.stock(:'WEAVER') || ',' || pg_temp.stock(:'M'), '216000,nothing,88,40', 'the rest is on the shelf again');
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1210, 'sold'), true)->>'reason', 'newer', 'the newest count goes first');
UPDATE public.products SET stock_quantity = 5 WHERE id = :'WEAVER';
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1211, 'sold'), true)->>'reason', 'short', 'what came back was sold online meanwhile');
UPDATE public.products SET stock_quantity = 88 WHERE id = :'WEAVER';
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1211, 'tback'), true)->>'ok', 'true', 'crossed out from either of its lines');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN') || ',' || pg_temp.there(:'RAWAN') || ',' || pg_temp.stock(:'WEAVER') || ',' || pg_temp.stock(:'M'), '180000,14x18000,6x12000,76,34', 'the whole count is gone');
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1211, 'sold'), false)->>'ok', 'true', 'and back');
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN') || ',' || coalesce(pg_temp.there(:'RAWAN'), 'nothing') || ',' || pg_temp.stock(:'WEAVER'), '216000,nothing,88', 'whole');
SELECT public.wholesale_void(:'A', pg_temp.of(1211, 'sold'), true);
-- More goods at a new price: what stands there is billed at the newest one.
SELECT pg_temp.list(1202, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 12, 19000)), '{"trial": true}');
SELECT pg_temp.eq(pg_temp.there(:'RAWAN'), '26x19000,6x12000', 'the newest price');
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1211, 'sold'), false)->>'ok', 'true', 'the old count comes back');
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN') || ',' || pg_temp.there(:'RAWAN'), '218000,12x19000', 'at the price the goods have now');
SELECT public.wholesale_void(:'A', pg_temp.of(1211, 'sold'), true);
SELECT pg_temp.count(1212, :'RAWAN', jsonb_build_array(pg_temp.ct(:'WEAVER', 26, 1), pg_temp.ct(:'M', 6, 6)));
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1211, 'sold'), false)->>'reason', 'newer', 'an old count cannot come back over a newer one');
-- Sold goods can come back like any others: at the price of their count.
SELECT pg_temp.eq(pg_temp.back(1220, :'RAWAN', jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'qty', 26)))->>'amount', '493000', 'the newest count first: 25 at 19,000 and 1 at 18,000');
SELECT pg_temp.eq(public.wholesale_void(:'A', pg_temp.of(1212, 'sold'), true)->>'reason', 'returned', 'a count whose goods came back waits for the return');
SELECT pg_temp.eq((SELECT coalesce(sum(pieces), 0)::int FROM public.stock_exit_months(:'A', 1) WHERE kind = 'sold') - (SELECT sold FROM before_trial), 9, '35 sold less 26 that came back');
SELECT pg_temp.void(1220, true);
-- A product deleted while it stands at a shop is still counted.
INSERT INTO public.products (id, tenant_id, name, price, cost, stock_quantity) VALUES ('10000000-0000-0000-0000-0000000000d1', :'A', 'Gone', 30000, 9000, 12);
SELECT pg_temp.list(1203, :'DUHOK', jsonb_build_array(pg_temp.li('10000000-0000-0000-0000-0000000000d1', 12, 15000)), '{"trial": true}');
DELETE FROM public.products WHERE id = '10000000-0000-0000-0000-0000000000d1';
SELECT pg_temp.eq((SELECT (x->>'name') || (x->>'pieces') || coalesce(x->>'product_id', '-') FROM jsonb_array_elements(public.wholesale_account(:'A', :'DUHOK')->'trial') x), 'Gone12-', 'still there');
SELECT pg_temp.eq(pg_temp.count(1213, :'DUHOK', jsonb_build_array(pg_temp.ct('10000000-0000-0000-0000-0000000000d1', 12, 7)), true)->>'ok', 'true', 'counted');
SELECT pg_temp.eq(pg_temp.bal(:'DUHOK') || coalesce(pg_temp.there(:'DUHOK'), '-'), '75000-', 'and billed');
SELECT pg_temp.pay(1221, :'DUHOK', 75000);
SELECT pg_temp.list(1204, :'DUHOK', jsonb_build_array(pg_temp.li(:'IDENTITY', 12, 15000)), '{"trial": true}');
SELECT pg_temp.eq(public.wholesale_mark_shop(:'A', :'DUHOK', 'archive')->>'reason', 'not_clean', 'a shop with goods on trial stays in sight');
SELECT pg_temp.eq((SELECT (x->>'trial_pieces') || '/' || (x->>'trial_value') || '/' || (x->>'trial_since' = public.wholesale_today()::text) FROM jsonb_array_elements(public.wholesale_home(:'A')->'shops') x WHERE x->>'id' = :'DUHOK'), '12/180000/true', 'the shops page knows');
SELECT pg_temp.eq((SELECT (x->>'at_shops')::int FROM jsonb_array_elements(public.wholesale_goods(:'A')->'items') x WHERE x->>'product_id' = :'IDENTITY'), (SELECT sum(pieces)::int FROM public.wholesale_trial(:'A', NULL) WHERE product_id = :'IDENTITY'), 'and so does the goods page');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_count(%L, gen_random_uuid(), %L, %L)', :'B', :'RAWAN', '[{}]'), '42501', 'another merchant');

-- 13. The shop's own page -----------------------------------------------------------
UPDATE public.wholesale_settings SET price_percent = 50, big_off = 1000, bulk_dozens = 3, bulk_off = 500 WHERE tenant_id = :'A';
DELETE FROM public.wholesale_prices WHERE tenant_id = :'A';
INSERT INTO public.wholesale_prices (tenant_id, product_id, price, keep_online) VALUES (:'A', :'WEAVER', 18500, 10);
UPDATE public.products SET stock_quantity = 100, reserved_quantity = 4 WHERE id = :'WEAVER';
UPDATE public.products SET stock_quantity = 7 WHERE id = :'IDENTITY';
UPDATE public.products SET stock_quantity = 0 WHERE id = :'VOLARIS';
SET ROLE authenticated;
CREATE TEMP TABLE key AS SELECT public.wholesale_set_link(:'A', :'RAWAN', 'open')->>'code' AS code;
SELECT pg_temp.eq((SELECT code ~ '^[0-9a-f]{24}$' FROM key), true, 'a key of 24 letters');
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'RAWAN', 'open')->>'code', (SELECT code FROM key), 'asked twice, the same key');
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'RAWAN', 'sent')->>'ok', 'true', 'sent');
SELECT pg_temp.eq(public.wholesale_account(:'A', :'RAWAN')->'shop'->>'link_code', (SELECT code FROM key), 'on its page for who may write');
SELECT pg_temp.fails(format('SELECT public.wholesale_link_open(%L, %L)', :'A', 'x'), '42501', 'the page itself is for the store''s server');
SELECT pg_temp.fails(format('SELECT public.wholesale_link_say(%L, %L, ''agree'', 1)', :'A', 'x'), '42501', 'and so are its words');
SELECT pg_temp.fails(format('SELECT public.wholesale_link_ask(%L, %L, gen_random_uuid(), ''[]'')', :'A', 'x'), '42501', 'and its lists');
RESET ROLE;
SELECT set_config('test.rights', 'system.financials.view', false);
SELECT pg_temp.eq(public.wholesale_account(:'A', :'RAWAN')->'shop'->>'link_code', NULL, 'a support look does not get the key');
SELECT pg_temp.eq(public.wholesale_account(:'A', :'RAWAN')->'shop'->>'link', 'open', 'only that there is one');
SELECT set_config('test.rights', :'RIGHTS', false);
GRANT SELECT ON key TO service_role;

BEGIN;
SET LOCAL ROLE service_role;
CREATE TEMP TABLE page AS SELECT public.wholesale_link_open(:'A', (SELECT code FROM key)) AS j;
SELECT pg_temp.eq((SELECT (j->>'balance')::bigint FROM page), 180000 + 25 * 19000::bigint, 'it sees its number');
SELECT pg_temp.eq((SELECT j::text ~* 'cost|debt_limit|keep_online|"free"' FROM page), false, 'and never a cost, a limit or our shelf');
SELECT pg_temp.eq((SELECT string_agg((g->>'name') || ' ' || (g->>'price') || ' ' || (g->>'bulk_price') || ' ' || (g->>'dozens') || ' ' || (g->>'in_stock'), '; ' ORDER BY g->>'name') FROM page, jsonb_array_elements(j->'goods') g WHERE g->>'name' IN ('Weaver', 'Identity', 'Volaris')), 'Identity 19250 18750 0 true; Weaver 18500 18000 7 true', 'its prices, the dozens left after what is kept online, and not what is sold out and it never had');
SELECT pg_temp.eq((SELECT sum((t->>'pieces')::int)::int FROM page, jsonb_array_elements(j->'trial') t), 7, 'the goods it has on trial');
SELECT pg_temp.eq(public.wholesale_link_open(:'A', 'ffffffffffffffffffffffff'), NULL, 'a wrong key opens nothing');
SELECT pg_temp.eq(public.wholesale_link_open(:'B', (SELECT code FROM key)), NULL, 'nor does the right key at another store');
SELECT pg_temp.eq(public.wholesale_link_say(:'A', (SELECT code FROM key), 'seen')->>'ok', 'true', 'it looked');
SELECT pg_temp.eq(public.wholesale_link_say(:'A', (SELECT code FROM key), 'agree', 1)->>'reason', 'changed', 'it agrees only on the number that stands');
SELECT pg_temp.eq(public.wholesale_link_say(:'A', (SELECT code FROM key), 'differ', 655000)->>'ok', 'true', 'it says the number is wrong');
SELECT pg_temp.eq(public.wholesale_link_say(:'A', (SELECT code FROM key), 'differ', 655000)->>'ok', 'true', 'twice');
COMMIT;
SELECT pg_temp.eq((SELECT string_agg(type || ' ' || entity_label || ' ' || (payload->>'amount'), ';') FROM public.notifications), 'wholesale.differs روان 655000', 'the merchant hears it once');
SELECT pg_temp.eq((SELECT (x->>'differs_on') = public.wholesale_today()::text FROM jsonb_array_elements(public.wholesale_home(:'A')->'shops') x WHERE x->>'id' = :'RAWAN'), true, 'and sees it on the shops page');
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.eq(public.wholesale_link_say(:'A', (SELECT code FROM key), 'agree', 655000)->>'ok', 'true', 'they sorted it out');
SELECT pg_temp.eq(public.wholesale_link_say(:'A', (SELECT code FROM key), 'agree', 655000)->>'ok', 'true', 'pressed twice');
COMMIT;
SELECT pg_temp.eq((SELECT settled_by || settled_balance || (settled_on = public.wholesale_today()) || (differs_at IS NULL) || (link_seen_at IS NOT NULL) FROM public.wholesale_shops WHERE id = :'RAWAN'), 'shop655000truetruetrue', 'settled by the shop');
SELECT pg_temp.eq((SELECT count(*)::int FROM public.notifications WHERE type = 'wholesale.agreed'), 1, 'told once');

BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18500)))->>'reason', 'price', 'three dozens have the lower price: it saw an old one');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'THEIRS', 12, 500)))->>'reason', 'gone', 'a product of another store');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'VOLARIS', 12, 21500)))->>'reason', 'gone', 'sold out meanwhile');
SELECT pg_temp.fails(format('SELECT public.wholesale_link_ask(%L, %L, %L, %L)', :'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'WEAVER', 13, 18500))), '22023', 'thirteen is not a dozen');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18000), pg_temp.li(:'IDENTITY', 12, 19250)), ' بسرعة ')->>'ok', 'true', 'it sends a list');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18000)))->>'ok', 'true', 'sent twice, written once');
SELECT pg_temp.eq((SELECT count(*)::int FROM jsonb_array_elements(public.wholesale_link_open(:'A', (SELECT code FROM key))->'asks') a WHERE (a->>'waiting')::boolean), 1, 'and it sees it waiting');
COMMIT;
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN') || ',' || pg_temp.stock(:'WEAVER'), '655000,100', 'nothing moved yet');
SELECT pg_temp.eq(public.wholesale_mark_shop(:'A', :'RAWAN', 'archive')->>'reason', 'not_clean', 'a shop that waits for an answer stays in sight');
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_asks_waiting(:'A'), 1, 'the number in the menu');
SELECT pg_temp.eq((SELECT (a->'shop'->>'name') || jsonb_array_length(a->'lines') || (a->>'note') FROM jsonb_array_elements(public.wholesale_lists(:'A')->'asks') a), 'روان2بسرعة', 'in its lane');
SELECT pg_temp.eq(public.wholesale_answer_ask(:'A', pg_temp.u(1301), 'decline')->>'ok', 'true', 'declined');
SELECT pg_temp.eq(pg_temp.list(1302, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18000)), jsonb_build_object('ask_id', pg_temp.u(1301)))->>'reason', 'answered', 'a declined list is not accepted');
SELECT pg_temp.eq(public.wholesale_answer_ask(:'A', pg_temp.u(1301), 'wait')->>'ok', 'true', 'and undone');
SELECT pg_temp.eq(pg_temp.list(1302, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18000), pg_temp.li(:'IDENTITY', 7, 19250)), jsonb_build_object('ask_id', pg_temp.u(1301)))->>'ok', 'true', 'accepted with what there is');
SELECT pg_temp.eq(pg_temp.list(1302, :'RAWAN', jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18000), pg_temp.li(:'IDENTITY', 7, 19250)), jsonb_build_object('ask_id', pg_temp.u(1301)))->>'ok', 'true', 'pressed twice');
SELECT pg_temp.eq(public.wholesale_answer_ask(:'A', pg_temp.u(1301), 'decline')->>'reason', 'answered', 'too late to decline');
SELECT pg_temp.eq(public.wholesale_asks_waiting(:'A'), 0, 'nothing waits');
SELECT pg_temp.fails(format('SELECT public.wholesale_answer_ask(%L, %L, ''decline'')', :'B', pg_temp.u(1301)), '42501', 'another merchant');
RESET ROLE;
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.eq((SELECT (l->>'stage') || (l->'cut')::text FROM jsonb_array_elements(public.wholesale_link_open(:'A', (SELECT code FROM key))->'lists') l WHERE l->>'id' = pg_temp.u(1302)::text), 'pack[{"name": "Identity", "missing": 5}]', 'the shop sees the step and what was cut');
SELECT pg_temp.eq(public.wholesale_link_drop_ask(:'A', (SELECT code FROM key), pg_temp.u(1301))->>'reason', 'answered', 'too late to take it back');
COMMIT;
SELECT pg_temp.void(1302, true);
SELECT pg_temp.eq(public.wholesale_answer_ask(:'A', pg_temp.u(1301), 'wait')->>'ok', 'true', 'the list crossed out, the ask waits again');
SELECT pg_temp.eq(pg_temp.void(1302, false)->>'ok', 'true', 'the list back');
SELECT pg_temp.eq(public.wholesale_asks_waiting(:'A'), 0, 'and the ask is answered');
SELECT pg_temp.void(1302, true);
UPDATE public.products SET stock_quantity = 1000 WHERE id = :'WEAVER';
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1310 + g), jsonb_build_array(pg_temp.li(:'WEAVER', 12, 18500))) FROM generate_series(1, 5) g;
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1316), jsonb_build_array(pg_temp.li(:'WEAVER', 12, 18500)))->>'reason', 'many', 'five waiting are enough');
SELECT pg_temp.eq(public.wholesale_link_drop_ask(:'A', (SELECT code FROM key), pg_temp.u(1311))->>'ok', 'true', 'it takes one back');
COMMIT;
UPDATE public.wholesale_asks SET status = 'dropped' WHERE status = 'waiting';
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'RAWAN', 'close')->>'code', NULL, 'closed');
SELECT pg_temp.eq(public.wholesale_link_open(:'A', (SELECT code FROM key)), NULL, 'a closed link opens nothing');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1317), jsonb_build_array(pg_temp.li(:'WEAVER', 12, 18500)))->>'reason', 'closed', 'and sends nothing');
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'RAWAN', 'open')->>'code', (SELECT code FROM key), 'opened again, the same link');
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'RAWAN', 'new')->>'code' <> (SELECT code FROM key), true, 'a new one');
SELECT pg_temp.eq(public.wholesale_link_open(:'A', (SELECT code FROM key)), NULL, 'the old one is dead');
UPDATE key SET code = (SELECT link_code FROM public.wholesale_shops WHERE id = :'RAWAN');
UPDATE public.tenants SET locked = true WHERE id = :'A';
SELECT pg_temp.eq(public.wholesale_link_open(:'A', (SELECT code FROM key)), NULL, 'closed while the merchant''s bill is unpaid');
UPDATE public.tenants SET locked = false, wholesale_on = false WHERE id = :'A';
SELECT pg_temp.eq(public.wholesale_link_open(:'A', (SELECT code FROM key)), NULL, 'and while wholesale is off');
UPDATE public.tenants SET wholesale_on = true WHERE id = :'A';
SELECT pg_temp.eq(public.wholesale_link_open(:'A', (SELECT code FROM key)) IS NOT NULL, true, 'open');

-- 14. The dollar ---------------------------------------------------------------------
-- The same numbers as packages/shared/src/wholesale.test.ts.
CREATE FUNCTION pg_temp.prices() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(i.price || '/' || coalesce(i.cost::text, '-'), ' ' ORDER BY i.name, i.variant_name) FROM public.wholesale_items('00000000-0000-0000-0000-0000000000a1') i WHERE i.name IN ('Weaver', 'Identity', 'Volaris', 'Shirt') $$;
UPDATE public.products SET cost = 11005 WHERE id = :'WEAVER';
SELECT pg_temp.eq(pg_temp.prices(), '19250/14200 13500/8000 12500/7000 21500/- 18500/11005', 'before the first rate');
CREATE TEMP TABLE debts AS SELECT pg_temp.bal(:'RAWAN') AS n;
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_save_rate(:'A', pg_temp.u(1401), 1500, NULL)->>'ok', 'true', 'the first rate');
SELECT pg_temp.eq(public.wholesale_save_rate(:'A', pg_temp.u(1401), 1500, NULL)->>'ok', 'true', 'sent twice');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.prices(), '19250/14200 13500/8000 12500/7000 21500/- 18500/11005', 'moves nothing');
SELECT pg_temp.eq(public.wholesale_save_rate(:'A', pg_temp.u(1402), 1530, 1490)->>'reason', 'changed', 'someone wrote another rate meanwhile');
SELECT pg_temp.eq(public.wholesale_save_rate(:'A', pg_temp.u(1402), 1530, 1500)->>'costs', '4', 'the dollar went up');
SELECT pg_temp.eq(pg_temp.prices(), '19750/14485 13750/8160 12750/7140 22000/- 18750/11225', 'the prices and the costs went with it');
SELECT pg_temp.eq(pg_temp.bal(:'RAWAN'), (SELECT n FROM debts), 'no debt moved');
SELECT pg_temp.eq(public.wholesale_undo_rate(:'A', pg_temp.u(1401))->>'reason', 'changed', 'the newest rate goes first');
-- Small steps do not get lost in the rounding, and the way back is exact.
SELECT public.wholesale_save_rate(:'A', pg_temp.u(1410 + g), 1530 + 2 * g, 1530 + 2 * (g - 1), true, false) FROM generate_series(1, 10) g;
SELECT pg_temp.eq(pg_temp.prices(), '20000/14485 14000/8160 13000/7140 22250/- 19000/11225', 'ten days of two dinars');
SELECT public.wholesale_undo_rate(:'A', pg_temp.u(1410 + g)) FROM generate_series(10, 1, -1) g;
SELECT pg_temp.eq(pg_temp.prices(), '19750/14485 13750/8160 12750/7140 22000/- 18750/11225', 'taken back one by one');
-- A price he writes now is written at today's dollar; one he did not touch keeps its own.
SELECT pg_temp.eq(public.wholesale_save_prices(:'A', NULL, jsonb_build_array(jsonb_build_object('product_id', :'WEAVER', 'price', 18750, 'keep_online', 3), jsonb_build_object('product_id', :'VOLARIS', 'price', 23000)))->>'ok', 'true', 'two rows sent');
SELECT pg_temp.eq((SELECT string_agg(price || '@' || at_rate, ',' ORDER BY price) FROM public.wholesale_prices), '18500@1500,23000@1530', 'each with its dollar');
UPDATE public.products SET cost = 15000 WHERE id = :'IDENTITY';
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_undo_rate(:'A', pg_temp.u(1402))->>'ok', 'true', 'the rate was wrong');
SELECT pg_temp.eq(public.wholesale_undo_rate(:'A', pg_temp.u(1402))->>'ok', 'true', 'undone twice');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.prices(), '19250/15000 13500/8000 12500/7000 23000/- 18500/11005', 'all as before, but the price and the cost written since are his');
-- He watches the dollar but the prices stay; later they catch up with all of it.
SELECT public.wholesale_save_rate(:'A', pg_temp.u(1403), 1600, 1500, false, true);
SELECT pg_temp.eq(pg_temp.prices(), '19250/15000 13500/8000 12500/7000 23000/- 18500/11005', 'not following');
SELECT public.wholesale_save_rate(:'A', pg_temp.u(1404), 1650, 1600, true, false);
SELECT pg_temp.eq(pg_temp.prices(), '21250/15000 14750/8000 13750/7000 25250/- 20250/11005', 'ten percent in one step');
SELECT public.wholesale_save_prices(:'A', '{"price_percent": 60, "big_off": 1000, "bulk_dozens": 3, "bulk_off": 500}', NULL);
SELECT pg_temp.eq(pg_temp.prices(), '23000/15000 16250/8000 15000/7000 25250/- 20250/11005', 'a new percent is written at today''s dollar');
SELECT public.wholesale_undo_rate(:'A', pg_temp.u(1404)), public.wholesale_undo_rate(:'A', pg_temp.u(1403)), public.wholesale_undo_rate(:'A', pg_temp.u(1401));
SELECT pg_temp.eq(pg_temp.prices(), '23000/15000 16250/8000 15000/7000 23000/- 18500/11005', 'and stays when the rates go');
SELECT pg_temp.eq((SELECT usd_rate IS NULL AND price_rate IS NULL AND percent_rate IS NULL FROM public.wholesale_settings WHERE tenant_id = :'A') AND NOT EXISTS (SELECT 1 FROM public.wholesale_prices WHERE at_rate IS NOT NULL), true, 'as if no rate was ever written');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_rate(%L, gen_random_uuid(), 15, NULL)', :'A'), '22023', 'not a dollar');
SELECT set_config('test.rights', 'system.financials.view,system.financials.edit', false);
SELECT public.wholesale_save_rate(:'A', pg_temp.u(1405), 1500, NULL, true, false);
SELECT pg_temp.fails(format('SELECT public.wholesale_save_rate(%L, gen_random_uuid(), 1600, 1500, true, true)', :'A'), '42501', 'who may not see costs may not move them');
SELECT set_config('test.rights', :'RIGHTS', false);
-- A list gets the price of the day.
SELECT pg_temp.eq((SELECT string_agg(public.wholesale_price_for(20000, 15000, x.special, x.level, x.pieces, r)::text, ',' ORDER BY x.n)
    FROM public.wholesale_rules(:'A') r, (VALUES (1, NULL::int, 'small', 12), (2, NULL, 'small', 36), (3, NULL, 'big', 12), (4, NULL, 'big', 36), (5, 16000, 'big', 36)) x(n, special, level, pieces)), '20000,19500,19000,18500,16000', 'small, many, big, both, agreed');
SELECT pg_temp.eq((SELECT public.wholesale_price_for(15250, 15000, NULL, 'big', 36, r) || ',' || public.wholesale_price_for(14000, 15000, NULL, 'big', 36, r) FROM public.wholesale_rules(:'A') r), '15000,14000', 'never under the cost by itself');

-- The parts of round two stay closed to members.
SET ROLE authenticated;
SELECT pg_temp.fails(format('SELECT public.%s', x.call), '42501', x.call) FROM (VALUES
    ('wholesale_adds(''list'', 1)'), ('wholesale_rules(NULL)'), ('wholesale_items(NULL)'), ('wholesale_plain_price(1, 1, 1, 1, NULL)'), ('wholesale_price_for(1, 1, 1, ''big'', 1, NULL)'),
    ('wholesale_trial(NULL, NULL)'), ('wholesale_trial_since(NULL, NULL)'), ('wholesale_counted_after(NULL)'), ('wholesale_waiting_asks(NULL, NULL)'), ('wholesale_void_count(NULL, NULL, NULL, true)'),
    ('wholesale_put_costs(NULL, ''[]'', true)'), ('wholesale_link_shop(NULL, NULL)'), ('wholesale_link_goods(NULL, NULL)'), ('wholesale_link_drop_ask(NULL, NULL, NULL)'), ('wholesale_tell(NULL, NULL, NULL, NULL, NULL)')) x(call);
SELECT pg_temp.fails('SELECT 1 FROM public.wholesale_asks', '42501', 'the table of what shops sent');
SELECT pg_temp.fails('SELECT 1 FROM public.wholesale_rates', '42501', 'and the rates');
RESET ROLE;

-- 15. The shutter ---------------------------------------------------------------------
CREATE FUNCTION pg_temp.page() RETURNS jsonb LANGUAGE sql AS $$ SELECT public.wholesale_link_open('00000000-0000-0000-0000-0000000000a1', (SELECT code FROM key)) $$;
SELECT pg_temp.eq(pg_temp.page()->'shut', 'null'::jsonb, 'up');
SELECT pg_temp.eq(public.wholesale_home(:'A')->'shut', 'null'::jsonb, 'and his pages say nothing');
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_set_shutter(:'A', now() + interval '1 hour')->>'ok', 'true', 'pulled down');
RESET ROLE;
SELECT pg_temp.eq(jsonb_array_length(pg_temp.page()->'goods'), 0, 'no goods and no prices');
SELECT pg_temp.eq((pg_temp.page()->'shut'->>'until')::timestamptz > now() + interval '59 minutes', true, 'the time it reads');
SELECT pg_temp.eq((pg_temp.page()->>'balance')::bigint, pg_temp.bal(:'RAWAN'), 'its account is still there');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1501), jsonb_build_array(pg_temp.li(:'WEAVER', 12, 18500)))->>'reason', 'shut', 'no list slips out at yesterday''s price');
SELECT pg_temp.eq(public.wholesale_link_ask(:'A', (SELECT code FROM key), pg_temp.u(1301), jsonb_build_array(pg_temp.li(:'WEAVER', 36, 18000)))->>'ok', 'true', 'one that was written before is still written');
CREATE TEMP TABLE down AS SELECT shut_at FROM public.wholesale_settings WHERE tenant_id = :'A';
SELECT public.wholesale_set_shutter(:'A', now() + interval '2 hours');
SELECT pg_temp.eq((SELECT c.shut_at = d.shut_at AND c.shut_until > now() + interval '1 hour 59 minutes' FROM public.wholesale_settings c, down d WHERE c.tenant_id = :'A'), true, 'one more hour, down since the same moment');
UPDATE public.wholesale_settings SET shut_until = now() - interval '1 minute' WHERE tenant_id = :'A';
SELECT pg_temp.eq(pg_temp.page()->'shut', '{"until": null}'::jsonb, 'past its time it says soon');
SELECT pg_temp.eq(jsonb_array_length(pg_temp.page()->'goods'), 0, 'and still shows no price: only he lifts it');
SELECT pg_temp.fails(format('SELECT public.wholesale_set_shutter(%L, now() - interval ''1 minute'')', :'A'), '22023', 'until yesterday');
SELECT pg_temp.fails(format('SELECT public.wholesale_set_shutter(%L, now() + interval ''4 days'')', :'A'), '22023', 'nor for a week');
SELECT pg_temp.fails(format('SELECT public.wholesale_set_shutter(%L, NULL)', :'B'), '42501', 'another merchant''s');
SELECT set_config('test.rights', 'system.financials.view', false);
SELECT pg_temp.fails(format('SELECT public.wholesale_set_shutter(%L, NULL)', :'A'), '42501', 'who only looks');
SELECT set_config('test.rights', :'RIGHTS', false);
SELECT pg_temp.eq(public.wholesale_set_shutter(:'A')->>'ok', 'true', 'lifted');
SELECT pg_temp.eq(jsonb_array_length(pg_temp.page()->'goods') > 0 AND pg_temp.page()->'shut' = 'null'::jsonb, true, 'the goods are back');

-- 16. A debt in steps ------------------------------------------------------------------
\set SALAM '40000000-0000-0000-0000-000000000016'
CREATE FUNCTION pg_temp.plan() RETURNS text LANGUAGE sql AS $$
  SELECT s.still || ' late ' || s.late || coalesce(' next ' || s.next_amount || ' in ' || s.next_on - public.wholesale_today(), ' done') FROM public.wholesale_plan_state('00000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000016') s $$;
CREATE FUNCTION pg_temp.weeks_later(n int) RETURNS void LANGUAGE sql AS $$ UPDATE public.wholesale_plans SET first_on = first_on - 7 * n $$;
CREATE FUNCTION pg_temp.home_of(what text) RETURNS text LANGUAGE sql AS $$
  SELECT x->>what FROM jsonb_array_elements(public.wholesale_home('00000000-0000-0000-0000-0000000000a1')->'shops') x WHERE x->>'id' = '40000000-0000-0000-0000-000000000016' $$;
SELECT public.wholesale_today() AS "TODAY" \gset
SELECT public.wholesale_save_shop(:'A', jsonb_build_object('id', :'SALAM', 'name', 'محل السلام', 'debt_limit', 9000000, 'open_amount', 4000000, 'open_days', 90));
SELECT pg_temp.eq(pg_temp.home_of('late'), '4000000', 'ninety days old, all of it late');
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_save_plan(:'A', pg_temp.u(1601), :'SALAM', 3900000, 500000, :'TODAY'::date + 2)->>'reason', 'changed', 'not the number that stands there');
SELECT pg_temp.eq(public.wholesale_save_plan(:'A', pg_temp.u(1601), :'SALAM', 4000000, 500000, :'TODAY'::date + 2)->>'ok', 'true', 'eight steps');
SELECT pg_temp.eq(public.wholesale_save_plan(:'A', pg_temp.u(1601), :'SALAM', 4000000, 500000, :'TODAY'::date + 2)->>'ok', 'true', 'sent twice');
RESET ROLE;
SELECT pg_temp.eq((SELECT count(*)::int FROM public.wholesale_plans), 1, 'written once');
SELECT pg_temp.eq(pg_temp.plan(), '4000000 late 0 next 500000 in 2', 'the first step in two days');
SELECT pg_temp.eq(pg_temp.home_of('late'), '4000000', 'nobody said yes yet: still late');
CREATE TEMP TABLE salam AS SELECT public.wholesale_set_link(:'A', :'SALAM', 'open')->>'code' AS code;
GRANT SELECT ON salam TO service_role, authenticated;
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.eq((SELECT p->>'step' || ' ' || coalesce(p->>'agreed_on', 'waits') FROM (SELECT public.wholesale_link_open(:'A', (SELECT code FROM salam))->'plan' AS p) x), '500000 waits', 'the shop reads it on its page');
SELECT pg_temp.eq(public.wholesale_link_plan(:'A', (SELECT code FROM key), pg_temp.u(1601))->>'reason', 'changed', 'another shop cannot say yes for it');
SELECT pg_temp.eq(public.wholesale_link_plan(:'A', 'ffffffffffffffffffffffff', pg_temp.u(1601))->>'reason', 'closed', 'nor a wrong key');
SELECT pg_temp.eq(public.wholesale_link_plan(:'A', (SELECT code FROM salam), pg_temp.u(1601))->>'ok', 'true', 'it says yes');
SELECT pg_temp.eq(public.wholesale_link_plan(:'A', (SELECT code FROM salam), pg_temp.u(1601))->>'ok', 'true', 'pressed twice');
COMMIT;
SELECT pg_temp.eq((SELECT string_agg(entity_label || ' ' || (payload->>'amount') || ' ' || priority, ';') FROM public.notifications WHERE type = 'wholesale.plan'), 'محل السلام 500000 normal', 'the merchant hears it once');
SELECT pg_temp.eq((SELECT agreed_by FROM public.wholesale_plans), 'shop', 'by the shop');
SELECT pg_temp.eq(pg_temp.home_of('late') || (pg_temp.home_of('plan')::jsonb->>'still'), '04000000', 'nothing is late while it is kept');
SELECT pg_temp.eq((SELECT bool_or((m->>'late')::boolean) FROM jsonb_array_elements(public.wholesale_account(:'A', :'SALAM')->'moves') m), false, 'nor in its book');
-- The first step is paid on its day, a bit more than asked.
SELECT pg_temp.pay(1602, :'SALAM', 600000);
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 0 next 400000 in 9', 'the second step is already begun');
SELECT pg_temp.weeks_later(2);
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 400000 next 400000 in -5', 'two steps have passed, one was paid');
SELECT pg_temp.eq(pg_temp.home_of('late') || ' ' || (:'TODAY'::date - pg_temp.home_of('late_since')::date), '400000 5', 'late by the rest of one step, not by the whole debt');
-- A new list with its money in the hand is not a step. A new debt of its own is.
UPDATE public.products SET stock_quantity = 500 WHERE id = :'WEAVER';
SELECT pg_temp.list(1603, :'SALAM', jsonb_build_array(pg_temp.li(:'WEAVER', 12, 20000)), jsonb_build_object('pay', jsonb_build_object('id', pg_temp.u(1604), 'amount', 240000, 'method', 'cash')));
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 400000 next 400000 in -5', 'cash for new goods pays the new goods');
SELECT pg_temp.pay(1605, :'SALAM', 3000000);
SELECT pg_temp.eq(pg_temp.plan(), '400000 late 0 next 400000 in 37', 'far ahead: only the last step is left');
SELECT pg_temp.void(1605, true);
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 400000 next 400000 in -5', 'the payment was a mistake');
-- Goods that come back lower the debt, so they lower the stairs too.
UPDATE public.wholesale_moves SET amount = 1000000 WHERE shop_id = :'SALAM' AND kind = 'open';
SELECT pg_temp.eq(pg_temp.plan(), '400000 late 0 next 400000 in 37', 'never more than it owes');
UPDATE public.wholesale_moves SET amount = 4000000 WHERE shop_id = :'SALAM' AND kind = 'open';
SELECT pg_temp.pay(1606, :'SALAM', 3400000);
SELECT pg_temp.eq(pg_temp.plan(), '0 late 0 done', 'paid');
SELECT pg_temp.eq(pg_temp.home_of('plan'), NULL, 'off the shops page');
SELECT pg_temp.eq(public.wholesale_account(:'A', :'SALAM')->'plan'->>'still', '0', 'a week longer on the shop''s own');
UPDATE public.wholesale_moves SET day = day - 7 WHERE shop_id = :'SALAM' AND seq > (SELECT seq FROM public.wholesale_plans);
SELECT pg_temp.eq(public.wholesale_account(:'A', :'SALAM')->'plan', 'null'::jsonb, 'and then it is gone');
SELECT pg_temp.void(1606, true);
-- He drops it, brings it back, or makes another.
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_mark_plan(:'A', pg_temp.u(1601), 'close')->>'ok', 'true', 'dropped');
SELECT pg_temp.eq(pg_temp.home_of('late'), '3160000', 'the old debt is late again, as the book closes it: the oldest first');
SELECT pg_temp.eq(public.wholesale_mark_plan(:'A', pg_temp.u(1601), 'open')->>'ok', 'true', 'and back');
SELECT pg_temp.eq(pg_temp.home_of('late'), '400000', 'with what was paid on it');
SELECT pg_temp.eq(public.wholesale_save_plan(:'A', pg_temp.u(1607), :'SALAM', 3400000, 1000000, :'TODAY'::date, true)->>'ok', 'true', 'a shorter one, agreed face to face');
SELECT pg_temp.eq(public.wholesale_mark_plan(:'A', pg_temp.u(1601), 'open')->>'reason', 'changed', 'one plan at a time');
SELECT pg_temp.eq(public.wholesale_mark_plan(:'A', pg_temp.u(1607), 'wait')->>'ok', 'true', 'it did not say yes after all');
SELECT pg_temp.eq(pg_temp.home_of('plan')::jsonb->>'agreed_on', NULL, 'so it waits');
SELECT pg_temp.eq(public.wholesale_mark_plan(:'A', pg_temp.u(1607), 'agree')->>'ok', 'true', 'now it did');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_plan(%L, gen_random_uuid(), %L, 3400000, 4000000, %L)', :'A', :'SALAM', :'TODAY'), '22023', 'one step over the whole debt');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_plan(%L, gen_random_uuid(), %L, 3400000, 10000, %L)', :'A', :'SALAM', :'TODAY'), '22023', 'nor for six years');
SELECT pg_temp.fails(format('SELECT public.wholesale_mark_plan(%L, %L, ''close'')', :'B', pg_temp.u(1607)), '42501', 'another merchant');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 0 next 1000000 in 0', 'today is the first day, so not late');
SELECT pg_temp.weeks_later(3);
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 3000000 next 1000000 in -21', 'three weeks and nothing paid');
SELECT pg_temp.weeks_later(9);
SELECT pg_temp.eq(pg_temp.plan(), '3400000 late 3400000 next 1000000 in -84', 'never more than the debt, and nothing on top');

-- 17. What a debt lost ------------------------------------------------------------------
UPDATE public.wholesale_rates SET undone_at = now() WHERE undone_at IS NULL;
INSERT INTO public.wholesale_rates (id, tenant_id, at, rate, before, undone_at) VALUES
  (pg_temp.u(1701), :'A', now() - interval '60 days', 1500, '{}', NULL), (pg_temp.u(1702), :'A', now() - interval '20 days', 1600, '{}', NULL), (pg_temp.u(1703), :'A', now() - interval '10 days', 9999, '{}', now());
UPDATE public.wholesale_settings SET usd_rate = 1600 WHERE tenant_id = :'A';
SET ROLE authenticated;
CREATE TEMP TABLE melt AS SELECT public.wholesale_melt(:'A') AS j;
SELECT pg_temp.eq((SELECT (j->>'rate') || ' ' || (:'TODAY'::date - (j->>'rates_since')::date) FROM melt), '1600 60', 'today''s dollar, and since when he writes it');
SELECT pg_temp.eq((SELECT string_agg(DISTINCT (d->>'rate'), ',') FROM melt, jsonb_array_elements(j->'debts') d WHERE d->>'shop_id' = :'SALAM' AND (d->>'day')::date < :'TODAY'::date - 60), '1500', 'older than all of them: the first one');
SELECT pg_temp.eq((SELECT bool_and((d->>'rate')::int = 1600) FROM melt, jsonb_array_elements(j->'debts') d WHERE (d->>'day')::date > :'TODAY'::date - 20), true, 'a new debt has the dollar of now, and never one taken back');
SELECT pg_temp.eq((SELECT sum((d->>'owed')::bigint)::bigint FROM melt, jsonb_array_elements(j->'debts') d), (SELECT sum(b.owed)::bigint FROM public.wholesale_home(:'A') h, LATERAL (SELECT greatest((x->>'balance')::bigint, 0) AS owed FROM jsonb_array_elements(h->'shops') x) b), 'all that is owed, once');
SELECT pg_temp.eq((SELECT (j->>'piece_cost')::int BETWEEN 7000 AND 15000 FROM melt), true, 'what a piece costs, from what the shops took');
SELECT pg_temp.fails(format('SELECT public.wholesale_melt(%L)', :'B'), '42501', 'another merchant''s');
RESET ROLE;

-- 18. New goods -------------------------------------------------------------------------
UPDATE public.products SET category_id = '30000000-0000-0000-0000-000000000001' WHERE id IN (:'WEAVER', :'IDENTITY');
UPDATE public.products SET brand = ' Oud ' WHERE id = :'VOLARIS';
UPDATE public.products SET stock_quantity = 60 WHERE id IN (:'WEAVER', :'IDENTITY', :'VOLARIS');
SET ROLE authenticated;
CREATE TEMP TABLE told AS SELECT public.wholesale_fresh_open(:'A', ARRAY[:'IDENTITY'::uuid]) AS j;
SELECT pg_temp.eq((SELECT (s->>'pieces')::int > 0 FROM told, jsonb_array_elements(j->'shops') s WHERE s->>'id' = :'SALAM'), true, 'it bought another one of that kind');
SELECT pg_temp.eq((SELECT s->>'link_code' FROM told, jsonb_array_elements(j->'shops') s WHERE s->>'id' = :'SALAM'), (SELECT code FROM salam), 'with its key, for the message');
SELECT pg_temp.eq((SELECT string_agg(s->>'link', ',' ORDER BY s->>'link' DESC) FROM told, jsonb_array_elements(j->'shops') s WHERE s->>'id' IN (:'SALAM', :'DUHOK')), 'open,none', 'and who has no page yet');
SELECT pg_temp.eq((SELECT sum((s->>'pieces')::int)::int FROM jsonb_array_elements(public.wholesale_fresh_open(:'A', '{}')->'shops') s), 0, 'nothing picked, nobody named');
SELECT pg_temp.eq((SELECT j->'last' FROM told), 'null'::jsonb, 'nothing was told yet');
SELECT pg_temp.eq(public.wholesale_save_fresh(:'A', pg_temp.u(1801), jsonb_build_array(jsonb_build_object('product_id', :'IDENTITY'), jsonb_build_object('product_id', :'VOLARIS', 'variant_id', NULL)), ARRAY[:'RAWAN', :'SALAM']::uuid[])->>'ok', 'true', 'two perfumes for two shops');
SELECT pg_temp.eq(public.wholesale_save_fresh(:'A', pg_temp.u(1801), jsonb_build_array(jsonb_build_object('product_id', :'IDENTITY')), ARRAY[:'RAWAN']::uuid[])->>'ok', 'true', 'sent twice');
SELECT pg_temp.eq(public.wholesale_mark_fresh(:'A', pg_temp.u(1801), 'sent', :'SALAM')->>'ok', 'true', 'the message went to one');
SELECT pg_temp.eq((SELECT string_agg(coalesce(((s->>'sent_on')::date - :'TODAY'::date)::text, 'waits'), ',' ORDER BY s->>'sent_on') FROM jsonb_array_elements(public.wholesale_fresh_open(:'A')->'last'->'shops') s), '0,waits', 'one sent, one waits');
RESET ROLE;
CREATE FUNCTION pg_temp.fresh_on(code text) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(g->>'name', ',' ORDER BY g->>'name') FROM jsonb_array_elements(public.wholesale_link_open('00000000-0000-0000-0000-0000000000a1', code)->'goods') g WHERE (g->>'fresh')::boolean $$;
SELECT pg_temp.eq(pg_temp.fresh_on((SELECT code FROM salam)) || ';' || pg_temp.fresh_on((SELECT code FROM key)), 'Identity,Volaris;Identity,Volaris', 'new on both pages');
SELECT pg_temp.eq(pg_temp.fresh_on(public.wholesale_set_link(:'A', :'DUHOK', 'open')->>'code'), NULL, 'not on the page of a shop he did not pick');
SELECT pg_temp.eq(public.wholesale_mark_fresh(:'A', pg_temp.u(1801), 'back')->>'ok', 'true', 'he takes it back');
SELECT pg_temp.eq(pg_temp.fresh_on((SELECT code FROM salam)), NULL, 'and it is off the page');
SELECT public.wholesale_mark_fresh(:'A', pg_temp.u(1801), 'again');
SELECT pg_temp.eq(pg_temp.fresh_on((SELECT code FROM salam)), 'Identity,Volaris', 'and on it');
UPDATE public.wholesale_fresh SET at = at - interval '15 days';
SELECT pg_temp.eq(pg_temp.fresh_on((SELECT code FROM salam)), NULL, 'two weeks later nothing is new any more');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_fresh(%L, gen_random_uuid(), %L, %L)', :'A', jsonb_build_array(jsonb_build_object('product_id', :'THEIRS')), ARRAY[:'SALAM']::uuid[]), '22023', 'another merchant''s goods');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_fresh(%L, gen_random_uuid(), %L, %L)', :'A', jsonb_build_array(jsonb_build_object('product_id', :'WEAVER')), ARRAY[gen_random_uuid()]), '22023', 'a shop that is not his');
SELECT pg_temp.fails(format('SELECT public.wholesale_fresh_open(%L)', :'B'), '42501', 'another merchant''s');

-- The parts of round three stay closed to members.
SET ROLE authenticated;
SELECT pg_temp.fails(format('SELECT public.%s', x.call), '42501', x.call) FROM (VALUES
    ('wholesale_plan_state(NULL, NULL)'), ('wholesale_plan_card(NULL, NULL)'), ('wholesale_link_plan(NULL, NULL, NULL)')) x(call);
SELECT pg_temp.fails('SELECT 1 FROM public.wholesale_plans', '42501', 'the plans');
SELECT pg_temp.fails('SELECT 1 FROM public.wholesale_fresh', '42501', 'the new goods');
SELECT pg_temp.fails('SELECT 1 FROM public.wholesale_fresh_shops', '42501', 'and who was told');
RESET ROLE;

-- 19. A supplier's bill -------------------------------------------------------------------
UPDATE public.products SET stock_quantity = 10, reserved_quantity = 0, cost = 10000 WHERE id = :'WEAVER';
UPDATE public.products SET stock_quantity = 0, reserved_quantity = 0, cost = NULL WHERE id = :'VOLARIS';
UPDATE public.products SET cost = 7000 WHERE id = :'SHIRT';
UPDATE public.product_variants SET stock_quantity = 30, reserved_quantity = 0, cost = NULL WHERE id = :'M';
\set NEWONE '10000000-0000-0000-0000-0000000000f1'
CREATE FUNCTION pg_temp.bl(p uuid, name text, q int, unit numeric, v uuid DEFAULT NULL, made boolean DEFAULT false) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('product_id', p, 'variant_id', v, 'name', name, 'qty', q, 'unit', unit, 'made', made) $$;
CREATE FUNCTION pg_temp.bill(n int, lines jsonb, total numeric, more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.wholesale_save_bill('00000000-0000-0000-0000-0000000000a1', jsonb_build_object('id', pg_temp.u(n), 'supplier', 'Golden Souk', 'day', (now() AT TIME ZONE 'Asia/Baghdad')::date, 'currency', 'usd', 'rate', 1500,
         'total', total, 'due_on', (now() AT TIME ZONE 'Asia/Baghdad')::date + 14, 'lines', lines) || more) $$;
CREATE FUNCTION pg_temp.landed(n int) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(l.name || ' ' || l.landed, ',' ORDER BY l.id) FROM public.wholesale_bill_lines l WHERE l.bill_id = pg_temp.u(n) $$;
CREATE FUNCTION pg_temp.cost(p uuid) RETURNS int LANGUAGE sql AS $$
  SELECT coalesce((SELECT cost FROM public.product_variants WHERE id = p), (SELECT cost FROM public.products WHERE id = p))::int $$;
SET ROLE authenticated;
-- $1,000 of goods at 1,500: 30 at $20 and 40 at $10. Customs 5%, $100 of shipping, 50,000 for the porters: 1,775,000 at his door.
SELECT pg_temp.eq(pg_temp.bill(1901, jsonb_build_array(pg_temp.bl(:'WEAVER', 'Weaver', 30, 20), pg_temp.bl(:'VOLARIS', 'Volaris', 40, 10)), 1000, '{"shipping": 100, "customs": 5, "work": 50000}')->>'ok', 'true', 'a bill becomes stock');
SELECT pg_temp.eq(pg_temp.bill(1901, '[]', 5)->>'ok', 'true', 'sent twice');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.landed(1901), 'Weaver 35500,Volaris 17750', 'each piece carries its part by what it is worth');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ' ' || pg_temp.stock(:'VOLARIS'), '40 40', 'on the shelf, once');
SELECT pg_temp.eq(pg_temp.cost(:'WEAVER') || ' ' || pg_temp.cost(:'VOLARIS'), '29125 17750', 'the average with what was there; where nothing was written, the new one');
SELECT pg_temp.eq((SELECT string_agg(change_type || ' ' || quantity_change, ',' ORDER BY quantity_change) FROM public.inventory_history WHERE reference_id = pg_temp.u(1901)::text), 'received 30,received 40', 'goods that came in');
SET ROLE authenticated;
SELECT pg_temp.eq((SELECT (b->>'supplier') || ' ' || (b->>'total') || ' ' || (b->>'paid') || ' ' || (b->>'pieces') FROM jsonb_array_elements(public.wholesale_sides(:'A')->'bills') b), 'Golden Souk 1000.00 0 70', 'and he owes for it, in dollars');
SELECT pg_temp.eq((SELECT string_agg((l->>'name') || ' ' || (l->>'cost') || ' ' || (l->>'unpriced'), ',') FROM jsonb_array_elements(public.wholesale_bill(:'A', pg_temp.u(1901))->'lines') l), 'Weaver 29125 false,Volaris 17750 false', 'the bill, opened');
-- Crossed out, and brought back.
SELECT pg_temp.eq(public.wholesale_void_bill(:'A', pg_temp.u(1901), true)->>'ok', 'true', 'crossed out');
RESET ROLE;
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ' ' || pg_temp.stock(:'VOLARIS') || ' ' || pg_temp.cost(:'WEAVER') || ' ' || coalesce(pg_temp.cost(:'VOLARIS')::text, 'none'), '10 0 10000 none', 'as if it never came');
SELECT pg_temp.eq(public.wholesale_sides(:'A')->'bills', '[]'::jsonb, 'nor owed');
SELECT pg_temp.eq((SELECT count(*)::int FROM public.stock_exit_rows(:'A', now() - interval '1 hour', now() + interval '1 hour') x WHERE x.product_id = :'VOLARIS' AND x.pieces IN (40, -40)), 0, 'pieces that leave with their bill were not sold');
SELECT pg_temp.eq(public.wholesale_void_bill(:'A', pg_temp.u(1901), false)->>'ok', 'true', 'brought back');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ' ' || pg_temp.cost(:'WEAVER') || ' ' || pg_temp.cost(:'VOLARIS'), '40 29125 17750', 'as it was');
-- Written again: he had read a line wrong. By the piece, with a discount on the bill, and a thing he does not sell.
SELECT pg_temp.eq(pg_temp.bill(1902, jsonb_build_array(pg_temp.bl(:'WEAVER', 'Weaver', 20, 20), pg_temp.bl(:'SHIRT', 'Shirt M', 60, 5, :'M'), pg_temp.bl(NULL, 'Stands', 20, 5)), 720,
    '{"shipping": 60, "work": 10000, "spread": "piece", "replaces": "50000000-0000-0000-0000-000000001901", "rev": 1}')->>'reason', 'changed', 'someone touched it meanwhile');
SELECT pg_temp.eq(pg_temp.bill(1902, jsonb_build_array(pg_temp.bl(:'WEAVER', 'Weaver', 20, 20), pg_temp.bl(:'SHIRT', 'Shirt M', 60, 5, :'M'), pg_temp.bl(NULL, 'Stands', 20, 5)), 720,
    '{"shipping": 60, "work": 10000, "spread": "piece", "replaces": "50000000-0000-0000-0000-000000001901", "rev": 3}')->>'ok', 'true', 'the right one in its place');
SELECT pg_temp.eq(pg_temp.landed(1902), 'Weaver 28000,Shirt M 7750,Stands 7750', '$20 less a tenth is 27,000, and 1,000 on every piece');
SELECT pg_temp.eq(pg_temp.stock(:'WEAVER') || ' ' || pg_temp.stock(:'VOLARIS') || ' ' || pg_temp.stock(:'M'), '30 0 90', 'only what the right one says');
SELECT pg_temp.eq(pg_temp.cost(:'WEAVER') || ' ' || pg_temp.cost(:'M') || ' ' || pg_temp.cost(:'SHIRT'), '22000 7500 7000', 'the size got a cost of its own');
SELECT pg_temp.eq(public.wholesale_void_bill(:'A', pg_temp.u(1901), false)->>'reason', 'changed', 'the old one stays away');
-- A cost he wrote himself since then is his, and pieces that were sold cannot go back.
UPDATE public.products SET cost = 21000, stock_quantity = 15 WHERE id = :'WEAVER';
SELECT pg_temp.eq(public.wholesale_void_bill(:'A', pg_temp.u(1902), true)->>'reason', 'short', 'five of them are gone');
UPDATE public.products SET stock_quantity = 30 WHERE id = :'WEAVER';
SELECT pg_temp.eq(public.wholesale_void_bill(:'A', pg_temp.u(1902), true)->>'ok', 'true', 'now they are there');
SELECT pg_temp.eq(pg_temp.cost(:'WEAVER') || ' ' || coalesce(pg_temp.cost(:'M')::text, 'none'), '21000 none', 'his own hand stays');
-- A product the app did not have.
SELECT pg_temp.eq(pg_temp.bill(1903, jsonb_build_array(pg_temp.bl(:'NEWONE', ' Oud Royal ', 24, 12000.5, NULL, true)), 288012, '{"currency": "iqd", "rate": null, "supplier": "golden souk "}')->>'ok', 'true', 'in dinars, and new');
SELECT pg_temp.eq((SELECT name || ' ' || price || ' ' || status || ' ' || is_visible || ' ' || stock_quantity || ' ' || cost FROM public.products WHERE id = :'NEWONE'), 'Oud Royal 0 draft false 24 12001', 'waiting for its price, not in the store');
SELECT pg_temp.eq((SELECT count(*)::int FROM public.wholesale_suppliers WHERE tenant_id = :'A'), 1, 'the same supplier, however it was written');
SELECT pg_temp.eq((SELECT count(*)::int FROM public.wholesale_link_goods(:'A', :'SALAM') g WHERE g.product_id = :'NEWONE'), 0, 'no shop sees it before it has a price');
SELECT public.wholesale_void_bill(:'A', pg_temp.u(1903), true);
SELECT pg_temp.eq((SELECT status || ' ' || stock_quantity FROM public.products WHERE id = :'NEWONE'), 'archived 0', 'it goes away with its bill');
SELECT public.wholesale_void_bill(:'A', pg_temp.u(1903), false);
SELECT pg_temp.eq((SELECT status || ' ' || stock_quantity || ' ' || cost FROM public.products WHERE id = :'NEWONE'), 'draft 24 12001', 'and comes back with it');
UPDATE public.products SET price = 30000, status = 'active' WHERE id = :'NEWONE';
SELECT public.wholesale_void_bill(:'A', pg_temp.u(1903), true);
SELECT pg_temp.eq((SELECT status FROM public.products WHERE id = :'NEWONE'), 'active', 'one he finished is his');
SELECT public.wholesale_void_bill(:'A', pg_temp.u(1903), false);
-- What is refused.
SET ROLE authenticated;
SELECT pg_temp.fails(format('SELECT pg_temp.bill(1990, %L, 100)', jsonb_build_array(pg_temp.bl(:'THEIRS', 'x', 1, 5))), '22023', 'another merchant''s goods');
SELECT pg_temp.fails(format('SELECT pg_temp.bill(1990, %L, 100)', jsonb_build_array(pg_temp.bl(:'SHIRT', 'x', 1, 5))), '22023', 'which size?');
SELECT pg_temp.fails(format('SELECT pg_temp.bill(1990, %L, 100)', jsonb_build_array(pg_temp.bl(gen_random_uuid(), 'x', 1, 5))), '22023', 'a product that is not there');
SELECT pg_temp.fails(format('SELECT pg_temp.bill(1990, %L, 100)', jsonb_build_array(pg_temp.bl(:'WEAVER', 'x', 0, 5))), '22023', 'none of it');
SELECT pg_temp.fails('SELECT pg_temp.bill(1990, ''[]'', 100, ''{"rate": null}'')', '22023', 'dollars without a dollar');
SELECT pg_temp.fails('SELECT pg_temp.bill(1990, ''[]'', 100.5, ''{"currency": "iqd", "rate": null}'')', '22023', 'half a dinar');
SELECT pg_temp.fails('SELECT pg_temp.bill(1990, ''[]'', 100, ''{"supplier": " "}'')', '22023', 'nobody''s bill');
SELECT pg_temp.fails('SELECT pg_temp.bill(1990, ''[]'', 100, ''{"paid": {"id": "50000000-0000-0000-0000-000000001991", "amount": 101}}'')', '22023', 'paid more than it says');
SELECT pg_temp.fails(format('SELECT public.wholesale_bill(%L, gen_random_uuid())', :'A'), 'P0002', 'no such bill');
SELECT pg_temp.fails(format('SELECT public.wholesale_bill(%L, %L)', :'B', pg_temp.u(1901)), '42501', 'another merchant');
SELECT set_config('test.rights', 'system.financials.view,system.financials.edit', false);
SELECT pg_temp.fails(format('SELECT pg_temp.bill(1990, %L, 100)', jsonb_build_array(pg_temp.bl(:'WEAVER', 'x', 1, 5))), '42501', 'who may not see costs writes none');
SELECT pg_temp.eq(pg_temp.bill(1904, '[]', 200, '{"supplier": "Importer"}')->>'ok', 'true', 'but writes a debt');
SELECT pg_temp.eq(public.wholesale_void_bill(:'A', pg_temp.u(1904), true)->>'ok', 'true', 'and crosses it out');
SELECT set_config('test.rights', :'RIGHTS', false);

-- 20. What he owes, and what is in his hand ----------------------------------------------------
RESET ROLE;
DELETE FROM public.wholesale_bills;
SET ROLE authenticated;
SELECT pg_temp.eq(public.wholesale_sides(:'A')->'cash', 'null'::jsonb, 'nothing written yet');
SELECT pg_temp.eq(pg_temp.bill(2001, '[]', 1000, jsonb_build_object('paid', jsonb_build_object('id', pg_temp.u(2002), 'amount', 100)))->>'ok', 'true', 'a hundred of it at once');
SELECT pg_temp.eq(public.wholesale_set_cash(:'A', 5000000, 20000)->>'ok', 'true', 'five million in his hand');
CREATE FUNCTION pg_temp.hand() RETURNS bigint LANGUAGE sql AS $$ SELECT (public.wholesale_sides('00000000-0000-0000-0000-0000000000a1')->'cash'->>'now')::bigint $$;
SELECT pg_temp.eq(pg_temp.hand(), 5000000::bigint, 'what was paid before is not taken twice');
SELECT pg_temp.eq(public.wholesale_pay_bill(:'A', pg_temp.u(2003), pg_temp.u(2001), 400, 1600)->>'ok', 'true', 'four hundred dollars, at today''s dollar');
SELECT pg_temp.eq(public.wholesale_pay_bill(:'A', pg_temp.u(2003), pg_temp.u(2001), 400, 1600)->>'ok', 'true', 'pressed twice');
SELECT pg_temp.eq(pg_temp.hand(), 4360000::bigint, '640,000 dinars left his hand, once');
SELECT pg_temp.eq(public.wholesale_pay_bill(:'A', pg_temp.u(2004), pg_temp.u(2001), 501, 1600)->>'reason', 'changed', 'more than is left');
SELECT pg_temp.pay(2005, :'SALAM', 300000);
SELECT pg_temp.eq(pg_temp.hand(), 4660000::bigint, 'a shop paid');
SELECT pg_temp.void(2005, true);
SELECT pg_temp.eq(public.wholesale_void_bill_pay(:'A', pg_temp.u(2003), true)->>'ok', 'true', 'that payment was a mistake');
SELECT pg_temp.eq(pg_temp.hand(), 5000000::bigint, 'back in his hand');
SELECT pg_temp.eq(public.wholesale_pay_bill(:'A', pg_temp.u(2006), pg_temp.u(2001), 900)->>'ok', 'true', 'all of it, at the dollar of the bill');
SELECT pg_temp.eq(public.wholesale_void_bill_pay(:'A', pg_temp.u(2003), false)->>'reason', 'changed', 'there is no room for the old one now');
SELECT pg_temp.eq((SELECT (b->>'paid') || ' ' || ((b->>'paid_on')::date - :'TODAY'::date) FROM jsonb_array_elements(public.wholesale_sides(:'A')->'bills') b), '1000.00 0', 'paid, and still in sight');
SELECT pg_temp.eq(public.wholesale_set_bill_due(:'A', pg_temp.u(2001), :'TODAY'::date + 21)->>'ok', 'true', 'the supplier waits a week');
SELECT pg_temp.eq((public.wholesale_bill(:'A', pg_temp.u(2001))->>'due_on')::date - :'TODAY'::date, 21, 'the new day');
SELECT pg_temp.eq(public.wholesale_set_bill_due(:'A', pg_temp.u(2001), :'TODAY'::date - 30)->>'reason', 'changed', 'not before it was written');
SELECT pg_temp.eq(jsonb_array_length(public.wholesale_bill(:'A', pg_temp.u(2001))->'pays'), 2, 'what was paid on it');
RESET ROLE;
UPDATE public.wholesale_settings SET cash_day = cash_day - 3 WHERE tenant_id = :'A';
SELECT pg_temp.eq(pg_temp.hand(), (5000000 - 900 * 1500 + 60000)::bigint, 'three days of the store on top');
SELECT pg_temp.eq((SELECT sum((d->>'owed')::bigint)::bigint FROM jsonb_array_elements(public.wholesale_sides(:'A')->'debts') d), (SELECT sum(b.owed)::bigint FROM public.wholesale_book(:'A', NULL) b JOIN public.wholesale_shops s ON s.id = b.shop_id WHERE s.archived_at IS NULL), 'every open debt with its day');
SELECT pg_temp.eq((SELECT bool_and((d->>'due_on') IS NOT NULL) FROM jsonb_array_elements(public.wholesale_sides(:'A')->'debts') d), true, 'each has one: thirty days where none was agreed');
-- How it pays: 100, 200 and 600 thousand, ten days apart.
DELETE FROM public.wholesale_moves WHERE shop_id = :'SALAM' AND kind = 'pay';
SELECT pg_temp.pay(2010, :'SALAM', 100000), pg_temp.pay(2011, :'SALAM', 200000), pg_temp.pay(2012, :'SALAM', 600000);
SELECT pg_temp.ago(2010, 25), pg_temp.ago(2011, 15), pg_temp.ago(2012, 5);
SELECT pg_temp.eq((SELECT (h->>'pays') || ' ' || (h->>'usual') || ' ' || (h->>'most') || ' ' || (h->>'gap') FROM jsonb_array_elements(public.wholesale_sides(:'A')->'habits') h WHERE h->>'shop_id' = :'SALAM'), '3 200000 600000 10', 'how a shop pays');

-- 21. «I need this much by that day» --------------------------------------------------------------
SET ROLE authenticated;
CREATE FUNCTION pg_temp.goal() RETURNS text LANGUAGE sql AS $$
  SELECT (g->>'got') || ' of ' || (g->>'amount') || ': ' || (SELECT string_agg((s->>'got') || '/' || (s->>'amount') || CASE WHEN s->>'sent_on' IS NULL THEN '' ELSE ' sent' END, ', ' ORDER BY (s->>'amount')::bigint DESC) FROM jsonb_array_elements(g->'shops') s)
    FROM (SELECT public.wholesale_sides('00000000-0000-0000-0000-0000000000a1')->'goal' AS g) x WHERE g <> 'null'::jsonb $$;
SELECT pg_temp.eq(pg_temp.goal(), NULL, 'he needs nothing');
SELECT pg_temp.eq(public.wholesale_save_goal(:'A', pg_temp.u(2101), 1000000, :'TODAY'::date + 4, jsonb_build_array(jsonb_build_object('shop_id', :'SALAM', 'amount', 700000), jsonb_build_object('shop_id', :'RAWAN', 'amount', 300000)))->>'ok', 'true', 'a million by Thursday, from two');
SELECT pg_temp.eq(pg_temp.goal(), '0 of 1000000: 0/700000, 0/300000', 'what was paid before does not count');
SELECT pg_temp.eq(public.wholesale_mark_goal(:'A', pg_temp.u(2101), 'sent', :'SALAM')->>'ok', 'true', 'one message went');
SELECT pg_temp.pay(2102, :'SALAM', 500000), pg_temp.pay(2103, :'DUHOK', 100000);
SELECT pg_temp.eq(pg_temp.goal(), '600000 of 1000000: 500000/700000 sent, 0/300000', 'money from anyone brings him closer');
SELECT pg_temp.eq((SELECT (s->>'reminded_on')::date - :'TODAY'::date FROM jsonb_array_elements(public.wholesale_home(:'A')->'shops') s WHERE s->>'id' = :'SALAM'), 0, 'and the shop counts as asked today');
CREATE FUNCTION pg_temp.goal_link(p_shop uuid) RETURNS boolean LANGUAGE sql AS $$
  SELECT s->>'link_code' IS NOT NULL FROM jsonb_array_elements(public.wholesale_sides('00000000-0000-0000-0000-0000000000a1')->'goal'->'shops') s WHERE s->>'shop_id' = p_shop::text $$;
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'SALAM', 'open')->>'ok', 'true', 'the shop has its page');
SELECT pg_temp.eq(pg_temp.goal_link(:'SALAM'), true, 'its address goes under the message');
SELECT set_config('test.rights', 'system.financials.view', false);
SELECT pg_temp.eq(pg_temp.goal_link(:'SALAM'), false, 'not for one who may only look');
SELECT set_config('test.rights', :'RIGHTS', false);
SELECT pg_temp.eq(public.wholesale_set_link(:'A', :'SALAM', 'close')->>'ok', 'true', 'the page is closed');
SELECT pg_temp.eq(pg_temp.goal_link(:'SALAM'), false, 'and is not sent');
SELECT pg_temp.eq(public.wholesale_mark_goal(:'A', pg_temp.u(2101), 'close')->>'ok', 'true', 'done with it');
SELECT pg_temp.eq(pg_temp.goal(), NULL, 'off the page');
SELECT pg_temp.eq(public.wholesale_mark_goal(:'A', pg_temp.u(2101), 'open')->>'ok', 'true', 'not yet');
SELECT pg_temp.eq(public.wholesale_save_goal(:'A', pg_temp.u(2104), 5000, :'TODAY'::date, jsonb_build_array(jsonb_build_object('shop_id', :'SALAM', 'amount', 5000)))->>'ok', 'true', 'another one takes its place');
SELECT pg_temp.eq(public.wholesale_mark_goal(:'A', pg_temp.u(2101), 'open')->>'reason', 'changed', 'one at a time');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_goal(%L, gen_random_uuid(), 5000, %L, %L)', :'A', :'TODAY'::date - 1, jsonb_build_array(jsonb_build_object('shop_id', :'SALAM', 'amount', 5000))), '22023', 'by yesterday');
SELECT pg_temp.fails(format('SELECT public.wholesale_save_goal(%L, gen_random_uuid(), 5000, %L, %L)', :'A', :'TODAY', jsonb_build_array(jsonb_build_object('shop_id', gen_random_uuid(), 'amount', 5000))), '22023', 'a shop that is not his');
SELECT pg_temp.fails(format('SELECT public.wholesale_mark_goal(%L, %L, ''sent'', gen_random_uuid())', :'A', pg_temp.u(2104)), 'P0002', 'nor asked');

-- Another merchant, and who may only look.
SELECT pg_temp.fails(format('SELECT public.%s', x.call), '42501', x.call) FROM (VALUES
    (format('wholesale_sides(%L)', :'B')), (format('wholesale_bill(%L, %L)', :'B', pg_temp.u(2001))), (format('wholesale_save_bill(%L, ''{}'')', :'B')), (format('wholesale_void_bill(%L, %L, true)', :'B', pg_temp.u(2001))),
    (format('wholesale_set_bill_due(%L, %L)', :'B', pg_temp.u(2001))), (format('wholesale_pay_bill(%L, %L, %L, 1)', :'B', pg_temp.u(2199), pg_temp.u(2001))),
    (format('wholesale_void_bill_pay(%L, %L, true)', :'B', pg_temp.u(2003))), (format('wholesale_set_cash(%L, 1)', :'B')),
    (format('wholesale_save_goal(%L, %L, 1, %L, ''[]'')', :'B', pg_temp.u(2199), :'TODAY')), (format('wholesale_mark_goal(%L, %L, ''close'')', :'B', pg_temp.u(2104)))) x(call);
SELECT set_config('test.rights', 'system.financials.view', false);
SELECT pg_temp.eq(jsonb_typeof(public.wholesale_sides(:'A')), 'object', 'he may look');
SELECT pg_temp.fails(format('SELECT public.%s', x.call), '42501', x.call) FROM (VALUES
    (format('wholesale_save_bill(%L, ''{}'')', :'A')), (format('wholesale_void_bill(%L, %L, true)', :'A', pg_temp.u(2001))), (format('wholesale_set_bill_due(%L, %L)', :'A', pg_temp.u(2001))),
    (format('wholesale_pay_bill(%L, %L, %L, 1)', :'A', pg_temp.u(2199), pg_temp.u(2001))), (format('wholesale_void_bill_pay(%L, %L, true)', :'A', pg_temp.u(2003))), (format('wholesale_set_cash(%L, 1)', :'A')),
    (format('wholesale_save_goal(%L, %L, 1, %L, ''[]'')', :'A', pg_temp.u(2199), :'TODAY')), (format('wholesale_mark_goal(%L, %L, ''close'')', :'A', pg_temp.u(2104)))) x(call);
SELECT set_config('test.rights', :'RIGHTS', false);
SELECT pg_temp.fails(format('SELECT public.%s', x.call), '42501', x.call) FROM (VALUES
    ('wholesale_bill_goods(NULL, 1)'), ('wholesale_bill_in(NULL, NULL, NULL)'), ('wholesale_bill_out(NULL, NULL, NULL)'), ('wholesale_bill_made(NULL, NULL, true)'), ('wholesale_put_costs(NULL, ''[]'', false)')) x(call);
SELECT pg_temp.fails(format('SELECT 1 FROM public.%s', x.name), '42501', x.name) FROM (VALUES
    ('wholesale_suppliers'), ('wholesale_bills'), ('wholesale_bill_lines'), ('wholesale_bill_pays'), ('wholesale_goals'), ('wholesale_goal_shops')) x(name);
RESET ROLE;
