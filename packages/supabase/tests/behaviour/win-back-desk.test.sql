-- The win-back desk: who is on today's list, one message in 30 days across the
-- team, "do not message again" for good, and what counts as coming back.

CREATE FUNCTION pg_temp.ok(p_what text, p_ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', p_what; END IF; END $$;

CREATE FUNCTION pg_temp.refused(p_sql text, p_like text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN false;
EXCEPTION WHEN OTHERS THEN RETURN SQLERRM LIKE p_like; END $$;

-- The phones on today's list, in order.
CREATE FUNCTION pg_temp.phones() RETURNS text[] LANGUAGE sql AS $$
    SELECT coalesce(array_agg(p ->> 'phone' ORDER BY n), '{}')
      FROM jsonb_array_elements(public.win_back_today() -> 'people') WITH ORDINALITY AS e(p, n);
$$;
CREATE FUNCTION pg_temp.person(p_phone text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT p FROM jsonb_array_elements(public.win_back_today() -> 'people') p WHERE p ->> 'phone' = p_phone;
$$;

-- One customer with one delivered order, `p_days` ago.
CREATE FUNCTION pg_temp.buyer(p_phone text, p_days integer, p_count integer DEFAULT 1, p_product uuid DEFAULT NULL,
                              p_tenant uuid DEFAULT '00000000-0000-0000-0000-0000000000a1') RETURNS void LANGUAGE sql AS $$
    INSERT INTO public.mv_customer_metrics (tenant_id, customer_phone, latest_name, completed_count, last_order_date)
    VALUES (p_tenant, p_phone, 'customer ' || p_phone, p_count, now() - make_interval(days => p_days));
    INSERT INTO public.orders (tenant_id, phone, status, items, created_at)
    VALUES (p_tenant, '0' || p_phone, 'completed',
            jsonb_build_array(jsonb_build_object('name', 'on the order', 'product_id', p_product)), now() - make_interval(days => p_days));
$$;

INSERT INTO public.tenants VALUES ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');
SET test.tenant = '00000000-0000-0000-0000-0000000000a1';
SET test.uid = '00000000-0000-0000-0000-000000000001';
SET test.can = 'customers.edit';
SET test.plan = 'whatsapp.broadcast';

INSERT INTO public.products (id, tenant_id, name, short_name, stock_quantity, reserved_quantity, is_visible, made_to_order) VALUES
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'long name', 'short', 5, 0, true, false),
    ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'all reserved', NULL, 2, 2, true, false),
    ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', 'hidden', NULL, 5, 0, false, false),
    ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000a1', 'made to order', NULL, 0, 0, true, true),
    ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000a2', 'the other shop''s', NULL, 5, 0, true, false);

-- On the list: twice buyers first, then the most recently quiet.
SELECT pg_temp.buyer('7700000001', 70, 1, '00000000-0000-0000-0000-0000000000b1');
SELECT pg_temp.buyer('7700000002', 90, 1, '00000000-0000-0000-0000-0000000000b2');
SELECT pg_temp.buyer('7700000003', 200, 3, '00000000-0000-0000-0000-0000000000b3');
SELECT pg_temp.buyer('7700000004', 100, 2, '00000000-0000-0000-0000-0000000000b4');
SELECT pg_temp.buyer('7700000005', 120, 1, '00000000-0000-0000-0000-0000000000b5');
-- Left out, each for one reason.
SELECT pg_temp.buyer('7710000001', 59);
SELECT pg_temp.buyer('7710000002', 70); UPDATE public.mv_customer_metrics SET rejected_count = 1 WHERE customer_phone = '7710000002';
SELECT pg_temp.buyer('7710000003', 70); UPDATE public.mv_customer_metrics SET refund_count = 1 WHERE customer_phone = '7710000003';
SELECT pg_temp.buyer('7710000004', 70, 0);
SELECT pg_temp.buyer('7710000005', 70); INSERT INTO public.blacklist VALUES ('00000000-0000-0000-0000-0000000000a1', '+9647710000005');
SELECT pg_temp.buyer('7710000006', 70); INSERT INTO public.customer_trust VALUES ('00000000-0000-0000-0000-0000000000a1', '07710000006', 'blocked');
SELECT pg_temp.buyer('7710000007', 70); INSERT INTO public.orders (tenant_id, phone, status, created_at) VALUES ('00000000-0000-0000-0000-0000000000a1', '07710000007', 'in_transit', now() - interval '65 days');
-- Ordered an hour ago; the customer numbers have not been refreshed yet.
SELECT pg_temp.buyer('7710000008', 70); INSERT INTO public.orders (tenant_id, phone, status, created_at) VALUES ('00000000-0000-0000-0000-0000000000a1', '9647710000008', 'new', now() - interval '1 hour');
SELECT pg_temp.buyer('771', 70);
SELECT pg_temp.buyer('7720000001', 70, 2, NULL, '00000000-0000-0000-0000-0000000000a2');

SELECT pg_temp.ok('the list and its order', pg_temp.phones() = ARRAY['7700000004', '7700000003', '7700000001', '7700000002', '7700000005']);
SELECT pg_temp.ok('a product in stock is named by its short name', pg_temp.person('7700000001') -> 'product' ->> 'name' = 'short');
SELECT pg_temp.ok('a product made to order needs no stock', pg_temp.person('7700000004') -> 'product' ->> 'name' = 'made to order');
SELECT pg_temp.ok('nothing left to sell', pg_temp.person('7700000002') -> 'product' = 'null');
SELECT pg_temp.ok('a hidden product', pg_temp.person('7700000003') -> 'product' = 'null');
SELECT pg_temp.ok('another shop''s product', pg_temp.person('7700000005') -> 'product' = 'null');
SELECT pg_temp.ok('what was bought still shows', pg_temp.person('7700000002') ->> 'item_name' = 'on the order');

-- One message in 30 days, whoever on the team sends it.
SELECT pg_temp.ok('first message', public.win_back_mark('07700000001', 'opened') ->> 'state' = 'saved');
SET test.uid = '00000000-0000-0000-0000-000000000002';
SELECT pg_temp.ok('a colleague is told', public.win_back_mark('7700000001', 'opened') = '{"state": "already", "by": "user 1"}');
SELECT pg_temp.ok('no second row', (SELECT count(*) FROM public.win_back_messages) = 1);
SELECT pg_temp.ok('stays on today''s list, ticked, in its place',
    pg_temp.phones() = ARRAY['7700000004', '7700000003', '7700000001', '7700000002', '7700000005']
    AND pg_temp.person('7700000001') ->> 'opened_by' = 'user 1');
-- Six: the two with an order still open leave only at the last check, on the orders.
SELECT pg_temp.ok('counted', (public.win_back_today() ->> 'opened')::int = 1 AND (public.win_back_today() ->> 'quiet_total')::int = 6);
SELECT pg_temp.ok('taken back', public.win_back_undo('7700000001'));
SELECT pg_temp.ok('and off the count', public.win_back_today() ->> 'opened' = '0');
SELECT pg_temp.ok('nothing more to take back', NOT public.win_back_undo('7700000001'));
SELECT public.win_back_mark('7700000001', 'opened');
UPDATE public.win_back_messages SET created_at = now() - interval '29 days';
SELECT pg_temp.ok('29 days later: not yet', NOT '7700000001' = ANY (pg_temp.phones()));
SELECT pg_temp.ok('an older day''s mark is not taken back', NOT public.win_back_undo('7700000001'));
UPDATE public.win_back_messages SET created_at = now() - interval '31 days';
SELECT pg_temp.ok('31 days later: again', '7700000001' = ANY (pg_temp.phones()));

-- Not today, and never.
SELECT public.win_back_mark('7700000002', 'skipped');
SELECT pg_temp.ok('skipped today', NOT '7700000002' = ANY (pg_temp.phones()));
UPDATE public.win_back_messages SET created_at = now() - interval '2 days' WHERE action = 'skipped';
SELECT pg_temp.ok('back another day', '7700000002' = ANY (pg_temp.phones()));
SELECT public.win_back_mark('7700000003', 'opened'), public.win_back_mark('7700000003', 'stop');
SELECT pg_temp.ok('stopped: off the list at once', NOT '7700000003' = ANY (pg_temp.phones()));
UPDATE public.win_back_messages SET created_at = now() - interval '2 years' WHERE customer_phone = '7700000003';
SELECT pg_temp.ok('stopped for good', NOT '7700000003' = ANY (pg_temp.phones()) AND public.win_back_mark('7700000003', 'opened') ->> 'state' = 'stopped');

-- Twenty a day, and no more once twenty are done.
SELECT pg_temp.buyer((7730000000 + n)::text, 300 + n) FROM generate_series(1, 40) n;
SELECT pg_temp.ok('twenty', cardinality(pg_temp.phones()) = 20);
SELECT public.win_back_mark(p, 'opened') FROM unnest(pg_temp.phones()) p;
SELECT pg_temp.ok('the day is done', (public.win_back_today() ->> 'opened')::int = 20 AND cardinality(pg_temp.phones()) = 20
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.win_back_today() -> 'people') p WHERE p ->> 'opened_at' IS NULL));

-- Coming back: an order within 14 days after the message, still standing.
TRUNCATE public.win_back_messages;
INSERT INTO public.win_back_messages (tenant_id, customer_phone, action, created_at)
SELECT '00000000-0000-0000-0000-0000000000a1', (7730000000 + n)::text, 'opened', now() - interval '20 days' FROM generate_series(1, 6) n;
INSERT INTO public.orders (tenant_id, phone, status, price, created_at, is_test) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '07730000001', 'new', 10000, now() - interval '18 days', false),
    ('00000000-0000-0000-0000-0000000000a1', '07730000001', 'new', 5000, now() - interval '8 days', false),
    ('00000000-0000-0000-0000-0000000000a1', '07730000002', 'cancelled', 10000, now() - interval '18 days', false),
    ('00000000-0000-0000-0000-0000000000a1', '07730000003', 'delivered', 10000, now() - interval '5 days', false),
    ('00000000-0000-0000-0000-0000000000a1', '07730000004', 'delivered', 10000, now() - interval '21 days', false),
    ('00000000-0000-0000-0000-0000000000a1', '07730000005', 'delivered', 10000, now() - interval '18 days', true),
    ('00000000-0000-0000-0000-0000000000a2', '07730000006', 'delivered', 10000, now() - interval '18 days', false);
SELECT pg_temp.ok('who came back: ' || (public.win_back_today() -> 'results')::text,
    public.win_back_today() -> 'results' = '{"messages": 6, "returned": 1, "sales": 15000, "weeks": [0, 1, 0, 0]}');

-- The shop's own wording.
SELECT public.win_back_save_message('  hello {name}  ');
SELECT pg_temp.ok('saved', public.win_back_today() ->> 'message' = 'hello {name}');
SET test.tenant = '00000000-0000-0000-0000-0000000000a2';
SELECT pg_temp.ok('another shop sees its own people, no wording, no results',
    pg_temp.phones() = ARRAY['7720000001'] AND public.win_back_today() ->> 'message' IS NULL AND public.win_back_today() -> 'results' ->> 'messages' = '0');
SELECT pg_temp.ok('another shop''s customer cannot be marked', pg_temp.refused($$SELECT public.win_back_mark('7700000001', 'stop')$$, 'customer not found'));
SET test.tenant = '00000000-0000-0000-0000-0000000000a1';
SELECT public.win_back_save_message('');
SELECT pg_temp.ok('empty goes back to Fermi''s', public.win_back_today() ->> 'message' IS NULL);

-- «وقف» days later: find them, stop them, take it back.
CREATE FUNCTION pg_temp.contacts(p_search text, p_list text) RETURNS text[] LANGUAGE sql AS $$
    SELECT coalesce(array_agg(p ->> 'phone' ORDER BY n), '{}')
      FROM jsonb_array_elements(public.win_back_contacts(p_search) -> p_list) WITH ORDINALITY AS e(p, n);
$$;
TRUNCATE public.win_back_messages;
UPDATE public.mv_customer_metrics SET latest_name = 'أحمد كريم' WHERE customer_phone = '7700000001';
INSERT INTO public.win_back_messages (tenant_id, customer_phone, action, created_at) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '7700000001', 'opened', now() - interval '40 days'),
    ('00000000-0000-0000-0000-0000000000a1', '7700000001', 'opened', now() - interval '5 days'),
    ('00000000-0000-0000-0000-0000000000a1', '7700000002', 'opened', now() - interval '2 days'),
    ('00000000-0000-0000-0000-0000000000a1', '7700000003', 'skipped', now() - interval '1 day'),
    ('00000000-0000-0000-0000-0000000000a2', '7720000001', 'opened', now() - interval '1 day');
SELECT pg_temp.ok('everyone messaged, once each, latest first; not the skipped, not another shop''s',
    pg_temp.contacts('', 'messaged') = ARRAY['7700000002', '7700000001'] AND pg_temp.contacts(NULL, 'messaged') = ARRAY['7700000002', '7700000001']);
SELECT pg_temp.ok('found by: ' || q, pg_temp.contacts(q, 'messaged') = ARRAY['7700000001'])
  FROM unnest(ARRAY['احمد', ' أحمد ', '07700000001', '+964 770 000 0001', '٠٧٧٠٠٠٠٠٠٠١', '0001']) q;
SELECT pg_temp.ok('nobody by that name', pg_temp.contacts('سعاد', 'messaged') = '{}');
SELECT pg_temp.ok('a sign alone matches nothing by number', pg_temp.contacts('+', 'messaged') = '{}');
SELECT pg_temp.ok('stopped days after the message', public.win_back_mark('7700000001', 'stop') ->> 'state' = 'saved');
SELECT pg_temp.ok('moves to the stopped', pg_temp.contacts('', 'messaged') = ARRAY['7700000002'] AND pg_temp.contacts('', 'stopped') = ARRAY['7700000001']);
SELECT pg_temp.ok('the total does not follow the search',
    pg_temp.contacts('سعاد', 'stopped') = '{}' AND (public.win_back_contacts('سعاد') ->> 'stopped_total')::int = 1);
SELECT pg_temp.ok('a group message leaves them out, however the number is written',
    public.win_back_stopped(ARRAY['07700000001', '7700000002', '+9647700000001']) = ARRAY['07700000001', '+9647700000001']);
SELECT pg_temp.ok('no numbers, no answer', public.win_back_stopped('{}') = '{}' AND public.win_back_stopped(NULL) = '{}');
SET test.tenant = '00000000-0000-0000-0000-0000000000a2';
SELECT pg_temp.ok('another shop neither sees the stop nor lifts it',
    public.win_back_stopped(ARRAY['7700000001']) = '{}' AND NOT public.win_back_allow_again('7700000001') AND pg_temp.contacts('', 'stopped') = '{}');
SET test.tenant = '00000000-0000-0000-0000-0000000000a1';
UPDATE public.win_back_messages SET created_at = now() - interval '3 days' WHERE action = 'stop';
SELECT pg_temp.ok('lifted on a later day', public.win_back_allow_again('07700000001') AND NOT public.win_back_allow_again('07700000001'));
SELECT pg_temp.ok('and the 30 days still count', NOT '7700000001' = ANY (pg_temp.phones()) AND public.win_back_mark('7700000001', 'opened') ->> 'state' = 'already');

-- Who may: the permission and the plan, on every call.
SET test.can = 'customers.view';
SELECT pg_temp.ok('no permission: ' || call, pg_temp.refused('SELECT public.' || call, 'not allowed'))
  FROM unnest(ARRAY['win_back_today()', $$win_back_mark('7700000001', 'opened')$$, $$win_back_undo('7700000001')$$, $$win_back_save_message('x')$$, $$win_back_contacts('')$$, $$win_back_allow_again('7700000001')$$]) call;
SET test.can = 'customers.edit';
SET test.plan = '';
SELECT pg_temp.ok('no plan: ' || call, pg_temp.refused('SELECT public.' || call, 'plan_locked_%'))
  FROM unnest(ARRAY['win_back_today()', $$win_back_mark('7700000001', 'opened')$$, $$win_back_undo('7700000001')$$, $$win_back_save_message('x')$$, $$win_back_contacts('')$$, $$win_back_allow_again('7700000001')$$]) call;

SELECT pg_temp.ok('the tables are read only through the functions',
    NOT has_table_privilege('authenticated', 'public.win_back_messages', 'SELECT') AND NOT has_table_privilege('anon', 'public.win_back_messages', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.win_back_wording', 'UPDATE')
    AND NOT has_function_privilege('anon', 'public.win_back_contacts(text)', 'EXECUTE') AND NOT has_function_privilege('anon', 'public.win_back_allow_again(text)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.win_back_stopped(text[])', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.win_back_today()', 'EXECUTE') AND NOT has_function_privilege('anon', 'public.win_back_mark(text,text)', 'EXECUTE'));

-- With the app's own rights, not the owner's.
SET test.plan = 'whatsapp.broadcast';
BEGIN;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    IF public.win_back_mark('7700000005', 'opened') ->> 'state' <> 'saved' THEN RAISE EXCEPTION 'FAILED: a member cannot mark'; END IF;
    IF public.win_back_today() ->> 'opened' <> '1' THEN RAISE EXCEPTION 'FAILED: a member cannot read the day'; END IF;
    IF NOT public.win_back_undo('7700000005') THEN RAISE EXCEPTION 'FAILED: a member cannot take a mark back'; END IF;
    PERFORM public.win_back_save_message('hello');
    PERFORM public.win_back_mark('7700000005', 'stop');
    IF public.win_back_stopped(ARRAY['7700000005']) <> ARRAY['7700000005'] THEN RAISE EXCEPTION 'FAILED: a member cannot read a stop'; END IF;
    IF public.win_back_contacts('') ->> 'stopped_total' <> '1' THEN RAISE EXCEPTION 'FAILED: a member cannot read the stopped'; END IF;
    IF NOT public.win_back_allow_again('7700000005') THEN RAISE EXCEPTION 'FAILED: a member cannot lift a stop'; END IF;
    BEGIN
        PERFORM public.win_back_allowed('00000000-0000-0000-0000-0000000000a1');
        RAISE EXCEPTION 'FAILED: the inner check is open to members';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
ROLLBACK;
