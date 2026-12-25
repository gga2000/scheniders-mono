-- Behaviour test for create_purchase_order on a supplier's open draft. Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: a supplier has one draft and a new order joins it; the
-- arrival day, phone and note that come with the new order reach the draft,
-- and what it leaves out stays as it was; the same note is not written twice;
-- a sent order is never touched again; the numbers count up; nobody writes
-- into another shop or without the right to set cost.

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

SELECT set_config('test.member_of', '00000000-0000-0000-0000-0000000000a1', false), set_config('test.rights', 'products.edit,products.manage', false);

-- An order of `p_qty` perfumes at `p_cost` from `p_supplier`; answers its number.
CREATE FUNCTION pg_temp.buy(p_supplier text, p_qty int, p_cost int, p_day date DEFAULT NULL, p_note text DEFAULT NULL, p_phone text DEFAULT NULL, p_email text DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
    SELECT right(po_number, 3) || ':' || total_cost
      FROM public.create_purchase_order('00000000-0000-0000-0000-0000000000a1', p_supplier,
               jsonb_build_array(jsonb_build_object('product_id', '10000000-0000-0000-0000-000000000001', 'variant_id', NULL, 'quantity_ordered', p_qty, 'unit_cost', p_cost)),
               p_day, p_note, p_phone, p_email)
$$;
CREATE FUNCTION pg_temp.draft(p_number text) RETURNS text LANGUAGE sql AS $$
    SELECT concat_ws('|', status, expected_date, coalesce(supplier_contact, '-'), coalesce(supplier_email, '-'), replace(coalesce(notes, '-'), chr(10), ' / '))
      FROM public.purchase_orders WHERE right(po_number, 3) = p_number
$$;

SELECT pg_temp.eq(pg_temp.buy('Mill', 10, 5000, '2026-10-05', 'in boxes', NULL, 'mill@example.test'), '001:50000', 'the first order makes the draft');
SELECT pg_temp.eq(pg_temp.draft('001'), 'draft|2026-10-05|-|mill@example.test|in boxes', 'with its day and note');

-- Two months later: the same supplier, written with a space and capitals.
SELECT pg_temp.eq(pg_temp.buy(' MILL ', 5, 6000, '2026-12-31', 'the red lid', '07701234567'), '001:90000', 'joins it: 15 pieces at the new price');
SELECT pg_temp.eq(pg_temp.draft('001'), 'draft|2026-12-31|07701234567|mill@example.test|in boxes / the red lid', 'the draft takes the new day, the phone and the second note');
SELECT pg_temp.eq(pg_temp.buy('Mill', 1, 6000, NULL, '  ', ''), '001:96000', 'an order that says nothing about them');
SELECT pg_temp.eq(pg_temp.draft('001'), 'draft|2026-12-31|07701234567|mill@example.test|in boxes / the red lid', 'leaves them alone');
SELECT pg_temp.eq(pg_temp.buy('Mill', 1, 6000, NULL, ' in boxes '), '001:102000', 'the note it already has');
SELECT pg_temp.eq(pg_temp.draft('001'), 'draft|2026-12-31|07701234567|mill@example.test|in boxes / the red lid', 'is not written twice');
SELECT pg_temp.eq(pg_temp.buy('Mill', 1, 6000, NULL, 'boxes'), '001:108000', 'part of a note');
SELECT pg_temp.eq(pg_temp.draft('001'), 'draft|2026-12-31|07701234567|mill@example.test|in boxes / the red lid / boxes', 'is still another note');

-- Sent: the next order starts a new draft and leaves the sent one as it is.
UPDATE public.purchase_orders SET status = 'sent';
SELECT pg_temp.eq(pg_temp.buy('Mill', 2, 6000, '2027-01-09', 'again', '07700000000'), '002:12000', 'a new draft with the next number');
SELECT pg_temp.eq(pg_temp.draft('001'), 'sent|2026-12-31|07701234567|mill@example.test|in boxes / the red lid / boxes', 'the sent order is as it was');
SELECT pg_temp.eq(pg_temp.draft('002'), 'draft|2027-01-09|07700000000|-|again', 'the new one has its own');
SELECT pg_temp.eq(pg_temp.buy('Oils', 3, 1000), '003:3000', 'another supplier, another draft');
SELECT pg_temp.eq((SELECT count(*) FROM public.purchase_orders WHERE status = 'draft'), 2::bigint, 'one draft each');

-- Who may not.
SELECT pg_temp.fails($$SELECT * FROM public.create_purchase_order('00000000-0000-0000-0000-0000000000b1', 'x', '[{"product_id":"10000000-0000-0000-0000-000000000009","quantity_ordered":1,"unit_cost":1000}]')$$, '42501', 'another shop');
SELECT pg_temp.fails($$SELECT * FROM public.create_purchase_order('00000000-0000-0000-0000-0000000000a1', 'x', '[{"product_id":"10000000-0000-0000-0000-000000000009","quantity_ordered":1,"unit_cost":1000}]')$$, '22023', 'another shop''s product');
SELECT pg_temp.fails($$SELECT * FROM public.create_purchase_order('00000000-0000-0000-0000-0000000000a1', 'x', '[{"product_id":"10000000-0000-0000-0000-000000000001","quantity_ordered":1,"unit_cost":0}]')$$, '22023', 'a line without a cost');
SELECT set_config('test.rights', 'products.edit', false);
SELECT pg_temp.fails($$SELECT pg_temp.buy('Mill', 1, 1000)$$, '42501', 'without the right to set cost');
SET ROLE anon;
SELECT pg_temp.fails($$SELECT * FROM public.create_purchase_order('00000000-0000-0000-0000-0000000000a1', 'x', '[]')$$, '42501', 'a visitor');
RESET ROLE;
