-- Behaviour test for public.push_rings: which notifications pop up on the
-- computer (concept B, 7 Dec 2026; status changes back the same day).

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

CREATE FUNCTION pg_temp.rings(p_type text, p_category text, p_actor text, p_payload jsonb,
                              p_entity uuid DEFAULT '30000000-0000-4000-8000-0000000000b2')
RETURNS boolean LANGUAGE sql AS $$ SELECT public.push_rings(p_type, p_category, p_actor, p_payload, p_entity) $$;

-- New orders ring; an unfinished checkout does not.
SELECT pg_temp.check(pg_temp.rings('order.created', 'orders', 'Automation', '{"new_status":"new"}'), 'a new order rings');
SELECT pg_temp.check(pg_temp.rings('order.created', 'orders', 'karrar', '{"new_status":"confirmed"}'), 'an order made confirmed rings');
SELECT pg_temp.check(NOT pg_temp.rings('order.created', 'orders', 'Automation', '{"new_status":"pending_checkout"}'), 'an unfinished checkout stays quiet');

-- Every real status move rings (Ali, 7 Dec 05:46: "bring status changes on pc").
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'Automation', '{"old_status":"new","new_status":"contacted"}'), 'bot sent the confirm message rings');
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'Automation', '{"old_status":"contacted","new_status":"confirmed"}'), 'customer confirmed rings');
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'noor', '{"old_status":"confirmed","new_status":"in_transit"}'), 'handed to the courier rings');
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'Automation', '{"old_status":"in_transit","new_status":"delivered"}', '30000000-0000-4000-8000-0000000000a1'), 'delivered rings, Prime order too');
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'Mohammed', '{"old_status":"confirmed","new_status":"cancelled"}'), 'a teammate cancelling rings');
SELECT pg_temp.check(NOT pg_temp.rings('order.status_changed', 'orders', 'noor', '{"old_status":"confirmed","new_status":"confirmed"}'), 'no real move: quiet');
SELECT pg_temp.check(NOT pg_temp.rings('order.status_changed', 'orders', 'noor', '{}'), 'no status in the row: quiet');

-- The customer cancelling on WhatsApp rings.
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'Automation', '{"old_status":"contacted","new_status":"cancelled"}'), 'customer cancelled on WhatsApp rings');

-- Refused at the door / coming back rings once: from the status when there is
-- no Prime parcel, else from Prime's own row.
SELECT pg_temp.check(pg_temp.rings('order.status_changed', 'orders', 'noor', '{"old_status":"in_transit","new_status":"rejected"}'), 'refused, no Prime parcel: rings');
SELECT pg_temp.check(NOT pg_temp.rings('order.status_changed', 'orders', 'Automation', '{"old_status":"in_transit","new_status":"return_pending"}', '30000000-0000-4000-8000-0000000000a1'), 'coming back with a Prime parcel: the status row stays quiet');
SELECT pg_temp.check(pg_temp.rings('prime.returning', 'delivery', 'Automation', '{}', '30000000-0000-4000-8000-0000000000a1'), 'Prime''s coming-back row rings');
SELECT pg_temp.check(NOT pg_temp.rings('order.status_changed', 'orders', 'Automation', '{"old_status":"in_transit","new_status":"refund_delivered"}', '30000000-0000-4000-8000-0000000000a2'), 'an exchange the sync closes stays quiet');
SELECT pg_temp.check(pg_temp.rings('order.customer_reply', 'orders', 'Automation', '{}', NULL), 'a customer reply that contradicts the order rings');

-- Prime: problems ring, deliveries, the day and payments do not.
SELECT pg_temp.check(pg_temp.rings('prime.cancelled', 'delivery', 'Automation', '{}'), 'Prime cancelled rings');
SELECT pg_temp.check(pg_temp.rings('prime.partial', 'delivery', 'Automation', '{}'), 'partly delivered rings');
SELECT pg_temp.check(NOT pg_temp.rings('prime.delivered', 'delivery', 'Automation', '{}'), 'Prime delivered: bell');
SELECT pg_temp.check(NOT pg_temp.rings('prime.daily', 'delivery', 'Automation', '{}'), 'Prime day: bell');
SELECT pg_temp.check(NOT pg_temp.rings('prime.payment', 'delivery', 'Automation', '{}'), 'Prime payment: bell');

-- Needs you rings.
SELECT pg_temp.check(pg_temp.rings('order.sla_breached', 'orders', 'Automation', '{}'), 'orders waiting rings');
SELECT pg_temp.check(pg_temp.rings('inventory.out_of_stock', 'inventory', 'Automation', '{}'), 'out of stock rings');
SELECT pg_temp.check(pg_temp.rings('finance.wallet_empty', 'finance', 'Automation', '{}'), 'wallet empty rings');

-- Carts and edits stay in the bell; a bulk move rings once.
SELECT pg_temp.check(NOT pg_temp.rings('customer.cart_recovered', 'customer', 'Automation', '{}'), 'cart came back: bell');
SELECT pg_temp.check(NOT pg_temp.rings('order.updated', 'orders', 'noor', '{}'), 'order edited: bell');
SELECT pg_temp.check(pg_temp.rings('order.bulk_status_changed', 'orders', 'noor', '{}'), 'bulk move rings');

-- People: mentions, support replies, who joins the shop.
SELECT pg_temp.check(pg_temp.rings('chat.mention', 'chat', 'noor', '{}'), 'a mention rings');
SELECT pg_temp.check(pg_temp.rings('support.reply', 'support', 'Fermi', '{}'), 'a support reply rings');
SELECT pg_temp.check(pg_temp.rings('team.member_joined', 'team', 'Automation', '{}'), 'someone joined the shop rings');
SELECT pg_temp.check(NOT pg_temp.rings('support.solved', 'support', 'Fermi', '{}'), 'chat marked solved: bell');
SELECT pg_temp.check(NOT pg_temp.rings('wallet.topup_approved', 'finance', 'Fermi', '{}'), 'top-up approved: bell');
