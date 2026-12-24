-- =============================================================================
-- shopper_* / resolve_shopper_request: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after the shopper_order_page migration)
--   * The storefront server (service_role) can run every function; a browser
--     (anon, a member) can run none of the shopper ones.
--   * Confirming marks the order once and moves no status; a new phone takes
--     the mark off; the browser cannot write the mark.
--   * An edit lands only on the version that was read, only in the right shop,
--     and never once the order is packed, printed or with a courier. After the
--     shop confirmed, the phone stays. A warning can be added, never removed.
--   * Cancel is direct before the shop confirmed, a request after it.
--   * Each request opens only at its step, once per kind, ten per order.
--   * The order carries the oldest open request; staff answers need
--     orders.edit in that shop; a cancelled order closes its cancel request.
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error.
-- =============================================================================

BEGIN;

CREATE FUNCTION pg_temp.expect(got text, want text, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '%: got %, want %', what, got, want; END IF;
END $$;
CREATE FUNCTION pg_temp.ord(n text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || n)::uuid $$;
CREATE FUNCTION pg_temp.shop(n text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid $$;
CREATE FUNCTION pg_temp.refused(_sql text, _state text, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE _sql;
    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_temp.expect(SQLSTATE, _state, what);
        RETURN;
    END;
    RAISE EXCEPTION '%: was allowed', what;
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon, service_role;

SET LOCAL ROLE service_role;

-- Confirm: marked once, status untouched, nothing for another shop's id.
SELECT pg_temp.expect((public.shopper_confirm_order(pg_temp.ord('a1'), pg_temp.shop('b')))::text, NULL, 'confirm through another shop');
SELECT public.shopper_confirm_order(pg_temp.ord('a1'), pg_temp.shop('a'));
SELECT public.shopper_confirm_order(pg_temp.ord('a1'), pg_temp.shop('a'));
SELECT pg_temp.expect((SELECT status || ' ' || (self_confirmed_at IS NOT NULL) FROM public.orders WHERE id = pg_temp.ord('a1')), 'new true', 'confirm keeps the status');
SELECT pg_temp.expect((SELECT count(*)::text FROM public.order_events WHERE kind = 'self_confirmed'), '1', 'one history line');
SELECT pg_temp.expect((public.shopper_confirm_order(pg_temp.ord('a3'), pg_temp.shop('a')))::text, NULL, 'confirm on the road');

-- Edit: right version and shop only.
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a1'), pg_temp.shop('a'))::text, 'true', 'open order');
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a1'), pg_temp.shop('b'))::text, 'false', 'open order, other shop');
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a3'), pg_temp.shop('a'))::text, 'false', 'order on the road');
SELECT pg_temp.expect(public.shopper_edit_order(pg_temp.ord('a1'), pg_temp.shop('a'), 1, '{"city":"x"}')::text, NULL, 'old version');
SELECT pg_temp.expect(public.shopper_edit_order(pg_temp.ord('a1'), pg_temp.shop('b'), 2, '{"city":"x"}')::text, NULL, 'other shop');
SELECT pg_temp.expect(public.shopper_edit_order(pg_temp.ord('a1'), pg_temp.shop('a'), 2,
    '{"governorate_code":"BSR","city":"Zubair","status":"completed","needs_attention":true,"attention_reasons":["order_edited"]}')::text, '3', 'edit the address');
SELECT pg_temp.expect((SELECT concat_ws(' ', governorate_code, coalesce(validated_governorate_code, '-'), city, status, price, needs_attention, attention_reasons::text)
    FROM public.orders WHERE id = pg_temp.ord('a1')), 'BSR - Zubair new 25000 t {order_edited}', 'only the named keys changed');
SELECT pg_temp.expect((SELECT actor_name FROM public.notifications WHERE type = 'order.updated' AND entity_id = pg_temp.ord('a1')), 'Customer', 'the feed names the shopper');
SELECT public.shopper_edit_order(pg_temp.ord('a1'), pg_temp.shop('a'), 3, '{"phone":"07800000000","needs_attention":false,"attention_reasons":[]}');
SELECT pg_temp.expect((SELECT concat_ws(' ', phone, self_confirmed_at IS NULL, needs_attention) FROM public.orders WHERE id = pg_temp.ord('a1')),
    '07800000000 t t', 'a new phone is not confirmed, a warning stays');
SELECT pg_temp.expect((SELECT shopper_edited::text FROM public.orders WHERE id = pg_temp.ord('a1')), '{address,phone}', 'the card can say what the shopper changed');
SELECT pg_temp.refused($q$SELECT public.shopper_edit_order(pg_temp.ord('a1'), pg_temp.shop('a'), 4, '{"items":[]}')$q$, '22023', 'an order with no pieces');

-- The shop confirmed: the address may change, the phone may not.
SELECT pg_temp.expect(public.shopper_edit_order(pg_temp.ord('a2'), pg_temp.shop('a'), 1, '{"phone":"07800000000"}')::text, NULL, 'phone after confirm');
SELECT pg_temp.expect(public.shopper_edit_order(pg_temp.ord('a2'), pg_temp.shop('a'), 1, '{"city":"Mansour"}')::text, '2', 'address after confirm');

-- Closed by packing, printing, a courier.
SAVEPOINT s;
INSERT INTO public.order_packs VALUES (pg_temp.ord('a1'), pg_temp.shop('a'));
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a1'), pg_temp.shop('a'))::text, 'false', 'packed');
SELECT pg_temp.expect(public.shopper_cancel_order(pg_temp.ord('a1'), pg_temp.shop('a'), 'x')::text, 'false', 'cancel a packed order');
ROLLBACK TO s;
UPDATE public.orders SET printed_at = now() WHERE id = pg_temp.ord('a1');
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a1'), pg_temp.shop('a'))::text, 'false', 'printed');
ROLLBACK TO s;
INSERT INTO public.prime_shipments VALUES (pg_temp.ord('a1'), pg_temp.shop('a'), NULL);
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a1'), pg_temp.shop('a'))::text, 'false', 'with the courier');
UPDATE public.prime_shipments SET cancelled_at = now();
SELECT pg_temp.expect(public.shopper_order_editable(pg_temp.ord('a1'), pg_temp.shop('a'))::text, 'true', 'taken back from the courier');
ROLLBACK TO s;

-- Cancel: direct before the shop confirmed, never after, never without a reason.
SELECT pg_temp.refused($q$SELECT public.shopper_cancel_order(pg_temp.ord('a1'), pg_temp.shop('a'), ' ')$q$, '22023', 'cancel without a reason');
SELECT pg_temp.expect(public.shopper_cancel_order(pg_temp.ord('a2'), pg_temp.shop('a'), 'غيرت رأيي')::text, 'false', 'cancel a confirmed order');
SELECT pg_temp.expect(public.shopper_cancel_order(pg_temp.ord('a1'), pg_temp.shop('a'), 'غيرت رأيي')::text, 'true', 'cancel');
SELECT pg_temp.expect((SELECT concat_ws(' ', status, reason_id, last_status_changed_by_name) FROM public.orders WHERE id = pg_temp.ord('a1')),
    'cancelled 00000000-0000-0000-0000-0000000000e1 Customer', 'cancelled with the shop''s own reason');
SELECT public.shopper_cancel_order(pg_temp.ord('b1'), pg_temp.shop('b'), 'غيرت رأيي');
SELECT pg_temp.expect((SELECT status || coalesce(reason_id::text, '') FROM public.orders WHERE id = pg_temp.ord('b1')), 'cancelled', 'never another shop''s reason row');

-- Requests open at their own step only.
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a2'), pg_temp.shop('a'), 'not_home', '{}'), 'closed', 'not home before the road');
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a3'), pg_temp.shop('b'), 'not_home', '{}'), 'closed', 'request through another shop');
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a3'), pg_temp.shop('a'), 'exchange', '{}'), 'closed', 'exchange on the road');
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a3'), pg_temp.shop('a'), 'nonsense', '{}'), 'closed', 'an unknown kind');
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a3'), pg_temp.shop('a'), 'not_home', '{"way":"day"}'), 'sent', 'not home');
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a3'), pg_temp.shop('a'), 'not_home', '{"way":"person"}'), 'sent', 'not home again');
SELECT pg_temp.expect((SELECT count(*) || (min(details::text)) FROM public.order_shopper_requests WHERE order_id = pg_temp.ord('a3')), '1{"way": "person"}', 'the open request changed, none added');
SELECT pg_temp.expect((SELECT count(*)::text FROM public.notifications WHERE type = 'order.shopper_request'), '1', 'the shop is told once');
SELECT pg_temp.expect((SELECT shopper_request FROM public.orders WHERE id = pg_temp.ord('a3')), 'not_home', 'the order carries it');
SELECT pg_temp.expect(public.notification_kind('order.shopper_request', 'orders'), 'attention', 'it waits for a person');

-- Ten on one order is enough.
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a4'), pg_temp.shop('a'), 'exchange', '{}'), 'sent', 'exchange');
SAVEPOINT s;
INSERT INTO public.order_shopper_requests (tenant_id, order_id, kind, status, resolved_at)
    SELECT pg_temp.shop('a'), pg_temp.ord('a4'), 'problem', 'done', now() FROM generate_series(1, 9);
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a4'), pg_temp.shop('a'), 'problem', '{}'), 'limit', 'the eleventh request');
ROLLBACK TO s;

-- A confirmed order: cancel is asked for, and cancelling it answers.
SELECT pg_temp.expect(public.shopper_send_request(pg_temp.ord('a2'), pg_temp.shop('a'), 'cancel', '{}'), 'sent', 'ask to cancel');
UPDATE public.orders SET status = 'cancelled' WHERE id = pg_temp.ord('a2');
SELECT pg_temp.expect((SELECT r.status || coalesce(o.shopper_request, '') FROM public.order_shopper_requests r JOIN public.orders o ON o.id = r.order_id
    WHERE r.order_id = pg_temp.ord('a2')), 'done', 'cancelling answered it');

-- Staff answer. A replacement has to be this order's own.
SELECT pg_temp.refused($q$SELECT public.resolve_shopper_request((SELECT id FROM public.order_shopper_requests WHERE kind = 'exchange'), true, NULL, pg_temp.ord('b1'))$q$, '22023', 'another shop''s order as the replacement');
RESET ROLE;
SELECT set_config('test.request', (SELECT id::text FROM public.order_shopper_requests WHERE kind = 'exchange'), true),
       set_config('test.uid', '00000000-0000-0000-0000-0000000000f1', true),
       set_config('test.tenant', pg_temp.shop('b')::text, true),
       set_config('test.perms', 'orders.edit', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect((SELECT count(*)::text FROM public.order_shopper_requests), '0', 'another shop reads none');
SELECT pg_temp.refused($q$SELECT public.resolve_shopper_request(current_setting('test.request')::uuid, true)$q$, '42501', 'another shop answers');
SELECT set_config('test.tenant', pg_temp.shop('a')::text, true), set_config('test.perms', '', true);
SELECT pg_temp.expect((SELECT count(*)::text FROM public.order_shopper_requests), '3', 'the shop reads its own');
SELECT pg_temp.refused($q$SELECT public.resolve_shopper_request(current_setting('test.request')::uuid, true)$q$, '42501', 'a member without orders.edit answers');
SELECT set_config('test.perms', 'orders.edit', true);
RESET ROLE;
INSERT INTO public.notification_user_state (notification_id, user_id, read_at)
    SELECT id, '00000000-0000-0000-0000-0000000000f1', now() FROM public.notifications WHERE entity_id = pg_temp.ord('a4');
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect((SELECT count(*)::text FROM public.notification_attention() WHERE entity_id = pg_temp.ord('a4')), '1', 'read but not answered: still waiting');
SELECT pg_temp.expect(public.resolve_shopper_request(current_setting('test.request')::uuid, true, ' ok ', pg_temp.ord('a5'))::text, 'true', 'staff answer');
SELECT pg_temp.expect(public.resolve_shopper_request(current_setting('test.request')::uuid, false)::text, 'false', 'answered once');
SELECT pg_temp.expect((SELECT concat_ws(' ', status, reply, right(result_order_id::text, 2), right(resolved_by::text, 2))
    FROM public.order_shopper_requests WHERE id = current_setting('test.request')::uuid), 'done ok a5 f1', 'the answer');

SELECT pg_temp.expect((SELECT count(*)::text FROM public.notification_attention() WHERE entity_id = pg_temp.ord('a4')), '0', 'answered: off the list');

-- The browser: no shopper function, no direct write, no self-confirm mark.
SELECT pg_temp.refused($q$SELECT public.shopper_confirm_order(pg_temp.ord('a1'), pg_temp.shop('a'))$q$, '42501', 'a member confirms for the shopper');
SELECT pg_temp.refused($q$INSERT INTO public.order_shopper_requests (tenant_id, order_id, kind) VALUES (pg_temp.shop('a'), pg_temp.ord('a4'), 'problem')$q$, '42501', 'a member writes a request');
UPDATE public.orders SET self_confirmed_at = now(), shopper_request = 'problem', shopper_edited = '{items}' WHERE id = pg_temp.ord('a4');
RESET ROLE;
SELECT pg_temp.expect((SELECT concat_ws(' ', self_confirmed_at IS NULL, shopper_request IS NULL, shopper_edited IS NULL) FROM public.orders WHERE id = pg_temp.ord('a4')), 't t t', 'the browser cannot set the marks');
SET LOCAL ROLE anon;
SELECT pg_temp.refused($q$SELECT public.shopper_cancel_order(pg_temp.ord('a4'), pg_temp.shop('a'), 'x')$q$, '42501', 'anon cancels');
SELECT pg_temp.refused($q$SELECT public.resolve_shopper_request(current_setting('test.request')::uuid, true)$q$, '42501', 'anon answers');
SELECT pg_temp.refused($q$SELECT 1 FROM public.order_shopper_requests$q$, '42501', 'anon reads requests');
RESET ROLE;

SELECT 'ALL ASSERTIONS PASSED' AS result;
ROLLBACK;
