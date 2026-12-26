-- Behaviour of the baskets the team sends (20261226135100): who reads them,
-- one order for each, when the link was opened, and when they go.
\set ON_ERROR_STOP 1
\set shop '''41000000-0000-4000-8000-00000000000a'''
\set other '''41000000-0000-4000-8000-00000000000b'''

CREATE FUNCTION public.expect(p_what text, p_got text, p_want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION E'%\n  got  %\n  want %', p_what, p_got, p_want; END IF;
END $$;
-- The SQLSTATE a statement fails with, or 'done'.
CREATE FUNCTION public.outcome(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'done'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE; END $$;
CREATE FUNCTION public.basket(p_n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('60000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid $$;

INSERT INTO tenants VALUES (:shop), (:other);

BEGIN;
SET LOCAL ROLE service_role;
INSERT INTO basket_links (id, tenant_id, code, total, basket, draft, expires_at)
SELECT basket(n), CASE WHEN n = 3 THEN :other ELSE :shop END::uuid, 'abcdefgh' || n || '2', 66500, '{}', '{}',
       now() + CASE WHEN n = 5 THEN interval '-1 minute' ELSE interval '3 days' END
  FROM generate_series(2, 5) n;

SELECT expect('a link is ten plain letters', outcome($q$UPDATE basket_links SET code = 'ABCDEFGH22' WHERE id = basket(2)$q$), '23514');
SELECT expect('and nobody else''s', outcome($q$UPDATE basket_links SET code = 'abcdefgh32' WHERE id = basket(2)$q$), '23505');

-- An order made from a basket closes it, in the shop it belongs to.
INSERT INTO orders (id, tenant_id, idempotency_key) VALUES
    (basket(102), :shop, 'basket:' || basket(2)),
    (basket(103), :shop, 'basket:' || basket(3)),
    (basket(104), :shop, 'basket:not-an-id'),
    (basket(105), :shop, 'something-else'),
    (basket(106), :shop, NULL);
SELECT expect('the basket knows its order', (SELECT order_id::text FROM basket_links WHERE id = basket(2) AND ordered_at IS NOT NULL), basket(102)::text);
SELECT expect('another shop''s order does not close it', (SELECT count(*)::text FROM basket_links WHERE ordered_at IS NOT NULL), '1');
SELECT expect('one basket, one order', outcome($q$INSERT INTO orders (tenant_id, idempotency_key) VALUES ('41000000-0000-4000-8000-00000000000a', 'basket:' || basket(2))$q$), '23505');

-- Opened: the first time stays, the latest moves, and only this shop's running link.
SELECT basket_link_opened(:shop, 'abcdefgh42');
UPDATE basket_links SET opened_at = now() - interval '1 hour', last_opened_at = now() - interval '1 hour' WHERE id = basket(4);
SELECT basket_link_opened(:shop, 'abcdefgh42');
SELECT expect('the first opening stays, the latest moves',
    (SELECT (last_opened_at - opened_at)::text FROM basket_links WHERE id = basket(4)), '01:00:00');
SELECT basket_link_opened(:shop, 'abcdefgh32'), basket_link_opened(:shop, 'abcdefgh52');
SELECT expect('another shop''s link and an ended one are not counted',
    (SELECT count(*)::text FROM basket_links WHERE opened_at IS NOT NULL), '1');
COMMIT;

-- Who sees them: the people of the shop who may add orders. Nobody writes from a browser.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('test.shop', '41000000-0000-4000-8000-00000000000a', true);
SELECT set_config('test.right', 'orders.create', true);
SELECT expect('the shop''s own baskets', (SELECT count(*)::text FROM basket_links), '3');
SELECT set_config('test.right', 'orders.view', true);
SELECT expect('not without the right to add orders', (SELECT count(*)::text FROM basket_links), '0');
SELECT expect('no change from a browser', outcome('UPDATE basket_links SET total = 0'), '42501');
SELECT expect('no opening from a browser', outcome($q$SELECT basket_link_opened('41000000-0000-4000-8000-00000000000a', 'abcdefgh42')$q$), '42501');
-- The team pressing Create on an opened basket closes it too.
INSERT INTO orders (tenant_id, idempotency_key) VALUES ('41000000-0000-4000-8000-00000000000a', 'basket:' || basket(4));
SELECT set_config('test.right', 'orders.create', true);
SELECT expect('an order made by the team closes it', (SELECT (ordered_at IS NOT NULL)::text FROM basket_links WHERE id = basket(4)), 'true');
COMMIT;
BEGIN;
SET LOCAL ROLE anon;
SELECT expect('a visitor reads none', outcome('SELECT 1 FROM basket_links'), '42501');
COMMIT;

-- A deleted order leaves the basket ordered; baskets go 30 days after the last send.
DELETE FROM orders WHERE id = basket(102);
SELECT expect('still ordered once', (SELECT (order_id IS NULL AND ordered_at IS NOT NULL)::text FROM basket_links WHERE id = basket(2)), 'true');
UPDATE basket_links SET sent_at = now() - interval '31 days' WHERE id = basket(5);
DO $$ BEGIN EXECUTE (SELECT command FROM cron.asked WHERE name = 'prune-basket-links'); END $$;
SELECT expect('the old one is gone', (SELECT count(*)::text FROM basket_links), '3');
