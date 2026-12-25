-- Behaviour of the basket several people fill (20261225151000): each change
-- counts, a closed basket takes none, and it makes one order of exactly what
-- the person who ordered saw.
\set ON_ERROR_STOP 1
\set shop '''41000000-0000-4000-8000-00000000000a'''
\set other '''41000000-0000-4000-8000-00000000000b'''

CREATE FUNCTION public.expect(p_what text, p_got text, p_want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION E'%\n  got  %\n  want %', p_what, p_got, p_want; END IF;
END $$;
-- The hint a statement fails with (its SQLSTATE without one), or 'done'.
CREATE FUNCTION public.outcome(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _hint text;
BEGIN
    EXECUTE p_sql; RETURN 'done';
EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS _hint = PG_EXCEPTION_HINT;
    RETURN coalesce(NULLIF(_hint, ''), SQLSTATE);
END $$;
CREATE FUNCTION public.basket(p_n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('60000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid $$;
CREATE FUNCTION public.person(p_n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('70000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid $$;
-- The statement by which person p_n of basket p_basket joins it, or orders it as version p_version of it.
CREATE FUNCTION public.joins(p_basket integer, p_n integer) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT format('INSERT INTO group_basket_people (id, basket_id, key_hash, name) VALUES (%L, %L, %L, %L)', person(p_n), basket(p_basket), md5(p_n::text) || md5(p_n::text), 'علي') $$;
CREATE FUNCTION public.orders_it(p_shop uuid, p_basket integer, p_n integer, p_version integer) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT format('INSERT INTO orders (tenant_id, idempotency_key) VALUES (%L, %L)', p_shop, concat_ws(':', 'group', basket(p_basket), person(p_n), p_version)) $$;
CREATE FUNCTION public.version_of(p_basket integer) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT version::text FROM group_baskets WHERE id = basket(p_basket) $$;

INSERT INTO tenants VALUES (:shop), (:other);

BEGIN;
SET LOCAL ROLE service_role;
INSERT INTO group_baskets (id, tenant_id, code, owner_name)
SELECT basket(n), CASE WHEN n = 3 THEN :other ELSE :shop END::uuid, 'abcdefgh' || n || '2', 'علي' FROM generate_series(2, 5) n;
SELECT expect('a link is ten plain letters', outcome($q$UPDATE group_baskets SET code = 'ABCDEFGH22' WHERE id = basket(2)$q$), '23514');

-- Coming, adding and going each count once, and give the basket 3 more days.
UPDATE group_baskets SET expires_at = now() + interval '1 hour' WHERE id = basket(2);
SELECT expect('a person joins', outcome(joins(2, 1)), 'done');
SELECT expect('and is there once', outcome(replace(joins(2, 1), person(1)::text, person(99)::text)), '23505');
SELECT expect('the basket stays 3 more days', (SELECT (expires_at - now())::text FROM group_baskets WHERE id = basket(2)), '3 days');
SELECT expect('a second person', outcome(joins(2, 2)), 'done');
SELECT expect('two people came', version_of(2), '2');
UPDATE group_basket_people SET items = '[{"quantity": 1}]', items_at = 5 WHERE id = person(1);
SELECT expect('one added something', version_of(2), '3');
UPDATE group_basket_people SET items = '[{"quantity": 1}]', items_at = 6 WHERE id = person(1);
SELECT expect('the same cart again is no change', version_of(2), '3');
SELECT expect('a part is a list', outcome($q$UPDATE group_basket_people SET items = '{}' WHERE id = person(1)$q$), '23514');
DELETE FROM group_basket_people WHERE id = person(2);
SELECT expect('one left', version_of(2), '4');

-- Twelve people, and no more.
SELECT expect('twelve people fit', string_agg(DISTINCT outcome(joins(4, n)), ','), 'done') FROM generate_series(21, 32) n;
SELECT expect('a thirteenth does not', outcome(joins(4, 33)), 'GROUP_BASKET_FULL');
SELECT expect('and changes nothing', version_of(4), '12');

-- One order, of what was seen.
SELECT expect('not as it was before the last change', outcome(orders_it(:shop, 2, 1, 3)), 'GROUP_BASKET_CLOSED');
SELECT expect('not from another shop', outcome(orders_it(:other, 2, 1, 4)), 'GROUP_BASKET_CLOSED');
SELECT expect('a refused order is not there', (SELECT count(*)::text FROM orders), '0');
SELECT expect('ordered as it is', outcome(orders_it(:shop, 2, 1, 4)), 'done');
SELECT expect('by whom, and which order',
    (SELECT concat_ws(' ', ordered_by, order_id = (SELECT id FROM orders), ordered_at IS NOT NULL) FROM group_baskets WHERE id = basket(2)), person(1) || ' t t');
SELECT expect('nobody else orders it', outcome(orders_it(:shop, 2, 2, 4)), 'GROUP_BASKET_CLOSED');
SELECT expect('one basket, one order', (SELECT count(*)::text FROM orders), '1');
SELECT expect('other keys are other orders', outcome(format('INSERT INTO orders (tenant_id, idempotency_key) VALUES (%L, %L), (%1$L, NULL)', :shop, 'group:not-a-basket')), 'done');

-- A basket that was ordered, or whose time is over, takes nothing more.
UPDATE group_baskets SET expires_at = now() - interval '1 second' WHERE id = basket(4);
SELECT expect('ordered: nobody joins', outcome(joins(2, 3)), 'GROUP_BASKET_CLOSED');
SELECT expect('ordered: nobody adds', outcome($q$UPDATE group_basket_people SET items = '[]' WHERE id = person(1)$q$), 'GROUP_BASKET_CLOSED');
SELECT expect('ordered: nobody leaves', outcome($q$DELETE FROM group_basket_people WHERE id = person(1)$q$), 'GROUP_BASKET_CLOSED');
SELECT expect('over: nobody joins', outcome(joins(4, 34)), 'GROUP_BASKET_CLOSED');
SELECT expect('over: nobody adds', outcome($q$UPDATE group_basket_people SET items = '[1]' WHERE id = person(21)$q$), 'GROUP_BASKET_CLOSED');
COMMIT;

-- Nobody but the store's server reads or writes them.
SELECT expect(role || ' may not ' || act, bool_or(has_table_privilege(role, t, act))::text, 'false')
  FROM unnest(ARRAY['anon', 'authenticated']) role, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) act,
       unnest(ARRAY['public.group_baskets', 'public.group_basket_people']) t
 GROUP BY role, act;
-- An order anybody else places closes its basket too: the trigger works with its owner's rights.
SELECT outcome(joins(5, 41));
BEGIN;
SET LOCAL ROLE authenticated;
INSERT INTO orders (tenant_id, idempotency_key) VALUES (:shop, concat_ws(':', 'group', basket(5), person(41), 1));
COMMIT;
SELECT expect('closed by the order alone', (SELECT (ordered_at IS NOT NULL)::text FROM group_baskets WHERE id = basket(5)), 'true');

-- A deleted order leaves its basket ordered. Baskets go 30 days after their time, with their people; a shop takes its own along.
DELETE FROM orders WHERE idempotency_key LIKE 'group:' || basket(2) || '%';
SELECT expect('still ordered once', (SELECT (order_id IS NULL AND ordered_at IS NOT NULL)::text FROM group_baskets WHERE id = basket(2)), 'true');
UPDATE group_baskets SET expires_at = now() - interval '31 days' WHERE id = basket(4);
DO $$ BEGIN EXECUTE (SELECT command FROM cron.asked WHERE name = 'prune-group-baskets'); END $$;
SELECT expect('the old one is gone', version_of(4), NULL);
SELECT expect('and its people', (SELECT count(*)::text FROM group_basket_people WHERE basket_id = basket(4)), '0');
DELETE FROM tenants WHERE id = :shop;
SELECT expect('a deleted shop leaves none', (SELECT count(*)::text FROM group_baskets), '1');
