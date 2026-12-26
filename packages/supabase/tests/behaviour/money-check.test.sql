-- Behaviour test for the money check (fee audit F-02, admin_money_check), run
-- against the newest definitions in packages/supabase/migrations (see run.sh).
-- Every check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Shops: P paying Start (55 a delivered order); M, G, R and L paying Team
-- with an open month (unpaid, staff-given, paid, from a lead); W paying, for
-- message fees; T on trial; I Ali's internal shop; D the demo store.

\set ON_ERROR_STOP 1

CREATE TRIGGER trg_orders_charge_delivered
    AFTER INSERT OR UPDATE OF status ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.charge_delivered_order();

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- The issues of one kind the check finds now, as refs.
CREATE FUNCTION pg_temp.found(p_kind text) RETURNS text[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(i->>'ref' ORDER BY i->>'ref'), '{}')
    FROM jsonb_array_elements(public.admin_money_check()->'issues') i
   WHERE i->>'kind' = p_kind;
$$;
CREATE FUNCTION pg_temp.total() RETURNS integer LANGUAGE sql AS $$
  SELECT jsonb_array_length(public.admin_money_check()->'issues');
$$;

INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, extra_member_price_iqd, whatsapp_message_price_iqd, whatsapp_marketing_price_iqd, trial_whatsapp_cap) VALUES
  ('starter', 9000, 55, NULL, 30, 80, 2),
  ('growth', 25000, 55, 5000, 30, 80, 2),
  ('internal', 0, 0, NULL, 0, 0, 2);

INSERT INTO public.tenants (id, display_id, business_name, plan, status, is_demo) VALUES
  ('a0000000-0000-4000-8000-00000000000a', 1, 'P', 'starter', 'active', false),
  ('a0000000-0000-4000-8000-00000000000b', 2, 'M', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-00000000000c', 3, 'G', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-00000000000d', 4, 'R', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-00000000000e', 5, 'L', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-00000000000f', 6, 'W', 'starter', 'active', false),
  ('a0000000-0000-4000-8000-000000000010', 7, 'T', 'growth', 'trial', false),
  ('a0000000-0000-4000-8000-000000000011', 8, 'I', 'internal', 'active', false),
  ('a0000000-0000-4000-8000-000000000012', 9, 'D', 'growth', 'active', true);
INSERT INTO public.wallet (tenant_id, balance_iqd)
SELECT id, 0 FROM public.tenants;

-- 0. Only the service role may run it.
DO $$
BEGIN
  PERFORM set_config('test.role', 'authenticated', true);
  BEGIN
    PERFORM public.admin_money_check();
    RAISE EXCEPTION 'FAIL a merchant ran the money check';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- 1. A clean world: a fee charged by the trigger, a trial order, an internal
--    order, a demo order, an order from before the rules. Nothing to report.
INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'P1', 'delivered'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000011', 'I1', 'delivered'),
  ('b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000012', 'D1', 'delivered');
INSERT INTO public.orders (tenant_id, order_id, status, billing_phase) VALUES
  ('a0000000-0000-4000-8000-00000000000a', 'P-trial', 'delivered', 'trial'),
  ('a0000000-0000-4000-8000-00000000000a', 'P-lock', 'delivered', 'trial_locked');
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_charge_delivered;
INSERT INTO public.orders (tenant_id, order_id, status, created_at) VALUES
  ('a0000000-0000-4000-8000-00000000000a', 'P-old', 'delivered', '2026-11-10');
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_charge_delivered;
SELECT pg_temp.check((SELECT balance_iqd FROM public.wallet WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000a') = -55,
  'the trigger charged P1 from an empty wallet');
SELECT pg_temp.check(pg_temp.total() = 0, 'a clean world has nothing to report');
SELECT pg_temp.check((public.admin_money_check()->>'shops')::int = 8, 'every shop but the demo store is checked');

-- 2. Fees the trigger never saw (a bulk fix with triggers off).
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_charge_delivered;
INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-00000000000a', 'P-missing', 'delivered');
-- Charged, then undone with triggers off: the fee stayed.
INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-00000000000a', 'P-undone', 'returned');
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000a', 55, 'x', 'delivered:b0000000-0000-4000-8000-000000000011');
-- A return that holds a fee.
INSERT INTO public.orders (id, tenant_id, order_id, status, is_return, original_order_id) VALUES
  ('b0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-00000000000a', 'P-return', 'delivered', true, 'b0000000-0000-4000-8000-000000000001');
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000a', 55, 'x', 'delivered:b0000000-0000-4000-8000-000000000012');
-- A sale marked as a return owes its fee; one set back after Prime delivered keeps it.
INSERT INTO public.orders (id, tenant_id, order_id, status, is_return, original_order_id, price) VALUES
  ('b0000000-0000-4000-8000-000000000015', 'a0000000-0000-4000-8000-00000000000a', 'P-marked', 'delivered', true, 'b0000000-0000-4000-8000-000000000001', 25000);
INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000016', 'a0000000-0000-4000-8000-00000000000a', 'P-set-back', 'in_transit');
INSERT INTO public.prime_shipments VALUES ('b0000000-0000-4000-8000-000000000016', 'DELIVERED');
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000a', 55, 'x', 'delivered:b0000000-0000-4000-8000-000000000016');
-- One delivery, two fees.
INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-00000000000a', 'P-twice', 'delivered');
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000a', 55, 'x', 'delivered:b0000000-0000-4000-8000-000000000013');
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000a', 55, 'x', 'delivered:b0000000-0000-4000-8000-000000000013#2');
-- A fee that is not the plan's price.
INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000014', 'a0000000-0000-4000-8000-00000000000a', 'P-price', 'delivered');
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000a', 100, 'x', 'delivered:b0000000-0000-4000-8000-000000000014');
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_charge_delivered;

SELECT pg_temp.check(pg_temp.found('fee_missing') = ARRAY['P-marked', 'P-missing'], 'a delivered order with no fee');
SELECT pg_temp.check(pg_temp.found('fee_not_returned') = ARRAY['P-undone'], 'an undone delivery that kept its fee');
SELECT pg_temp.check(pg_temp.found('fee_on_free_order') = ARRAY['P-return'], 'a return holding a fee');
SELECT pg_temp.check(pg_temp.found('fee_twice') = ARRAY['P-twice'], 'one delivery, two fees');
SELECT pg_temp.check(pg_temp.found('fee_wrong_amount') = ARRAY['P-price'], 'a fee that is not the plan price');
SELECT pg_temp.check((SELECT (i->>'expected_iqd')::int = 55 AND (i->>'found_iqd')::int = 0 AND (i->>'display_id')::int = 1
                        FROM jsonb_array_elements(public.admin_money_check()->'issues') i WHERE i->>'ref' = 'P-missing'),
  'the row says what was owed, what was found and which shop');

-- A plan change after the fee explains a different price.
INSERT INTO public.subscription_plan_changes (tenant_id, from_plan, to_plan) VALUES ('a0000000-0000-4000-8000-00000000000a', 'growth', 'starter');
SELECT pg_temp.check(pg_temp.found('fee_wrong_amount') = '{}', 'a plan change after the fee explains its price');

-- The fix is the same rule: delivering again through the trigger clears it.
UPDATE public.orders SET status = 'in_transit' WHERE order_id IN ('P-missing', 'P-marked');
UPDATE public.orders SET status = 'delivered' WHERE order_id IN ('P-missing', 'P-marked');
SELECT pg_temp.check(pg_temp.found('fee_missing') = '{}', 'once charged, the order leaves the list');

-- 3. Open paid months: charged, given by staff, from a lead, or neither.
INSERT INTO public.subscriptions (id, tenant_id, plan, status, current_period_start, current_period_end) VALUES
  ('c0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-00000000000b', 'growth', 'active', now() - interval '2 days', now() + interval '28 days'),
  ('c0000000-0000-4000-8000-00000000000c', 'a0000000-0000-4000-8000-00000000000c', 'growth', 'active', now() - interval '2 days', now() + interval '28 days'),
  ('c0000000-0000-4000-8000-00000000000d', 'a0000000-0000-4000-8000-00000000000d', 'growth', 'active', now() - interval '2 days', now() + interval '28 days'),
  ('c0000000-0000-4000-8000-00000000000e', 'a0000000-0000-4000-8000-00000000000e', 'growth', 'active', now() - interval '2 days', now() + interval '28 days'),
  -- A trial and a past_due month are the renewal's and the lock's, not this check's.
  ('c0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000010', 'growth', 'trialing', now() - interval '2 days', now() + interval '5 days'),
  ('c0000000-0000-4000-8000-00000000000f', 'a0000000-0000-4000-8000-00000000000f', 'starter', 'past_due', now() - interval '31 days', now() - interval '1 day'),
  ('c0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000012', 'growth', 'active', now() - interval '2 days', now() + interval '28 days');
INSERT INTO public.admin_activity_logs (tenant_id, action, details)
SELECT 'a0000000-0000-4000-8000-00000000000c', 'extend_subscription', jsonb_build_object('current_period_end', current_period_end)
  FROM public.subscriptions WHERE id = 'c0000000-0000-4000-8000-00000000000c';
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at)
SELECT 'a0000000-0000-4000-8000-00000000000d', 'charge', -25000, 0, 'subscription:c0000000-0000-4000-8000-00000000000d:20261127T030000', current_period_start + interval '3 hours'
  FROM public.subscriptions WHERE id = 'c0000000-0000-4000-8000-00000000000d';
UPDATE public.wallet SET balance_iqd = 25000 WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000d';
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at)
VALUES ('a0000000-0000-4000-8000-00000000000d', 'topup', 25000, 25000, 'seed', now() - interval '3 days');
UPDATE public.wallet SET balance_iqd = 0 WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000d';
INSERT INTO public.leads (converted_tenant_id, converted_at)
SELECT 'a0000000-0000-4000-8000-00000000000e', current_period_start FROM public.subscriptions WHERE id = 'c0000000-0000-4000-8000-00000000000e';

SELECT pg_temp.check(pg_temp.found('month_unexplained') = ARRAY['c0000000-0000-4000-8000-00000000000b'], 'an open month nobody paid or gave');
SELECT pg_temp.check(pg_temp.found('month_from_lead') = ARRAY['c0000000-0000-4000-8000-00000000000e'], 'a converted lead''s free month is named apart');
SELECT pg_temp.check((SELECT (i->>'expected_iqd')::int = 25000 FROM jsonb_array_elements(public.admin_money_check()->'issues') i
                       WHERE i->>'kind' = 'month_unexplained'), 'the month owes the plan price');
-- Add-ons count in the price.
INSERT INTO public.tenant_addons VALUES ('a0000000-0000-4000-8000-00000000000b', 'extra_member', 2);
SELECT pg_temp.check((SELECT (i->>'expected_iqd')::int = 35000 FROM jsonb_array_elements(public.admin_money_check()->'issues') i
                       WHERE i->>'kind' = 'month_unexplained'), 'add-ons are part of what the month owes');

-- 4. A wallet whose balance is not its rows.
UPDATE public.wallet SET balance_iqd = balance_iqd + 1000 WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011';
SELECT pg_temp.check(pg_temp.found('wallet_sum') = ARRAY[(SELECT id::text FROM public.wallet WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011')],
  'a wallet changed outside the ledger, internal shop too');
UPDATE public.wallet SET balance_iqd = balance_iqd + 1000 WHERE tenant_id = 'a0000000-0000-4000-8000-000000000012';
SELECT pg_temp.check(cardinality(pg_temp.found('wallet_sum')) = 1, 'the demo wallet (seeded with no rows) is not judged');

-- 5. Messages: a shop message with no fee row, one left unpaid, Fermi past the trial cap.
INSERT INTO public.whatsapp_message_charges (interakt_message_id, tenant_id, category, paid_by, charged_iqd) VALUES
  ('w-ok', 'a0000000-0000-4000-8000-00000000000f', 'utility', 'shop', 30),
  ('w-norow', 'a0000000-0000-4000-8000-00000000000f', 'utility', 'shop', 30),
  ('w-unpaid', 'a0000000-0000-4000-8000-00000000000f', 'marketing', 'unpaid', 0),
  ('t-1', 'a0000000-0000-4000-8000-000000000010', 'utility', 'trial', 0),
  ('t-2', 'a0000000-0000-4000-8000-000000000010', 'utility', 'trial', 0);
SELECT public.charge_usage_fee('a0000000-0000-4000-8000-00000000000f', 30, 'x', 'whatsapp:w-ok');
SELECT pg_temp.check(pg_temp.found('message_unpaid') = ARRAY['w-norow', 'w-unpaid'], 'messages with no fee');
SELECT pg_temp.check(pg_temp.found('trial_over_cap') = '{}', 'Fermi at the trial cap is fine');
INSERT INTO public.whatsapp_message_charges (interakt_message_id, tenant_id, category, paid_by) VALUES ('t-3', 'a0000000-0000-4000-8000-000000000010', 'utility', 'trial');
SELECT pg_temp.check(pg_temp.found('trial_over_cap') = ARRAY['trial messages'], 'Fermi past the trial cap');

-- 6. Transfers and card payments.
INSERT INTO public.wallet_topup_requests (id, tenant_id, amount_iqd, outcome, credited_iqd, decided_at) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000f', 10000, 'approved', 10000, now()),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000f', 10000, 'approved', 8000, now()),
  ('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000f', 10000, 'rejected', NULL, now()),
  ('d0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-00000000000f', 10000, NULL, NULL, NULL);
INSERT INTO public.qi_payments (id, tenant_id, amount_iqd, status, settled_at) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000f', 25000, 'success', now()),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000f', 25000, 'success', now()),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000f', 25000, 'failed', now());
CREATE FUNCTION pg_temp.credit(p_ref text, p_amount numeric) RETURNS void LANGUAGE sql AS $$
  UPDATE public.wallet SET balance_iqd = balance_iqd + p_amount WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000f';
  INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
  SELECT 'a0000000-0000-4000-8000-00000000000f', 'topup', p_amount, balance_iqd, p_ref
    FROM public.wallet WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000f';
$$;
SELECT pg_temp.credit('topup_request:d0000000-0000-4000-8000-000000000001', 10000);
SELECT pg_temp.credit('topup_request:d0000000-0000-4000-8000-000000000002', 10000);
SELECT pg_temp.credit('topup_request:d0000000-0000-4000-8000-000000000003', 10000);
SELECT pg_temp.credit('qi_payment:e0000000-0000-4000-8000-000000000001', 25000);
SELECT pg_temp.credit('qi_payment:e0000000-0000-4000-8000-000000000003', 25000);
SELECT pg_temp.check(pg_temp.found('transfer_not_credited') = ARRAY['d0000000-0000-4000-8000-000000000002'],
  'an approval credited a different amount');
SELECT pg_temp.check(pg_temp.found('transfer_rejected_credited') = ARRAY['d0000000-0000-4000-8000-000000000003'],
  'a refused transfer that was credited');
-- One added by itself and taken back on the second look: refused, credited, and right.
INSERT INTO public.wallet_topup_requests (id, tenant_id, amount_iqd, outcome, credited_iqd, decided_at) VALUES
  ('d0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-00000000000f', 15000, 'rejected', NULL, now());
SELECT pg_temp.credit('topup_request:d0000000-0000-4000-8000-000000000005', 15000);
SELECT pg_temp.check(cardinality(pg_temp.found('transfer_rejected_credited')) = 2, 'refused, the money still in: reported');
UPDATE public.wallet SET balance_iqd = balance_iqd - 15000 WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000f';
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
SELECT w.tenant_id, 'adjustment', -15000, w.balance_iqd, 'take_back:' || t.id
  FROM public.wallet w JOIN public.wallet_transactions t ON t.tenant_id = w.tenant_id AND t.reference_id = 'topup_request:d0000000-0000-4000-8000-000000000005'
 WHERE w.tenant_id = 'a0000000-0000-4000-8000-00000000000f';
SELECT pg_temp.check(pg_temp.found('transfer_rejected_credited') = ARRAY['d0000000-0000-4000-8000-000000000003'], 'taken back: no alarm');
SELECT pg_temp.check(pg_temp.found('card_not_credited') = ARRAY['e0000000-0000-4000-8000-000000000002'], 'a paid card top-up never credited');
SELECT pg_temp.check(pg_temp.found('card_credited_unpaid') = ARRAY['e0000000-0000-4000-8000-000000000003'], 'a failed card payment that was credited');
SELECT pg_temp.check(pg_temp.found('wallet_sum') = ARRAY[(SELECT id::text FROM public.wallet WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011')],
  'credits through the ledger keep W''s wallet whole');

-- 7. Nothing about the demo store, ever.
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.admin_money_check()->'issues') i
                                  WHERE i->>'tenant_id' = 'a0000000-0000-4000-8000-000000000012'), 'the demo store is never reported');

-- 8. Free days are gift rows (20261129225951): G's month was given by a staff
--    step written straight into the log, so it has no gift row.
SELECT pg_temp.check(pg_temp.found('step_without_gift') = ARRAY[(SELECT id::text FROM public.admin_activity_logs
                                                                  WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000c')],
  'a staff step that gave free days with no gift row');
-- What the step itself writes: its days, and the gift row after its log row.
UPDATE public.admin_activity_logs SET details = details || '{"days": 28}'
 WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000c';
SELECT public.record_free_days_gift(a.id, a.tenant_id, 'month_days', 28, 'growth', (a.details->>'current_period_end')::timestamptz, NULL)
  FROM public.admin_activity_logs a WHERE a.tenant_id = 'a0000000-0000-4000-8000-00000000000c';
SELECT pg_temp.check(pg_temp.found('step_without_gift') = '{}' AND pg_temp.found('gift_without_step') = '{}'
                     AND pg_temp.found('gift_wrong_days') = '{}', 'a step with its gift row is fine');
SELECT pg_temp.check(pg_temp.found('month_unexplained') = ARRAY['c0000000-0000-4000-8000-00000000000b'],
  'the gift row does not change what explains a month');
SELECT pg_temp.check(pg_temp.found('wallet_sum') = ARRAY[(SELECT id::text FROM public.wallet WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011')],
  'a gift row moves no money');

-- 9. Charged months (money audit B12). A1 paid 25,000 twice, the second month
-- while the first still ran; A2 paid 20,000 for a 25,000 month; A3 bought two
-- extra members first and paid 35,000; A4 paid 35,000 and gave them back after,
-- so its price then is no longer known and nothing is said.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, is_demo) VALUES
  ('a0000000-0000-4000-8000-0000000000a1', 21, 'A1', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-0000000000a2', 22, 'A2', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-0000000000a3', 23, 'A3', 'growth', 'active', false),
  ('a0000000-0000-4000-8000-0000000000a4', 24, 'A4', 'growth', 'active', false);
INSERT INTO public.tenant_addons (tenant_id, kind, quantity, updated_at) VALUES
  ('a0000000-0000-4000-8000-0000000000a3', 'extra_member', 2, now() - interval '30 days'),
  ('a0000000-0000-4000-8000-0000000000a4', 'extra_member', 0, now() - interval '1 day');
INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, description, reference_id, created_at)
SELECT v.id::uuid, v.shop::uuid, 'charge', -v.amount, 0, 'Monthly subscription - growth plan',
       'subscription:' || v.shop || ':' || to_char((now() - v.ago) AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS'), now() - v.ago
  FROM (VALUES
    ('d0000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-0000000000a1', 25000, interval '20 days'),
    ('d0000000-0000-4000-8000-0000000000b1', 'a0000000-0000-4000-8000-0000000000a1', 25000, interval '5 days'),
    ('d0000000-0000-4000-8000-0000000000a2', 'a0000000-0000-4000-8000-0000000000a2', 20000, interval '5 days'),
    ('d0000000-0000-4000-8000-0000000000a3', 'a0000000-0000-4000-8000-0000000000a3', 35000, interval '5 days'),
    ('d0000000-0000-4000-8000-0000000000a4', 'a0000000-0000-4000-8000-0000000000a4', 35000, interval '5 days')) v (id, shop, amount, ago);
SELECT pg_temp.check(pg_temp.found('month_twice') = ARRAY['d0000000-0000-4000-8000-0000000000b1'],
  'a month charged while a paid one still ran');
SELECT pg_temp.check(pg_temp.found('month_wrong_amount') = ARRAY['d0000000-0000-4000-8000-0000000000a2']
                     AND (SELECT (i->>'expected_iqd')::int = 25000 AND (i->>'found_iqd')::int = 20000
                            FROM jsonb_array_elements(public.admin_money_check()->'issues') i WHERE i->>'kind' = 'month_wrong_amount'),
  'a month charged at another price than the plan''s, add-ons counted');

-- A wallet's running totals are its ledger's: charges less refunds, top-ups
-- less what staff took back. Only the wrong one is named, per total.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, is_demo) VALUES
  ('a0000000-0000-4000-8000-0000000000a5', 25, 'A5', 'starter', 'active', false),
  ('a0000000-0000-4000-8000-0000000000a6', 26, 'A6', 'starter', 'active', false);
INSERT INTO public.wallet (id, tenant_id, balance_iqd, total_charged_iqd, total_topped_up_iqd) VALUES
  ('b0000000-0000-4000-8000-0000000000a5', 'a0000000-0000-4000-8000-0000000000a5', 9945, 55, 10000),
  ('b0000000-0000-4000-8000-0000000000a6', 'a0000000-0000-4000-8000-0000000000a6', 9945, 110, 10000);
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
SELECT t.id, x.type, x.amount, 0, x.ref || right(t.id::text, 2)
  FROM public.tenants t,
       (VALUES ('topup', 10000, 'admin_topup:'), ('topup', 5000, 'admin_topup:5-'), ('adjustment', -5000, 'take_back:'),
               ('charge', -55, 'whatsapp:a-'), ('charge', -55, 'whatsapp:b-'), ('refund', 55, 'whatsapp:c-')) x (type, amount, ref)
 WHERE t.business_name IN ('A5', 'A6');
SELECT pg_temp.check((SELECT array_agg((i->>'expected_iqd') || '/' || (i->>'found_iqd'))
                        FROM jsonb_array_elements(public.admin_money_check()->'issues') i
                       WHERE i->>'kind' = 'wallet_totals' AND i->>'ref' LIKE 'b0000000-%') = ARRAY['55/110'],
  'a wallet total that is not its ledger''s');
