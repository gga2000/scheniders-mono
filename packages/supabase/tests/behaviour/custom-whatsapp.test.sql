-- Behaviour test for the paid custom WhatsApp messages, security week
-- (29 Nov), run against the newest definitions in
-- packages/supabase/migrations (see run.sh). Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   B-07: a link dressed up to slip past the check is still a link
--         (fullwidth letters and dots, invisible characters, look-alike dots,
--         "(.)", "[dot]", " dot ", a space before the dot, Cyrillic letters);
--         short links with a path, word endings at the end of the text,
--         "wa. me/", the Arabic words for dot and com, more look-alike dots
--         and invisible characters, "-dot-" and "{store_name}.com" are links;
--         plain Arabic sentences are not links, nor plain words around
--         " dot " or a spaced full stop ("polka dot dress", "IQD . Thanks",
--         "S . M . L", "polka dot co-ord set");
--         the same cases are in
--         packages/shared/src/whatsapp-custom-templates.test.ts;
--   B-01: the price answers only our server or someone in the shop; the
--         refund only our server or the shop's admin, whatever the grants;
--   B-02: a step needs an active super admin or support staff member;
--   E-05: staff take a live message down with a reason and a decision on the
--         money: it stops being sent, the shop is told, and it is paid back
--         once when staff say so; only a live message can be taken down; the
--         console's current calls (no p_refund) still work;
--   N4:   a refund on a take-down is a super admin's (round 4,
--         20261130033415): support staff are refused and nothing changes,
--         and they may still take a message down without one;
--   E-05: a delivery receipt moves the live message to the category Meta
--         charged it under; other templates and ended messages stay;
--   grants: the API roles cannot run the staff step or the refund.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.raises(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END $$;

INSERT INTO auth.users (id) VALUES
  ('30000000-0000-4000-8000-000000000001'), ('30000000-0000-4000-8000-000000000002'),
  ('30000000-0000-4000-8000-0000000000a1'), ('30000000-0000-4000-8000-0000000000a2'),
  ('30000000-0000-4000-8000-0000000000a3');
INSERT INTO public.tenants (id, plan, display_id) VALUES
  ('20000000-0000-4000-8000-000000000001', 'starter', 1001),
  ('20000000-0000-4000-8000-000000000002', 'starter', 1002);
INSERT INTO public.admin_users (user_id, admin_role, is_active, email) VALUES
  ('30000000-0000-4000-8000-0000000000a1', 'super_admin', true, 'sara@fermi.test'),
  ('30000000-0000-4000-8000-0000000000a2', 'support_staff', true, 'noor@fermi.test'),
  ('30000000-0000-4000-8000-0000000000a3', 'support_staff', false, 'ali@fermi.test');

-- B-07: the link check ------------------------------------------------------
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN SELECT * FROM (VALUES
    ('هلا {customer_name}، طلبك من {store_name} وصلنا.', NULL),
    ('شوف {store_name} على shop.com هنا', 'link'),
    ('شوف {store_name} على ｓｈｏｐ．ｃｏｍ هنا', 'link'),
    ('شوف {store_name} على sh' || chr(8203) || 'op.com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(1748) || 'com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(12290) || 'com هنا', 'link'),
    ('شوف {store_name} على shop (.) com هنا', 'link'),
    ('شوف {store_name} على shop [dot] com هنا', 'link'),
    ('شوف {store_name} على shop DOT com هنا', 'link'),
    ('شوف {store_name} على shop .com هنا', 'link'),
    ('شوف {store_name} على ' || chr(1077) || 'x' || chr(1072) || 'mple.' || chr(1089) || chr(1086) || 'm هنا', 'link'),
    ('شوف {store_name} على ＷＷＷ.x هنا', 'link'),
    ('شوف {store_name} على shop (.) mystore هنا', 'link'),
    ('راسل {store_name} على wa dot me/9647701234567 هنا', 'link'),
    ('شوف {store_name} على bit . ly/abc هنا', 'link'),
    ('شوف {store_name} على shop dot co dot uk هنا', 'link'),
    ('شوف {store_name} على shop . ' || chr(1089) || chr(1086) || 'm هنا', 'link'),
    ('شوف {store_name} على shop dot iq هنا', 'link'),
    ('عدنا polka dot dress من {store_name} هسه', NULL),
    ('المجموع 25000 IQD . Thanks من {store_name} هسه', NULL),
    ('شوف {store_name} shop dot company هنا', NULL),
    ('هلا {customer_name} . هذا {store_name} يسلم عليك', NULL),
    ('شوف {store_name} على youtu dot be/x هنا', 'link'),
    ('شوف {store_name} على linktr dot ee/x هنا', 'link'),
    ('شوف {store_name} على rb dot gy/x هنا', 'link'),
    ('شوف {store_name} على is dot gd/x هنا', 'link'),
    ('شوف {store_name} على shorturl dot at/x هنا', 'link'),
    ('شوف {store_name} على lnk dot to/x هنا', 'link'),
    ('زورونا من {store_name} على example dot shop', 'link'),
    ('زورونا من {store_name} على example . store', 'link'),
    ('زورونا من {store_name} على example dot online', 'link'),
    ('زورونا من {store_name} على example .app', 'link'),
    ('شوف {store_name} على example dot site/x هنا', 'link'),
    ('راسل {store_name} على wa. me/9647701234567 هنا', 'link'),
    ('زورونا من {store_name} على example. com', 'link'),
    ('شوف {store_name} على fermi دوت كوم هنا', 'link'),
    ('شوف {store_name} على example نقطة com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(8729) || 'com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(8901) || 'com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(1632) || 'com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(1776) || 'com هنا', 'link'),
    ('شوف {store_name} على shop.' || chr(847) || 'com هنا', 'link'),
    ('شوف {store_name} على shop' || chr(65039) || '.com هنا', 'link'),
    ('شوف {store_name} على shop.' || chr(133) || 'com هنا', 'link'),
    ('شوف {store_name} على example-dot-com هنا', 'link'),
    ('هلا {customer_name} زورونا على {store_name}.com هسه', 'link'),
    ('عدنا قياسات S . M . L من {store_name} هسه', NULL),
    ('عدنا polka dot co-ord set من {store_name} هسه', NULL),
    ('المجموع 25000 IQD . To order من {store_name} هسه', NULL),
    ('نقطة استلام {store_name} قريبة منك هسه', NULL),
    ('خصم ١٠٪ من {store_name} هسه', NULL),
    ('شكراً لطلبك من {store_name}. نوصلك باجر', NULL),
    ('طلبك من {store_name} رقم {order_number}. شكراً', NULL),
    ('هلا {customer_name}. هذا {store_name} يسلم عليك', NULL)) AS x(body, want)
  LOOP
    PERFORM pg_temp.check(public.custom_whatsapp_template_problem('confirmation', c.body) IS NOT DISTINCT FROM c.want,
      format('problem(%s) is %s, wanted %s', c.body, public.custom_whatsapp_template_problem('confirmation', c.body), c.want));
  END LOOP;
END $$;

-- The shop's requests: A1 live (utility), A2 waiting for review. B's live one.
INSERT INTO public.whatsapp_custom_templates (id, tenant_id, purpose, body, template_name, status, category, in_use, price_iqd, created_at, decided_at)
VALUES
  ('40000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-000000000001', 'confirmation',
   'هلا من {store_name} هسه', 'custom_confirmation_1001_1', 'live', 'utility', true, 15000, now() - interval '9 days', now() - interval '8 days'),
  ('40000000-0000-4000-8000-0000000000a2', '20000000-0000-4000-8000-000000000001', 'reminder',
   'نذكرك من {store_name} هسه', 'custom_reminder_1001_1', 'review', NULL, false, 15000, now() - interval '1 day', NULL),
  ('40000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-000000000002', 'confirmation',
   'هلا من {store_name} هسه', 'custom_confirmation_1002_1', 'live', 'utility', true, 15000, now() - interval '9 days', now() - interval '8 days'),
  ('40000000-0000-4000-8000-0000000000b2', '20000000-0000-4000-8000-000000000002', 'discount',
   'خصم {discount} من {store_name} هسه', 'custom_discount_1002_1', 'live', 'marketing', true, 15000, now() - interval '9 days', now() - interval '8 days');

-- B-01: the price -------------------------------------------------------------
SELECT pg_temp.check(public.custom_whatsapp_template_price('20000000-0000-4000-8000-000000000001') = 15000, 'our server reads the price');
SELECT set_config('test.role', 'authenticated', false);
SELECT set_config('test.member_of', '20000000-0000-4000-8000-000000000002', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.custom_whatsapp_template_price('20000000-0000-4000-8000-000000000001')$$) = '42501 not allowed',
  'a member of another shop read the price');
SELECT set_config('test.member_of', '20000000-0000-4000-8000-000000000001', false);
SELECT pg_temp.check(public.custom_whatsapp_template_price('20000000-0000-4000-8000-000000000001') = 15000, 'a member could not read the price');

-- B-01: the refund, with the grants opened as a mistake would.
GRANT EXECUTE ON FUNCTION public.refund_custom_whatsapp_template(uuid) TO authenticated;
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-000000000002', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.refund_custom_whatsapp_template('40000000-0000-4000-8000-0000000000a2')$$) = '42501 not allowed',
  'an admin of another shop refunded a request');
SELECT set_config('test.admin_of', '', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.refund_custom_whatsapp_template('40000000-0000-4000-8000-0000000000a2')$$) = '42501 not allowed',
  'a member who is not the admin refunded a request');
REVOKE EXECUTE ON FUNCTION public.refund_custom_whatsapp_template(uuid) FROM authenticated;
SELECT set_config('test.role', '', false);
SELECT set_config('test.member_of', '', false);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.wallet_calls), 'a refused refund paid out');

-- The shop's admin takes back its own request: refunded once, as before.
SELECT set_config('test.role', 'authenticated', false);
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-000000000001', false);
SELECT pg_temp.check(public.withdraw_custom_whatsapp_template('40000000-0000-4000-8000-0000000000a2')->>'status' = 'withdrawn',
  'the shop could not take back its request');
SELECT set_config('test.role', '', false);
SELECT set_config('test.uid', '', false);
SELECT set_config('test.admin_of', '', false);
SELECT pg_temp.check((SELECT count(*) = 1 AND sum(amount) = 15000 FROM public.wallet_calls
                       WHERE kind = 'refund' AND reference = 'custom_wa_refund:40000000-0000-4000-8000-0000000000a2'),
  'taking back a request did not refund it once');

-- B-02: the staff member ----------------------------------------------------
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', '30000000-0000-4000-8000-0000000000a3', NULL, 'Meta paused it', true)$$) = '42501 not an active staff member allowed to do this',
  'a staff member who left took a message down');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', gen_random_uuid(), NULL, 'Meta paused it', true)$$) = '42501 not an active staff member allowed to do this',
  'someone not on the staff took a message down');
SELECT set_config('test.role', 'authenticated', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', '30000000-0000-4000-8000-0000000000a1', NULL, 'Meta paused it', true)$$) LIKE '42501 %service-role only',
  'a browser took a message down');
SELECT set_config('test.role', '', false);

-- E-05: a live message taken down ---------------------------------------------
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', '30000000-0000-4000-8000-0000000000a2', NULL, '  ', true)$$) = '22023 a reason is required',
  'a message was taken down with no reason');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', '30000000-0000-4000-8000-0000000000a2', NULL, 'Meta paused it')$$) = '22023 say whether the shop gets its money back',
  'a message was taken down with no decision on the money');
SELECT pg_temp.check((SELECT status = 'live' AND in_use FROM public.whatsapp_custom_templates WHERE id = '40000000-0000-4000-8000-0000000000a1'),
  'a refused take-down changed the message');

-- Support staff may not pay the shop back on a take-down: that money goes
-- back by staff's own choice, a super admin's (N4). Nothing changes.
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', '30000000-0000-4000-8000-0000000000a2', NULL, 'Meta paused it', true)$$)
    = '42501 only a super admin may refund a message taken down',
  'support staff took a message down with a refund');
SELECT pg_temp.check((SELECT status = 'live' AND in_use AND refunded_at IS NULL AND decided_by IS DISTINCT FROM '30000000-0000-4000-8000-0000000000a2'
                        FROM public.whatsapp_custom_templates WHERE id = '40000000-0000-4000-8000-0000000000a1')
                     AND NOT EXISTS (SELECT 1 FROM public.wallet_calls WHERE reference = 'custom_wa_refund:40000000-0000-4000-8000-0000000000a1')
                     AND NOT EXISTS (SELECT 1 FROM public.notifications WHERE type = 'whatsapp.custom_withdrawn'
                                       AND group_key = 'whatsapp.custom:40000000-0000-4000-8000-0000000000a1'),
  'a refused refund changed the message, paid or told the shop');

-- A super admin takes A1 down and pays the shop back.
SELECT pg_temp.check(
  (SELECT r->>'status' = 'withdrawn' AND NOT (r->>'in_use')::boolean AND r->>'reason' = 'Meta paused it'
          AND r->>'category' = 'utility' AND r->>'refunded_at' IS NOT NULL
     FROM public.admin_custom_whatsapp_template_step('40000000-0000-4000-8000-0000000000a1', 'withdrawn',
                                                     '30000000-0000-4000-8000-0000000000a1', NULL, ' Meta paused it ', true) r),
  'taking a live message down with a refund');
SELECT pg_temp.check((SELECT decided_by = '30000000-0000-4000-8000-0000000000a1' FROM public.whatsapp_custom_templates
                       WHERE id = '40000000-0000-4000-8000-0000000000a1'), 'the take-down does not name who did it');
SELECT pg_temp.check((SELECT count(*) = 1 AND sum(amount) = 15000 FROM public.wallet_calls
                       WHERE kind = 'refund' AND reference = 'custom_wa_refund:40000000-0000-4000-8000-0000000000a1'),
  'the take-down did not pay the shop back once');
SELECT pg_temp.check(
  (SELECT count(*) = 1 FROM public.notifications
    WHERE tenant_id = '20000000-0000-4000-8000-000000000001' AND type = 'whatsapp.custom_withdrawn'
      AND category = 'finance' AND audience = 'tenant' AND priority = 'high'
      AND group_key = 'whatsapp.custom:40000000-0000-4000-8000-0000000000a1'
      AND payload = jsonb_build_object('purpose', 'confirmation', 'reason', 'Meta paused it', 'amount', 15000, 'refunded', true)),
  'the shop was not told its message was taken down and paid back');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a1', 'withdrawn', '30000000-0000-4000-8000-0000000000a2', NULL, 'again', true)$$) LIKE '22023 custom message is withdrawn, cannot be marked withdrawn',
  'a message was taken down twice');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.wallet_calls WHERE reference = 'custom_wa_refund:40000000-0000-4000-8000-0000000000a1'),
  'a second take-down paid again');

-- A message still in review is not live: staff decline it instead.
INSERT INTO public.whatsapp_custom_templates (id, tenant_id, purpose, body, template_name, status, price_iqd)
VALUES ('40000000-0000-4000-8000-0000000000a3', '20000000-0000-4000-8000-000000000001', 'reminder',
        'نذكرك من {store_name} هسه', 'custom_reminder_1001_2', 'review', 15000);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_custom_whatsapp_template_step(
    '40000000-0000-4000-8000-0000000000a3', 'withdrawn', '30000000-0000-4000-8000-0000000000a1', NULL, 'not yet', true)$$) = '22023 custom message is review, cannot be marked withdrawn',
  'a message in review was taken down');

-- The console's current call (named, no p_refund) still records a step.
SELECT pg_temp.check(
  (public.admin_custom_whatsapp_template_step(p_id => '40000000-0000-4000-8000-0000000000a3', p_step => 'at_meta',
                                              p_admin_id => '30000000-0000-4000-8000-0000000000a1',
                                              p_category => NULL, p_reason => NULL))->>'status' = 'at_meta',
  'a step without p_refund failed');

-- Taken down with no refund, by support staff (both roles may): the money
-- stays, the shop is told so.
SELECT pg_temp.check(
  (SELECT r->>'refunded_at' IS NULL AND r->>'status' = 'withdrawn'
     FROM public.admin_custom_whatsapp_template_step('40000000-0000-4000-8000-0000000000b1', 'withdrawn',
                                              '30000000-0000-4000-8000-0000000000a2', NULL, 'Broke the rules after approval', false) r),
  'a take-down without a refund paid back, or support staff could not take a message down');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.wallet_calls WHERE reference = 'custom_wa_refund:40000000-0000-4000-8000-0000000000b1'),
  'a take-down without a refund called the wallet');
SELECT pg_temp.check(
  (SELECT payload->'amount' = '0' AND payload->'refunded' = 'false' FROM public.notifications
    WHERE type = 'whatsapp.custom_withdrawn' AND group_key = 'whatsapp.custom:40000000-0000-4000-8000-0000000000b1'),
  'the shop was told of money back it does not get');
-- The shop can ask again for that message once it is down.
SELECT pg_temp.check(
  (SELECT count(*) = 0 FROM public.whatsapp_custom_templates
    WHERE tenant_id = '20000000-0000-4000-8000-000000000002' AND purpose = 'confirmation' AND status IN ('review', 'at_meta', 'live')),
  'a message taken down still blocks a new one');

-- E-05: the category from the receipt -----------------------------------------
INSERT INTO public.whatsapp_message_charges (interakt_message_id, tenant_id, template_name, category, paid_by) VALUES
  ('m1', '20000000-0000-4000-8000-000000000002', 'custom_discount_1002_1', 'utility', 'shop'),
  ('m2', '20000000-0000-4000-8000-000000000002', 'custom_confirmation_1002_1', 'marketing', 'shop'),
  ('m3', '20000000-0000-4000-8000-000000000001', 'custom_discount_1002_1', 'marketing', 'shop'),
  ('m4', '20000000-0000-4000-8000-000000000002', 'order_confirmation', 'marketing', 'shop');
SELECT pg_temp.check((SELECT category = 'utility' FROM public.whatsapp_custom_templates WHERE id = '40000000-0000-4000-8000-0000000000b2'),
  'a receipt did not move the live message to the category Meta charged');
SELECT pg_temp.check((SELECT category = 'utility' FROM public.whatsapp_custom_templates WHERE id = '40000000-0000-4000-8000-0000000000b1'),
  'a receipt changed a message already taken down');
INSERT INTO public.whatsapp_message_charges (interakt_message_id, tenant_id, template_name, category, paid_by) VALUES
  ('m5', '20000000-0000-4000-8000-000000000002', 'custom_discount_1002_1', 'marketing', 'shop');
SELECT pg_temp.check((SELECT category = 'marketing' FROM public.whatsapp_custom_templates WHERE id = '40000000-0000-4000-8000-0000000000b2'),
  'the next receipt did not move it back');

-- Grants ------------------------------------------------------------------------
SELECT pg_temp.check(
  NOT has_function_privilege('authenticated', 'public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean)', 'EXECUTE')
  AND NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'admin_custom_whatsapp_template_step' AND pronargs = 5),
  'step grants, or the old step is still there');
SELECT pg_temp.check(
  NOT has_function_privilege('authenticated', 'public.refund_custom_whatsapp_template(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.custom_whatsapp_template_price(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'public.custom_whatsapp_template_category_from_receipt()', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.custom_whatsapp_template_problem(text, text)', 'EXECUTE'),
  'refund, price, receipt trigger or link check grants');
