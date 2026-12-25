-- Behaviour test for the admin app's My work page and top search (package 4):
-- admin_my_work, admin_find and admin_mask_phone, run against the newest
-- definitions in packages/supabase/migrations (run.sh) and called as the
-- service role, the admin app's own access. Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   My work lists only the person's own calls (shops they own), due by the
--   end of today in Baghdad, late first; done tasks, tomorrow's tasks, demo
--   and cancelled shops are left out; calls on shops nobody owns are counted
--   as unowned, on nobody's list;
--   chats: waiting on us and owned by the person, or unowned on their shop,
--   or unowned on a shop nobody owns (free); never someone else's chat;
--   shops in trouble: only the person's shops;
--   receipts: undecided ones the person took or nobody took;
--   done today: their staff log lines and chats answered since Baghdad
--   midnight, not yesterday's, not someone else's;
--   lists stop at 8 rows but count everything;
--   the team lists every active login with its counts, not a switched-off one;
--   search finds an order by its number or its start, a customer by any 6+
--   digits of a phone (Arabic digits, +964 and a second phone too), groups
--   phones into one customer with the most used name, finds shops by number,
--   name and owner phone, leaves deleted orders out, caps orders at 20;
--   phones are half hidden unless the caller asks with _mask false, and the
--   address goes only with full phones;
--   both are service role only.

BEGIN;

-- 12:00 Baghdad on 16 Dec 2026.
SELECT set_config('test.now', '2026-12-16 09:00:00+00', true);

INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email) VALUES
    ('00000000-0000-0000-0000-0000000000a1', 'support_staff', true, 'Noor', 'noor@x.test'),
    ('00000000-0000-0000-0000-0000000000a2', 'support_staff', true, 'Karrar', 'karrar@x.test'),
    ('00000000-0000-0000-0000-0000000000a3', 'super_admin', true, 'Ali', 'ali@x.test'),
    ('00000000-0000-0000-0000-0000000000a4', 'support_staff', false, 'Gone', 'gone@x.test');

INSERT INTO public.tenants (id, business_name, display_id, slug, city, contact_phone, status, is_demo) VALUES
    ('00000000-0000-0000-0000-000000000001', 'Rafidain Perfumes', 100184, 'rafidain', 'Baghdad', '07701112233', 'trial', false),
    ('00000000-0000-0000-0000-000000000002', 'Dijla Watches', 100185, 'dijla', 'Basra', '07802223344', 'trial', false),
    ('00000000-0000-0000-0000-000000000003', 'Hikma Books', 100186, 'hikma', 'Najaf', '07503334455', 'active', false),
    ('00000000-0000-0000-0000-000000000004', 'Demo Shop', 100159, 'mithal', 'Baghdad', '07700000000', 'trial', true),
    ('00000000-0000-0000-0000-000000000005', 'Closed Shop', 100187, 'closed', 'Erbil', '07704445566', 'cancelled', false),
    ('00000000-0000-0000-0000-000000000006', 'Karrada Mobiles', 100188, 'karrada', 'Baghdad', '07905556677', 'trial', false);

INSERT INTO public.support_shop_owners (tenant_id, admin_id) VALUES
    ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1'),
    ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1'),
    ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a2'),
    ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1'),
    ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a1');

-- Noor: late (08:00 Baghdad), due 14:00 today, due tomorrow (left out), done
-- (left out), demo and cancelled (left out). Karrar: one. Nobody's: one.
INSERT INTO public.support_tasks (id, tenant_id, kind, due_at, done_at) VALUES
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000001', 'welcome_call', '2026-12-16 05:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000002', 'store_check', '2026-12-16 11:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-000000000001', 'first_order', '2026-12-16 21:30:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-000000000002', 'trial_end', '2026-12-15 08:00:00+00', '2026-12-15 09:00:00+00'),
    ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-000000000004', 'welcome_call', '2026-12-16 05:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-000000000005', 'welcome_call', '2026-12-16 05:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-000000000003', 'welcome_call', '2026-12-16 06:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-000000000006', 'welcome_call', '2026-12-16 06:00:00+00', NULL);

INSERT INTO public.support_calls (tenant_id, admin_id, admin_name, outcome, created_at) VALUES
    ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Noor', 'no_answer', '2026-12-16 06:30:00+00');

-- Chats: Noor's own, unowned on Noor's shop, unowned on a shop nobody owns
-- (free), Karrar's own (not Noor's), unowned on Karrar's shop (not Noor's),
-- answered (not waiting).
INSERT INTO public.support_cases (id, tenant_id, status, owner_admin_id, owner_name, waiting_since, last_message_preview) VALUES
    ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 'waiting_us', '00000000-0000-0000-0000-0000000000a1', 'Noor', '2026-12-16 08:40:00+00', 'How do I print?'),
    ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000002', 'waiting_us', NULL, NULL, '2026-12-16 08:30:00+00', 'Price?'),
    ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000006', 'waiting_us', NULL, NULL, '2026-12-16 08:50:00+00', 'Hello'),
    ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-000000000001', 'waiting_us', '00000000-0000-0000-0000-0000000000a2', 'Karrar', '2026-12-16 08:00:00+00', 'Theirs'),
    ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-000000000003', 'waiting_us', NULL, NULL, '2026-12-16 08:00:00+00', 'Karrar shop'),
    ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-000000000002', 'waiting_merchant', '00000000-0000-0000-0000-0000000000a1', 'Noor', NULL, 'Answered');

-- Noor answered c6 twice today and once yesterday; Karrar answered c4 today.
INSERT INTO public.support_messages (case_id, tenant_id, sender_kind, sender_id, body, created_at) VALUES
    ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-000000000002', 'staff', '00000000-0000-0000-0000-0000000000a1', 'a', '2026-12-16 07:00:00+00'),
    ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-000000000002', 'staff', '00000000-0000-0000-0000-0000000000a1', 'b', '2026-12-16 07:05:00+00'),
    ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-000000000002', 'staff', '00000000-0000-0000-0000-0000000000a1', 'c', '2026-12-15 19:00:00+00'),
    ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-000000000001', 'staff', '00000000-0000-0000-0000-0000000000a2', 'd', '2026-12-16 07:00:00+00'),
    ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000002', 'merchant', NULL, 'e', '2026-12-16 08:30:00+00');

INSERT INTO public.test_trouble (tenant_id, problems) VALUES
    ('00000000-0000-0000-0000-000000000001', '[{"code":"wallet_empty"},{"code":"trial_ending"}]'),
    ('00000000-0000-0000-0000-000000000003', '[{"code":"billing_locked"}]');

-- Receipts: Noor took one, nobody took one, Karrar took one, one decided.
INSERT INTO public.wallet_topup_requests (id, tenant_id, amount_iqd, created_at, decided_at) VALUES
    ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000001', 25000, '2026-12-16 07:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000002', 9000, '2026-12-16 06:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-000000000003', 89000, '2026-12-16 05:00:00+00', NULL),
    ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-000000000003', 5000, '2026-12-16 04:00:00+00', '2026-12-16 04:30:00+00');
INSERT INTO public.wallet_topup_checks (request_id, claimed_by, claimed_name, claimed_at) VALUES
    ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', 'Noor', '2026-12-16 07:10:00+00'),
    ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000a2', 'Karrar', '2026-12-16 05:10:00+00');

-- Staff log: Noor two today (one after midnight Baghdad = 21:30 UTC on the
-- 15th), one yesterday; Karrar one today.
INSERT INTO public.admin_activity_logs (admin_user_id, tenant_id, action, created_at) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'support_task_logged', '2026-12-16 06:30:00+00'),
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000002', 'update_tags', '2026-12-15 21:30:00+00'),
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000002', 'update_tags', '2026-12-15 20:30:00+00'),
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000003', 'update_tags', '2026-12-16 06:00:00+00');

-- Orders. One customer (0770 123 4567) in two shops under two names, once on
-- the second phone; a deleted order with the same phone; 25 orders on one
-- phone to check the cap.
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, secondary_phone, city, address_details, status, price, items, created_at, deleted_at) VALUES
    ('00000000-0000-0000-0000-000000000001', '4261207005', 'Ahmed Kadhim', '07701234567', NULL, 'Baghdad', 'Karrada st 5', 'delivered', 29750, '[{"name":"Envoy","quantity":1}]', '2026-12-10 10:00:00+00', NULL),
    ('00000000-0000-0000-0000-000000000001', '4261207006', 'Ahmed Kadhim', '+964 770 123 4567', NULL, 'Baghdad', NULL, 'confirmed', 34750, '[]', '2026-12-12 10:00:00+00', NULL),
    ('00000000-0000-0000-0000-000000000002', '5261208001', 'Ahmad K', '07709998877', '07701234567', 'Baghdad', NULL, 'delivered', 15000, '[]', '2026-12-13 10:00:00+00', NULL),
    ('00000000-0000-0000-0000-000000000002', '5261208002', 'Ahmed Kadhim', '07701234567', NULL, 'Baghdad', NULL, 'cancelled', 15000, '[]', '2026-12-14 10:00:00+00', NULL),
    ('00000000-0000-0000-0000-000000000002', '5261208003', 'Deleted', '07701234567', NULL, 'Baghdad', NULL, 'delivered', 99000, '[]', '2026-12-15 10:00:00+00', '2026-12-15 11:00:00+00');
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, status, price, created_at)
SELECT '00000000-0000-0000-0000-000000000003', '7' || lpad(g::text, 9, '0'), 'Many', '07801111111', 'pending', 1000,
       '2026-12-01 00:00:00+00'::timestamptz + g * interval '1 hour'
  FROM generate_series(1, 25) g;

SET LOCAL ROLE service_role;

DO $test$
DECLARE
    _noor constant uuid := '00000000-0000-0000-0000-0000000000a1';
    _now constant timestamptz := '2026-12-16 09:00:00+00';
    w jsonb;
    f jsonb;
    _ids text[];
BEGIN
    w := public.admin_my_work(_noor, _now);

    -- Person.
    IF w #>> '{person,name}' <> 'Noor' THEN RAISE EXCEPTION 'person: %', w -> 'person'; END IF;

    -- Calls: b1 (late) then b2; not b3 (tomorrow Baghdad), b4 (done), b5 (demo), b6 (cancelled), b7 (Karrar).
    SELECT array_agg(e ->> 'id' ORDER BY ord) INTO _ids FROM jsonb_array_elements(w #> '{calls,items}') WITH ORDINALITY AS x(e, ord);
    IF _ids IS DISTINCT FROM ARRAY['00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2'] THEN
        RAISE EXCEPTION 'calls: %', _ids;
    END IF;
    IF (w #>> '{calls,count}')::int <> 2 OR (w #>> '{calls,late}')::int <> 1 THEN RAISE EXCEPTION 'call counts: %', w -> 'calls'; END IF;
    IF (w #>> '{calls,items,0,late}')::boolean IS NOT TRUE OR (w #>> '{calls,items,1,late}')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION 'late flags: %', w #> '{calls,items}';
    END IF;
    IF w #>> '{calls,items,0,last_call,outcome}' <> 'no_answer' THEN RAISE EXCEPTION 'last call: %', w #> '{calls,items,0}'; END IF;
    -- b8 is on a shop nobody owns.
    IF (w #>> '{calls,unowned}')::int <> 1 THEN RAISE EXCEPTION 'unowned calls: %', w #> '{calls,unowned}'; END IF;

    -- Chats: c2 (unowned, Noor's shop), c1 (hers), c3 (free); oldest first.
    SELECT array_agg(e ->> 'id' ORDER BY ord) INTO _ids FROM jsonb_array_elements(w #> '{chats,items}') WITH ORDINALITY AS x(e, ord);
    IF _ids IS DISTINCT FROM ARRAY['00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c3'] THEN
        RAISE EXCEPTION 'chats: %', _ids;
    END IF;
    IF (w #>> '{chats,items,2,free}')::boolean IS NOT TRUE OR (w #>> '{chats,items,0,free}')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION 'free flags: %', w #> '{chats,items}';
    END IF;

    -- Shops in trouble: only shop 1.
    IF (w #>> '{shops,count}')::int <> 1 OR w #>> '{shops,items,0,tenant_id}' <> '00000000-0000-0000-0000-000000000001' THEN
        RAISE EXCEPTION 'shops: %', w -> 'shops';
    END IF;

    -- Receipts: d2 (nobody) then d1 (hers), not d3 (Karrar), not d4 (decided).
    SELECT array_agg(e ->> 'id' ORDER BY ord) INTO _ids FROM jsonb_array_elements(w #> '{receipts,items}') WITH ORDINALITY AS x(e, ord);
    IF _ids IS DISTINCT FROM ARRAY['00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1'] THEN
        RAISE EXCEPTION 'receipts: %', _ids;
    END IF;
    IF (w #>> '{receipts,mine}')::int <> 1 THEN RAISE EXCEPTION 'receipts mine: %', w -> 'receipts'; END IF;

    -- Done today: two log lines (one just after midnight Baghdad) + one chat answered.
    IF (w #>> '{done,count}')::int <> 3 THEN RAISE EXCEPTION 'done: %', w -> 'done'; END IF;
    IF w #>> '{done,items,0,action}' <> 'support_reply' THEN RAISE EXCEPTION 'done newest first: %', w #> '{done,items}'; END IF;

    -- Team: three active logins, Gone left out; Karrar's counts.
    IF jsonb_array_length(w -> 'team') <> 3 THEN RAISE EXCEPTION 'team: %', w -> 'team'; END IF;
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(w -> 'team') e
                    WHERE e ->> 'name' = 'Karrar' AND (e ->> 'calls')::int = 1 AND (e ->> 'chats')::int = 2
                      AND (e ->> 'shops')::int = 1 AND (e ->> 'receipts')::int = 1 AND (e ->> 'done')::int = 2) THEN
        RAISE EXCEPTION 'team Karrar: %', w -> 'team';
    END IF;

    -- Lists stop at 8 but count all.
    INSERT INTO public.support_tasks (tenant_id, kind, due_at, phone)
    SELECT '00000000-0000-0000-0000-000000000002', 'call_back', _now - g * interval '1 minute', '0770'
      FROM generate_series(1, 10) g;
    w := public.admin_my_work(_noor, _now);
    IF jsonb_array_length(w #> '{calls,items}') <> 8 OR (w #>> '{calls,count}')::int <> 12 THEN
        RAISE EXCEPTION 'cap: % rows, count %', jsonb_array_length(w #> '{calls,items}'), w #>> '{calls,count}';
    END IF;

    -- Search by order number, whole and its start.
    f := public.admin_find('4261207005');
    IF jsonb_array_length(f -> 'orders') < 1 OR f #>> '{orders,0,order_id}' <> '4261207005'
       OR f #>> '{orders,0,shop_name}' <> 'Rafidain Perfumes' THEN
        RAISE EXCEPTION 'order number: %', f -> 'orders';
    END IF;
    f := public.admin_find('426120700');
    IF jsonb_array_length(f -> 'orders') <> 2 THEN RAISE EXCEPTION 'order number start: %', f -> 'orders'; END IF;

    -- Phone: Arabic digits, part of the number; deleted order left out; second phone found.
    f := public.admin_find('٠٧٧٠١٢٣٤٥٦٧');
    IF jsonb_array_length(f -> 'orders') <> 4 THEN RAISE EXCEPTION 'phone orders: %', f -> 'orders'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(f -> 'orders') e WHERE e ->> 'customer_name' = 'Deleted') THEN
        RAISE EXCEPTION 'deleted order found';
    END IF;
    -- One customer for 0770 123 4567 (the second-phone order is its own main phone's person).
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(f -> 'customers') e
                    WHERE e ->> 'name' = 'Ahmed Kadhim' AND (e ->> 'orders')::int = 3 AND (e ->> 'shops')::int = 2
                      AND (e ->> 'delivered')::int = 1 AND (e ->> 'spent')::numeric = 29750) THEN
        RAISE EXCEPTION 'customer: %', f -> 'customers';
    END IF;
    -- Half hidden by default, no address.
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(f -> 'orders') e WHERE e ->> 'phone' LIKE '%4567' AND e ->> 'phone' NOT LIKE '0770 ••• 4567') THEN
        RAISE EXCEPTION 'mask: %', f -> 'orders';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(f -> 'orders') e WHERE e ->> 'address' IS NOT NULL) THEN
        RAISE EXCEPTION 'address shown masked';
    END IF;
    -- Half hidden, part of a number finds nobody: the hidden digits cannot be
    -- worked out by searching (20261224145058). The whole number still does.
    f := public.admin_find('1234567');
    IF jsonb_array_length(f -> 'orders') <> 0 OR jsonb_array_length(f -> 'customers') <> 0 THEN
        RAISE EXCEPTION 'part of a hidden number found: %', f;
    END IF;
    f := public.admin_find('1234567', NULL);
    IF jsonb_array_length(f -> 'orders') <> 0 THEN RAISE EXCEPTION 'no mask given searched like the full view: %', f; END IF;
    f := public.admin_find('+964 770 123 4567');
    IF jsonb_array_length(f -> 'orders') <> 4 THEN RAISE EXCEPTION 'whole number with the country code: %', f -> 'orders'; END IF;
    f := public.admin_find('1234567', false);
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(f -> 'orders') e WHERE e ->> 'phone' = '07701234567' AND e ->> 'address' = 'Karrada st 5') THEN
        RAISE EXCEPTION 'unmasked: %', f -> 'orders';
    END IF;
    -- Under 6 digits is no phone search.
    f := public.admin_find('12345');
    IF jsonb_array_length(f -> 'orders') <> 0 OR (f ->> 'phone_search')::boolean THEN RAISE EXCEPTION 'short phone: %', f; END IF;

    -- Cap at 20 with orders_more.
    f := public.admin_find('07801111111');
    IF jsonb_array_length(f -> 'orders') <> 20 OR (f ->> 'orders_more')::boolean IS NOT TRUE THEN
        RAISE EXCEPTION 'orders cap: %', jsonb_array_length(f -> 'orders');
    END IF;

    -- Shops: by number, name, owner phone.
    f := public.admin_find('100185');
    IF f #>> '{shops,0,name}' <> 'Dijla Watches' THEN RAISE EXCEPTION 'shop number: %', f -> 'shops'; END IF;
    f := public.admin_find('hikma');
    IF f #>> '{shops,0,name}' <> 'Hikma Books' THEN RAISE EXCEPTION 'shop name: %', f -> 'shops'; END IF;
    f := public.admin_find('5556677');
    IF f #>> '{shops,0,name}' <> 'Karrada Mobiles' OR f #>> '{shops,0,phone}' <> '0790 ••• 6677' THEN
        RAISE EXCEPTION 'shop phone: %', f -> 'shops';
    END IF;
    -- A wildcard is a letter, not "everything".
    f := public.admin_find('%%');
    IF jsonb_array_length(f -> 'shops') <> 0 THEN RAISE EXCEPTION 'wildcard: %', f -> 'shops'; END IF;
END;
$test$;

RESET ROLE;

-- Review round (16 Dec): work held by a removed login is nobody's; a staff
-- row with no name still reads; the top search keeps the old box's email
-- and partial shop number.
UPDATE public.tenants SET contact_email = 'owner@hikma.test' WHERE display_id = 100186;
UPDATE public.admin_users SET display_name = NULL, email = '' WHERE user_id = '00000000-0000-0000-0000-0000000000a2';
INSERT INTO public.support_cases (id, tenant_id, status, owner_admin_id, owner_name, waiting_since, last_message_preview) VALUES
    ('00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-000000000006', 'waiting_us', '00000000-0000-0000-0000-0000000000a4', 'Gone', '2026-12-16 08:55:00+00', 'Left behind');
INSERT INTO public.support_shop_owners (tenant_id, admin_id) VALUES
    ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000a4');

SET LOCAL ROLE service_role;
DO $review$
DECLARE
    w jsonb;
    f jsonb;
BEGIN
    w := public.admin_my_work('00000000-0000-0000-0000-0000000000a1', current_setting('test.now')::timestamptz);
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(w #> '{chats,items}') e
                    WHERE e ->> 'id' = '00000000-0000-0000-0000-0000000000c9' AND (e ->> 'free')::boolean) THEN
        RAISE EXCEPTION 'removed owner chat is not free: %', w -> 'chats';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(w -> 'team') e WHERE e ->> 'name' IS NULL OR e ->> 'name' = '') THEN
        RAISE EXCEPTION 'nameless staff: %', w -> 'team';
    END IF;

    f := public.admin_find('owner@hikma');
    IF f #>> '{shops,0,name}' IS DISTINCT FROM 'Hikma Books' THEN RAISE EXCEPTION 'shop email: %', f -> 'shops'; END IF;
    f := public.admin_find('#0185');
    IF f #>> '{shops,0,name}' IS DISTINCT FROM 'Dijla Watches' THEN RAISE EXCEPTION 'partial shop number: %', f -> 'shops'; END IF;
    f := public.admin_find('fidai');
    IF f #>> '{shops,0,name}' IS DISTINCT FROM 'Rafidain Perfumes' THEN RAISE EXCEPTION 'slug inside: %', f -> 'shops'; END IF;
END;
$review$;

RESET ROLE;

-- Audit of 25 Dec: a tick taken back is not work done, and neither is taking
-- it back. A task ticked again counts once.
CREATE TEMP TABLE before_ticks AS
    SELECT (public.admin_my_work('00000000-0000-0000-0000-0000000000a1', current_setting('test.now')::timestamptz) #>> '{done,count}')::int AS done;
INSERT INTO public.admin_activity_logs (admin_user_id, tenant_id, action, details, created_at)
SELECT '00000000-0000-0000-0000-0000000000a1', NULL, v.action, jsonb_build_object('task_id', v.task),
       current_setting('test.now')::timestamptz - v.ago * interval '1 minute'
  FROM (VALUES ('staff_task_done', 'back', 30), ('staff_task_reopened', 'back', 29),
               ('staff_task_done', 'again', 20), ('staff_task_reopened', 'again', 19), ('staff_task_done', 'again', 18),
               ('staff_task_done', 'plain', 10)) AS v(action, task, ago);
DO $ticks$
DECLARE
    w jsonb := public.admin_my_work('00000000-0000-0000-0000-0000000000a1', current_setting('test.now')::timestamptz);
BEGIN
    IF (w #>> '{done,count}')::int <> (SELECT done FROM before_ticks) + 2 THEN
        RAISE EXCEPTION 'ticks taken back were counted: % before, % now', (SELECT done FROM before_ticks), w #>> '{done,count}';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(w #> '{done,items}') e
                WHERE e ->> 'action' = 'staff_task_reopened' OR e #>> '{details,task_id}' = 'back') THEN
        RAISE EXCEPTION 'a tick taken back is on the done list: %', w #> '{done,items}';
    END IF;
END;
$ticks$;

-- Grants: service role only.
DO $grants$
BEGIN
    IF has_function_privilege('authenticated', 'public.admin_my_work(uuid, timestamptz)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.admin_my_work(uuid, timestamptz)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.admin_find(text, boolean, integer)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.admin_find(text, boolean, integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.admin_mask_phone(text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'open to signed-in users';
    END IF;
    IF NOT has_function_privilege('service_role', 'public.admin_my_work(uuid, timestamptz)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.admin_find(text, boolean, integer)', 'EXECUTE') THEN
        RAISE EXCEPTION 'service role cannot run them';
    END IF;
END;
$grants$;

ROLLBACK;
