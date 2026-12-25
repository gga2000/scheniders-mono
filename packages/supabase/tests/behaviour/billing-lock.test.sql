-- Behaviour test for the billing lock (handoff A1), run against the newest
-- definitions in packages/supabase/migrations (see run.sh). Every check raises
-- on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   the trial has no order cap and its orders never pay the per-order fee;
--   a trial that ends unpaid, or a paid month that cannot be paid, LOCKS the
--   shop (status stays trial / active, never suspended);
--   a locked shop's storefront takes exactly lock_order_allowance more orders,
--   then refuses with hint BILLING_PAUSED; a failed insert or a replay uses no
--   slot; a new lock period starts again at the allowance;
--   after an ended trial the orders the shop types in take from the same
--   allowance (hint TRIAL_ORDERS_USED), a store order only once; refunds,
--   replacements, stock taken in person, practice orders and open carts do not
--   count, and a cart counts the first time it becomes an order; an unpaid
--   month still limits the store alone (Ali, 25 Dec 2026);
--   the month is paid only from money in the wallet (no overdraft), and a
--   credit that covers it unlocks the shop at once;
--   an order's billing phase is set at insert and never changes;
--   the house tier is never locked;
--   a month renewed less than a day after it ended carries on from that end
--   (in whole seconds, as the charge's reference writes it), whether the
--   daily renewal run or a payment after a short lock renews it; a month
--   paid later than that starts when it is paid (round 18 billing rule);
--   a month that ends with renewal off is not charged and locks the shop like
--   an unpaid month; no credit or job charges it, the shop paying from its
--   lock screen turns renewal back on and pays (one log row), and the demo
--   store renews at no charge whatever the switch says (round 20);
--   the same holds at a trial's end: the trial stays locked, never active,
--   until the shop pays its first month, and the demo store's ended trial
--   stays on the hourly list (round 21);
--   the shop paying from its lock screen charges once against a second
--   writer: staff turning renewal off wait and win, the hourly job answers
--   busy without waiting, a second press finds the shop open (round 21).

\set ON_ERROR_STOP 1

CREATE TRIGGER trg_orders_billing_phase
    BEFORE INSERT OR UPDATE OF billing_phase ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.stamp_order_billing_phase();
CREATE TRIGGER trg_orders_tenant_lifecycle
    BEFORE INSERT ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.enforce_order_tenant_lifecycle();
CREATE TRIGGER trg_orders_cart_takes_lock_slot
    BEFORE UPDATE OF status ON public.orders
    FOR EACH ROW
    WHEN (OLD.abandoned_cart_at IS NOT NULL
          AND OLD.status IN ('pending_checkout', 'no_response', 'cancelled', 'rejected')
          AND NEW.status NOT IN ('pending_checkout', 'no_response', 'cancelled', 'rejected'))
    EXECUTE FUNCTION public.orders_cart_takes_lock_slot();
CREATE TRIGGER trg_orders_charge_delivered
    AFTER INSERT OR UPDATE OF status ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.charge_delivered_order();
CREATE TRIGGER trg_wallet_tx_settle_billing_lock
    AFTER INSERT ON public.wallet_transactions
    FOR EACH ROW WHEN (NEW.amount_iqd > 0)
    EXECUTE FUNCTION public.settle_billing_lock_after_credit();

INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, trial_order_cap, lock_order_allowance) VALUES
  ('starter', 9000, 55, 0, 3),
  ('internal', 0, 0, 0, 50);

-- Staff: a super admin, a support login and a super admin who left. Top-ups,
-- lock orders and shop changes take the staff member, the role and the
-- email in the log from here (20261130031531).
INSERT INTO public.admin_users (user_id, admin_role, is_active, email) VALUES
  ('20000000-0000-4000-8000-0000000000ff', 'super_admin', true, 'staff@example.test'),
  ('20000000-0000-4000-8000-0000000000fe', 'support_staff', true, 'support@example.test'),
  ('20000000-0000-4000-8000-0000000000fd', 'super_admin', false, 'gone@example.test');

-- T: on trial, ends during the test, no subscription row.  F: fresh trial.
-- P: paid starter shop whose month just ended.  I: house shop past its trial date.
-- G: trial ended with the month's money in the wallet.  E: trial ended, then extended.
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('20000000-0000-4000-8000-00000000000a', 'starter', 'trial', now() + interval '1 day'),
  ('20000000-0000-4000-8000-00000000000b', 'starter', 'trial', now() + interval '3 days'),
  ('20000000-0000-4000-8000-00000000000c', 'starter', 'active', now() - interval '40 days'),
  ('20000000-0000-4000-8000-00000000000d', 'internal', 'trial', now() - interval '1 day'),
  ('20000000-0000-4000-8000-00000000000e', 'starter', 'trial', now() - interval '1 day'),
  ('20000000-0000-4000-8000-00000000000f', 'starter', 'trial', now() - interval '1 day');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-00000000000a', 0),
  ('20000000-0000-4000-8000-00000000000b', 0),
  ('20000000-0000-4000-8000-00000000000c', 0),
  ('20000000-0000-4000-8000-00000000000d', 0),
  ('20000000-0000-4000-8000-00000000000e', 9000),
  ('20000000-0000-4000-8000-00000000000f', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-00000000000c', 'starter', 'active', now() - interval '30 days 1 hour', now() - interval '1 hour', now() - interval '40 days');

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.balance(p_tenant text) RETURNS numeric LANGUAGE sql AS $$
  SELECT balance_iqd FROM public.wallet WHERE tenant_id = p_tenant::uuid;
$$;
CREATE FUNCTION pg_temp.lock(p_tenant text) RETURNS text LANGUAGE sql AS $$
  SELECT reason FROM public.tenant_billing_lock(p_tenant::uuid);
$$;
CREATE FUNCTION pg_temp.left_(p_tenant text) RETURNS integer LANGUAGE sql AS $$
  SELECT lock_orders_left FROM public.tenants WHERE id = p_tenant::uuid;
$$;
CREATE FUNCTION pg_temp.sub_status(p_tenant text) RETURNS text LANGUAGE sql AS $$
  SELECT status::text FROM public.subscriptions WHERE tenant_id = p_tenant::uuid ORDER BY created_at DESC LIMIT 1;
$$;
CREATE FUNCTION pg_temp.shop_status(p_tenant text) RETURNS text LANGUAGE sql AS $$
  SELECT status::text FROM public.tenants WHERE id = p_tenant::uuid;
$$;
CREATE FUNCTION pg_temp.phase(p_order text) RETURNS text LANGUAGE sql AS $$
  SELECT billing_phase FROM public.orders WHERE order_id = p_order;
$$;
-- A storefront checkout; returns the order row (or replay) as jsonb.
CREATE FUNCTION pg_temp.shop_order(p_tenant text, p_order text, p_extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_storefront_order(
    jsonb_build_object('order_id', p_order, 'phone', '0770' || p_order, 'idempotency_key', 'k-' || p_order) || p_extra,
    p_tenant::uuid, '{}'::uuid[], 10);
$$;
-- The hint a refused checkout raises, or NULL when the order went through.
CREATE FUNCTION pg_temp.refusal(p_tenant text, p_order text, p_extra jsonb DEFAULT '{}') RETURNS text LANGUAGE plpgsql AS $$
DECLARE _hint text;
BEGIN
  PERFORM pg_temp.shop_order(p_tenant, p_order, p_extra);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _hint = PG_EXCEPTION_HINT;
  RETURN coalesce(nullif(_hint, ''), SQLERRM);
END $$;
-- The error a statement raises, or NULL.
CREATE FUNCTION pg_temp.raises(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM;
END $$;
CREATE FUNCTION pg_temp.due() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(right(tenant_id::text, 1), '' ORDER BY tenant_id::text), '') FROM public.billing_lock_due();
$$;

-- 1. A trial shop is not locked; its orders are 'trial' and use no slot.
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000a') IS NULL, 'trial shop is not locked');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000a', 'T1');
SELECT pg_temp.check(pg_temp.phase('T1') = 'trial', 'trial order is stamped trial');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') IS NULL, 'trial order takes no lock slot');

-- 2. Who is locked: an ended trial (no subscription needed), never the house
--    tier, never a fresh trial, and not a paid shop before its renewal fails.
UPDATE public.tenants SET trial_ends_at = now() - interval '1 hour' WHERE id = '20000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000a') = 'trial_ended', 'ended trial is locked');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000b') IS NULL, 'fresh trial is not locked');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000c') IS NULL, 'paid shop is not locked before its renewal fails');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000d') IS NULL, 'house shop is never locked');
SELECT pg_temp.check(pg_temp.due() = 'aef', 'the hourly job lists ended trials, not the house shop (got ' || pg_temp.due() || ')');

-- 3. Settling a locked trial with an empty wallet: no overdraft, no suspend.
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-00000000000a', true))->>'outcome' = 'locked',
  'an empty wallet cannot pay the month');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000a') = 0, 'the month never goes into overdraft');
SELECT pg_temp.check(pg_temp.sub_status('20000000-0000-4000-8000-00000000000a') = 'past_due', 'the unpaid month is past_due');
SELECT pg_temp.check(pg_temp.shop_status('20000000-0000-4000-8000-00000000000a') = 'trial', 'the shop stays trial (locked), not suspended');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000a') = 'trial_ended', 'still locked');
SELECT pg_temp.check(pg_temp.due() = 'ef', 'an unpaid shop with no money is not retried every hour (got ' || pg_temp.due() || ')');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.wallet_transactions WHERE tenant_id = '20000000-0000-4000-8000-00000000000a'),
  'no ledger row for a charge that did not happen');

-- 4. The locked storefront takes exactly the allowance (3 here).
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000a', 'T2');
SELECT pg_temp.check(pg_temp.phase('T2') = 'trial_locked', 'order in the lock is stamped trial_locked');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 2, 'first locked order leaves 2');
SELECT pg_temp.check(
  (SELECT lock_since = trial_ends_at FROM public.tenants WHERE id = '20000000-0000-4000-8000-00000000000a'),
  'the counter belongs to this lock period');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000a', 'T3');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 1, 'second locked order leaves 1');

-- 4a. An insert that fails gives its slot back.
SELECT pg_temp.check(
  pg_temp.refusal('20000000-0000-4000-8000-00000000000a', 'TX', '{"fail": true}') = 'insert failed after the row was written',
  'the failing insert raises its own error');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 1, 'a failed insert keeps its slot');
SELECT pg_temp.check(pg_temp.phase('TX') IS NULL AND NOT EXISTS (SELECT 1 FROM public.orders WHERE order_id = 'TX'), 'the failed order is not kept');

SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000a', 'T4');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 0, 'third locked order leaves 0');

-- 4b. The next one is refused with the hint the storefront maps to its message.
SELECT pg_temp.check(pg_temp.refusal('20000000-0000-4000-8000-00000000000a', 'T5') = 'BILLING_PAUSED', 'the store pauses after the allowance');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.orders WHERE order_id = 'T5'), 'the refused order is not written');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 0, 'a refusal does not go below 0');

-- 4c. A same-key resend still gets its order back while paused.
SELECT pg_temp.check(
  (pg_temp.shop_order('20000000-0000-4000-8000-00000000000a', 'T4'))->>'idempotent_replay' = 'true',
  'a replay is answered while paused');

-- 4d. The allowance is used, so an order typed in the dashboard is refused too.
CREATE FUNCTION pg_temp.typed(p_tenant text, p_order text, p_extra text DEFAULT '', p_values text DEFAULT '') RETURNS text LANGUAGE plpgsql AS $$
DECLARE _hint text;
BEGIN
  EXECUTE format('INSERT INTO public.orders (tenant_id, order_id%s) VALUES (%L, %L%s)', p_extra, p_tenant, p_order, p_values);
  RETURN NULL;
EXCEPTION WHEN raise_exception THEN
  GET STACKED DIAGNOSTICS _hint = PG_EXCEPTION_HINT;
  RETURN _hint;
END $$;
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM') = 'TRIAL_ORDERS_USED', 'a typed order after the allowance is refused');
-- What is not a new sale still goes in, and uses nothing.
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM-r', ', is_return', ', true') IS NULL, 'a refund goes in');
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM-x', ', is_replacement', ', true') IS NULL, 'a replacement goes in');
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM-t', ', take_kind, status', ', ''staff'', ''completed''') IS NULL, 'stock taken in person goes in');
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM-g', ', guide_practice', ', true') IS NULL, 'a practice order goes in');
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM-c', ', status, abandoned_cart_at', ', ''pending_checkout'', now()') IS NULL, 'an open cart goes in');
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000b', 'FM') IS NULL AND pg_temp.left_('20000000-0000-4000-8000-00000000000b') IS NULL, 'a running trial counts nothing');
-- A cart that becomes an order is a new order. Its first call without an answer is not.
UPDATE public.orders SET status = 'no_response' WHERE order_id = 'TM-c';
DO $$ BEGIN
  UPDATE public.orders SET status = 'confirmed' WHERE order_id = 'TM-c';
  RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'FAIL a cart became an order after the allowance';
EXCEPTION WHEN raise_exception THEN
  PERFORM pg_temp.check(SQLERRM LIKE 'The free trial has ended%', 'the cart is refused in words');
END $$;
-- Two more from support: one for the cart, one for a typed order, none counted twice.
UPDATE public.tenants SET lock_orders_left = 2 WHERE id = '20000000-0000-4000-8000-00000000000a';
UPDATE public.orders SET status = 'confirmed' WHERE order_id = 'TM-c';
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 1, 'the cart took one');
INSERT INTO public.order_status_history SELECT id, 'confirmed' FROM public.orders WHERE order_id = 'TM-c';
UPDATE public.orders SET status = 'no_response' WHERE order_id = 'TM-c';
UPDATE public.orders SET status = 'confirmed' WHERE order_id = 'TM-c';
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 1, 'the same cart takes no second one');
SELECT pg_temp.check(pg_temp.typed('20000000-0000-4000-8000-00000000000a', 'TM') IS NULL AND pg_temp.phase('TM') = 'trial_locked'
  AND pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 0, 'a typed order takes one and is stamped trial_locked');
-- Restoring a backup writes orders that are already there with INSERT ... ON
-- CONFLICT: those are no new orders and take nothing. One that is new takes one.
UPDATE public.tenants SET lock_orders_left = 1 WHERE id = '20000000-0000-4000-8000-00000000000a';
INSERT INTO public.orders (id, tenant_id, order_id)
SELECT id, tenant_id, order_id FROM public.orders WHERE order_id IN ('TM', 'TM-c')
    ON CONFLICT (id) DO UPDATE SET phone = '07700000000';
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 1
  AND (SELECT count(*) FROM public.orders WHERE phone = '07700000000') = 2, 'orders written again take nothing');
INSERT INTO public.orders (id, tenant_id, order_id) VALUES (gen_random_uuid(), '20000000-0000-4000-8000-00000000000a', 'TM-b')
    ON CONFLICT (id) DO UPDATE SET phone = '07700000000';
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 0, 'a restored order that was gone takes one');
-- Two orders typed in one transaction take two.
UPDATE public.tenants SET lock_orders_left = 1 WHERE id = '20000000-0000-4000-8000-00000000000a';
DO $$ BEGIN
  INSERT INTO public.orders (tenant_id, order_id) VALUES ('20000000-0000-4000-8000-00000000000a', 'TM2'), ('20000000-0000-4000-8000-00000000000a', 'TM3');
  RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'FAIL two typed orders took one slot';
EXCEPTION WHEN raise_exception THEN NULL;
END $$;
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000a') = 1, 'refused together, nothing taken');
UPDATE public.tenants SET lock_orders_left = 0 WHERE id = '20000000-0000-4000-8000-00000000000a';

-- 5. The phase never changes after insert.
UPDATE public.orders SET billing_phase = NULL WHERE order_id = 'T2';
SELECT pg_temp.check(pg_temp.phase('T2') = 'trial_locked', 'billing_phase cannot be cleared');
UPDATE public.orders SET billing_phase = 'unpaid_locked', status = 'confirmed' WHERE order_id = 'T2';
SELECT pg_temp.check(pg_temp.phase('T2') = 'trial_locked', 'billing_phase cannot be rewritten with another column');

-- 6. What the dashboard reads.
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.member_of', '20000000-0000-4000-8000-00000000000a', false);
SELECT set_config('test.admin_of', '', false);
SELECT pg_temp.check(
  (SELECT s->>'locked' = 'true' AND s->>'reason' = 'trial_ended' AND (s->>'orders_left')::int = 0
          AND (s->>'allowance')::int = 3 AND (s->>'price_iqd')::numeric = 9000
          AND s->'balance_iqd' = 'null'::jsonb AND s->'daily_spend_iqd' = 'null'::jsonb AND s->>'can_pay' = 'false'
     FROM public.billing_lock_status('20000000-0000-4000-8000-00000000000a') s),
  'a member sees the lock, orders left and the price, not the balance or the spend');
SELECT pg_temp.check(
  (SELECT s->>'previous_store' = 'false' FROM public.billing_lock_status('20000000-0000-4000-8000-00000000000a') s),
  'an ordinary ended trial says nothing about an earlier store');
-- Fermi B5: a trial the one-trial check ended says so (a yes/no only); a
-- review flag, or a trial staff gave back, does not.
INSERT INTO public.trial_checks (tenant_id, verdict, trial_withheld_at)
VALUES ('20000000-0000-4000-8000-00000000000a', 'no_trial', now());
SELECT pg_temp.check(
  (SELECT s->>'previous_store' = 'true' FROM public.billing_lock_status('20000000-0000-4000-8000-00000000000a') s),
  'a withheld trial shows the earlier-store message');
UPDATE public.trial_checks SET staff_decision = 'allow_trial' WHERE tenant_id = '20000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(
  (SELECT s->>'previous_store' = 'false' FROM public.billing_lock_status('20000000-0000-4000-8000-00000000000a') s),
  'a trial staff gave back never shows it');
UPDATE public.trial_checks SET staff_decision = NULL, trial_withheld_at = NULL, verdict = 'review'
 WHERE tenant_id = '20000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check(
  (SELECT s->>'previous_store' = 'false' FROM public.billing_lock_status('20000000-0000-4000-8000-00000000000a') s),
  'a review flag alone never shows it');
DELETE FROM public.trial_checks;
SELECT set_config('test.member_of', '20000000-0000-4000-8000-00000000000b', false);
SELECT pg_temp.check(
  pg_temp.raises($q$SELECT public.billing_lock_status('20000000-0000-4000-8000-00000000000a')$q$) = 'forbidden',
  'a non-member cannot read another shop''s lock');
SELECT set_config('test.member_of', '20000000-0000-4000-8000-00000000000a', false);

-- 7. Only the shop's admin may pay, and only from money it has.
SELECT pg_temp.check(
  pg_temp.raises($q$SELECT public.pay_billing_lock('20000000-0000-4000-8000-00000000000a')$q$) = 'forbidden',
  'a non-admin member cannot pay');
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-00000000000a', false);
SELECT pg_temp.check(
  (SELECT s->>'balance_iqd' = '0' AND s->>'daily_spend_iqd' = '0' AND s->>'can_pay' = 'true'
     FROM public.billing_lock_status('20000000-0000-4000-8000-00000000000a') s),
  'the admin sees the balance and the daily spend, and may pay');
SELECT pg_temp.check(
  (public.pay_billing_lock('20000000-0000-4000-8000-00000000000a'))->>'outcome' = 'locked',
  'paying from an empty wallet keeps the lock');
SELECT set_config('test.uid', '', false);
SELECT pg_temp.check(
  pg_temp.raises($q$SELECT public.pay_billing_lock('20000000-0000-4000-8000-00000000000a')$q$) = 'not authenticated',
  'no session, no payment');

-- 8. Money in: a credit short of the month keeps the lock; one that covers it
--    pays the month and unlocks at once.
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-00000000000a', 5000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'r-1');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000a') = 5000, 'a short credit stays in the wallet');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000a') = 'trial_ended', 'a short credit keeps the lock');
SELECT pg_temp.check(pg_temp.sub_status('20000000-0000-4000-8000-00000000000a') = 'past_due', 'still past_due');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-00000000000a', 5000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'r-2');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000a') = 1000, 'the covering credit pays the 9,000 month');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000a') IS NULL, 'paying unlocks at once');
SELECT pg_temp.check(pg_temp.shop_status('20000000-0000-4000-8000-00000000000a') = 'active', 'the shop is active');
SELECT pg_temp.check(
  (SELECT status = 'active' AND current_period_end > now() + interval '29 days'
     FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-00000000000a'),
  'a new month runs from the payment');
SELECT pg_temp.check(
  (SELECT count(*) = 1 AND bool_and(amount_iqd = -9000 AND reference_id LIKE 'subscription:%')
     FROM public.wallet_transactions WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND type = 'charge'),
  'one subscription charge, keyed to its period');
-- A replayed credit is not money in twice and charges nothing more.
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-00000000000a', 5000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'r-2');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000a') = 1000, 'a replayed credit changes nothing');

-- 9. The per-order fee: orders from the trial and its lock never pay, even
--    when they are delivered after the shop pays; a new order does.
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000a', 'T6');
SELECT pg_temp.check(pg_temp.phase('T6') IS NULL, 'an order after paying has no trial phase');
UPDATE public.orders SET status = 'delivered' WHERE order_id IN ('T1', 'T3', 'TM');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000a') = 1000, 'trial and trial-lock orders are free');
UPDATE public.orders SET status = 'delivered' WHERE order_id = 'T6';
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000a') = 945, 'a paid-period order pays 55');

-- 10. A paid shop whose month cannot be paid: the same lock, never suspended.
SELECT pg_temp.check(
  (SELECT (public.renew_subscription_core(id, current_period_end))->>'outcome'
     FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-00000000000c') = 'locked',
  'an unpaid renewal locks');
SELECT pg_temp.check(pg_temp.shop_status('20000000-0000-4000-8000-00000000000c') = 'active', 'an unpaid paid shop stays active (locked)');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000c') = 'unpaid', 'the lock reason is unpaid');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000c') = 0, 'no overdraft for the month');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000c', 'P1');
SELECT pg_temp.check(pg_temp.phase('P1') = 'unpaid_locked', 'order in an unpaid lock is stamped unpaid_locked');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000c') = 2, 'the unpaid lock has its own allowance');
SELECT pg_temp.check(pg_temp.due() = 'ef', 'a paid shop with no money is not retried every hour');
UPDATE public.wallet SET balance_iqd = 9000 WHERE tenant_id = '20000000-0000-4000-8000-00000000000c';
SELECT pg_temp.check(pg_temp.due() = 'cef', 'a shop that can now pay is due (got ' || pg_temp.due() || ')');
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-00000000000c', true))->>'outcome' = 'renewed',
  'the hourly job pays it');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000c') IS NULL AND pg_temp.balance('20000000-0000-4000-8000-00000000000c') = 0,
  'paid and unlocked');
UPDATE public.orders SET status = 'delivered' WHERE order_id = 'P1';
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000c') = -55, 'an unpaid-lock order of a paid shop still pays its fee');

-- 10a. The next unpaid month is a new lock period: the allowance starts again.
UPDATE public.subscriptions SET current_period_end = now() - interval '1 minute' WHERE tenant_id = '20000000-0000-4000-8000-00000000000c';
SELECT pg_temp.check(
  (SELECT (public.renew_subscription_core(id, current_period_end))->>'outcome'
     FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-00000000000c') = 'locked',
  'the next month is unpaid too');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000c', 'P2');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000c') = 2, 'a new lock period starts at the allowance');

-- 11. An ended trial with the money already in the wallet: the hourly job pays it.
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-00000000000e', true))->>'outcome' = 'renewed',
  'an ended trial with money is renewed');
SELECT pg_temp.check(
  pg_temp.balance('20000000-0000-4000-8000-00000000000e') = 0
  AND pg_temp.shop_status('20000000-0000-4000-8000-00000000000e') = 'active'
  AND pg_temp.sub_status('20000000-0000-4000-8000-00000000000e') = 'active',
  'it pays 9,000 and becomes an active shop');
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-00000000000e', true))->>'outcome' = 'not_locked',
  'settling twice charges once');

-- 12. Extending the trial lifts the lock; ending it again starts a new period.
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000f', 'E1');
SELECT pg_temp.check(pg_temp.phase('E1') = 'trial_locked' AND pg_temp.left_('20000000-0000-4000-8000-00000000000f') = 2, 'ended trial uses a slot');
UPDATE public.tenants SET trial_ends_at = now() + interval '2 days' WHERE id = '20000000-0000-4000-8000-00000000000f';
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-00000000000f') IS NULL, 'an extended trial is not locked');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000f', 'E2');
SELECT pg_temp.check(pg_temp.phase('E2') = 'trial' AND pg_temp.left_('20000000-0000-4000-8000-00000000000f') = 2, 'orders in the extension are trial and use no slot');
UPDATE public.tenants SET trial_ends_at = now() - interval '1 minute' WHERE id = '20000000-0000-4000-8000-00000000000f';
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000f', 'E3');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-00000000000f') = 2, 'the extension''s end is a new lock period');

-- 13. The house tier: never locked, never stamped, nothing to settle.
SELECT pg_temp.shop_order('20000000-0000-4000-8000-00000000000d', 'I1');
SELECT pg_temp.check(pg_temp.phase('I1') IS NULL, 'house orders carry no phase');
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-00000000000d', true))->>'outcome' = 'not_locked',
  'the house shop has nothing to settle');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000000d') = 0, 'the house shop is never charged');

-- 14. No plan limits row: the store pauses rather than guess an allowance.
DELETE FROM public.plan_limits WHERE plan = 'starter';
UPDATE public.tenants SET lock_since = NULL, lock_orders_left = NULL WHERE id = '20000000-0000-4000-8000-00000000000f';
SELECT pg_temp.check(pg_temp.refusal('20000000-0000-4000-8000-00000000000f', 'E4') = 'BILLING_PAUSED', 'no allowance configured pauses the store');

-- 15. Staff tools (handoff A1 item 7): each needs a reason, writes one log row,
--     and is refused to anyone but the service role.
INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, trial_order_cap, lock_order_allowance)
VALUES ('starter', 9000, 55, 0, 3);
-- X: trial ended unpaid (the job left its subscription past_due).
-- Y: paid shop whose month could not be paid.  Z: running trial, not locked.
-- W: trial ended unpaid, unlocked for free.
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('20000000-0000-4000-8000-000000000010', 'starter', 'trial', now() - interval '2 days'),
  ('20000000-0000-4000-8000-000000000011', 'starter', 'active', now() - interval '60 days'),
  ('20000000-0000-4000-8000-000000000012', 'starter', 'trial', now() + interval '4 days'),
  ('20000000-0000-4000-8000-000000000013', 'starter', 'trial', now() - interval '1 day');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-000000000010', 0),
  ('20000000-0000-4000-8000-000000000011', 500),
  ('20000000-0000-4000-8000-000000000012', 0),
  ('20000000-0000-4000-8000-000000000013', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-000000000010', 'starter', 'trialing', now() - interval '9 days', now() - interval '2 days', now() - interval '9 days'),
  ('20000000-0000-4000-8000-000000000011', 'starter', 'active', now() - interval '31 days', now() - interval '1 day', now() - interval '60 days'),
  ('20000000-0000-4000-8000-000000000012', 'starter', 'trialing', now() - interval '3 days', now() + interval '4 days', now() - interval '3 days');
SELECT public.settle_billing_lock('20000000-0000-4000-8000-000000000010', true);
SELECT public.renew_subscription_core(id, current_period_end) FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-000000000011';
SELECT pg_temp.check(pg_temp.sub_status('20000000-0000-4000-8000-000000000010') = 'past_due'
  AND pg_temp.lock('20000000-0000-4000-8000-000000000010') = 'trial_ended', 'X starts locked with a past_due subscription');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-000000000011') = 'unpaid', 'Y starts locked unpaid');
CREATE FUNCTION pg_temp.logs(p_tenant text, p_action text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.admin_activity_logs WHERE tenant_id = p_tenant::uuid AND action = p_action;
$$;

-- 15a. Only the service role; a reason is required.
SELECT set_config('test.role', 'authenticated', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_extend_trial('20000000-0000-4000-8000-000000000010', 7, 'customer asked', '20000000-0000-4000-8000-0000000000ff')$$) LIKE '%service-role only%', 'a merchant cannot extend a trial');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, 'customer asked')$$) LIKE '%service-role only%', 'a merchant cannot add lock orders');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_force_unlock('20000000-0000-4000-8000-000000000011', 30, 'paid in cash', '20000000-0000-4000-8000-0000000000ff')$$) LIKE '%service-role only%', 'a merchant cannot unlock');
SELECT set_config('test.role', '', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_extend_trial('20000000-0000-4000-8000-000000000010', 7, '  ', '20000000-0000-4000-8000-0000000000ff')$$) LIKE '%reason%', 'extend needs a reason');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, NULL)$$) LIKE '%reason%', 'lock orders need a reason');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_force_unlock('20000000-0000-4000-8000-000000000011', 30, 'ok', '20000000-0000-4000-8000-0000000000ff')$$) LIKE '%reason%', 'unlock needs a reason');
-- A reason is 3 letters in any script (admin audit round 18): dots, digits
-- and spaces are not letters; Arabic letters are; trimmed, at most 500.
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_force_unlock('20000000-0000-4000-8000-000000000011', 30, '...', '20000000-0000-4000-8000-0000000000ff')$$) LIKE '%at least 3 letters%', '"..." is no reason');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_billing_reason('a.b 1 2 3')$$) LIKE '%at least 3 letters%', 'two letters and digits are no reason');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_billing_reason('١٢٣ ،؟')$$) LIKE '%at least 3 letters%', 'Arabic digits and marks are no reason');
SELECT pg_temp.check(public.admin_billing_reason('  نقد  ') = 'نقد', 'three Arabic letters are a reason, trimmed');
SELECT pg_temp.check(public.admin_billing_reason('Qi 12, cash') = 'Qi 12, cash', 'letters with digits and marks are kept as written');
SELECT pg_temp.check(pg_temp.raises(format('SELECT public.admin_billing_reason(%L)', repeat('a', 501))) LIKE '%at most 500%', '501 characters are too long');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 0, 'customer asked')$$) LIKE '%between 1 and 1000%', '0 lock orders refused');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_force_unlock('20000000-0000-4000-8000-000000000011', 91, 'paid in cash', '20000000-0000-4000-8000-0000000000ff')$$) LIKE '%between 1 and 90%', '91 free days refused');
SELECT pg_temp.check((SELECT count(*) FROM public.admin_activity_logs) = 0, 'a refused call writes no log');

-- 15b. More lock orders: added to this lock period's counter, or to the
--      allowance when the counter has not started.
SELECT pg_temp.shop_order('20000000-0000-4000-8000-000000000010', 'X1');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-000000000010', 'X2');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-000000000010') = 1, 'X used 2 of 3');
SELECT pg_temp.check(
  (public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, 'customer asked',
     '20000000-0000-4000-8000-0000000000ff', 'forged@example.test'))->>'orders_left' = '6',
  'adding 5 to 1 left gives 6');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-000000000010') = 6, 'the counter holds 6');
SELECT pg_temp.check(
  (SELECT details->>'reason' = 'customer asked' AND (details->>'orders_left_before')::int = 1
      AND admin_user_id = '20000000-0000-4000-8000-0000000000ff' AND actor_email = 'staff@example.test' AND admin_label IS NULL
     FROM public.admin_activity_logs WHERE tenant_id = '20000000-0000-4000-8000-000000000010' AND action = 'add_lock_orders'),
  'add_lock_orders is logged with its reason, the counter before and the email in admin_users, not the one sent');
-- Only an active super admin in admin_users adds them (Ali, 16 Dec: only he
-- gives extra store orders): support staff, no staff id, an unknown one or a
-- super admin who left is refused, and nothing moves.
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, 'customer asked',
  '20000000-0000-4000-8000-0000000000fe')$$) = 'not an active staff member allowed to do this', 'support staff give no extra orders');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, 'customer asked')$$)
  = 'not an active staff member allowed to do this', 'lock orders need a staff member');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, 'customer asked',
  '20000000-0000-4000-8000-0000000000aa')$$) = 'not an active staff member allowed to do this', 'an unknown staff id is refused');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders('20000000-0000-4000-8000-000000000010', 5, 'customer asked',
  '20000000-0000-4000-8000-0000000000fd', _may_grant_unpaid => true)$$) = 'not an active staff member allowed to do this',
  'a super admin who left is refused');
SELECT pg_temp.check(pg_temp.left_('20000000-0000-4000-8000-000000000010') = 6
  AND pg_temp.logs('20000000-0000-4000-8000-000000000010', 'add_lock_orders') = 1, 'a refused staff member moves nothing');
-- Y did not pay its month: a super admin (the console sets the flag) may
-- grant; without the flag nothing moves (B-02).
SELECT pg_temp.check(
  (public.admin_add_lock_orders('20000000-0000-4000-8000-000000000011', 1000, 'keeps selling', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'unpaid_lock'
  AND pg_temp.left_('20000000-0000-4000-8000-000000000011') IS NULL,
  'a super admin without the flag grants nothing either');
SELECT pg_temp.check(
  (public.admin_add_lock_orders('20000000-0000-4000-8000-000000000011', 2, 'courier delay', '20000000-0000-4000-8000-0000000000ff',
     _may_grant_unpaid => true))->>'orders_left' = '5',
  'a lock whose counter has not started gets the allowance plus the grant');
SELECT pg_temp.check(
  (SELECT details->>'lock_reason' FROM public.admin_activity_logs
    WHERE tenant_id = '20000000-0000-4000-8000-000000000011' AND action = 'add_lock_orders') = 'unpaid',
  'the grant log names the lock it was given on');
SELECT pg_temp.check(
  (public.admin_add_lock_orders('20000000-0000-4000-8000-000000000012', 5, 'customer asked', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_locked'
  AND pg_temp.left_('20000000-0000-4000-8000-000000000012') IS NULL
  AND pg_temp.logs('20000000-0000-4000-8000-000000000012', 'add_lock_orders') = 0,
  'a store that is not locked gets nothing');
SELECT pg_temp.check(
  (public.admin_add_lock_orders(gen_random_uuid(), 5, 'customer asked', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_found', 'unknown store');

-- 15c. Extending an ended trial lifts the lock and revives the past_due
--      subscription; it still refuses a shop that is not on trial.
SELECT pg_temp.check(
  (public.admin_extend_trial('20000000-0000-4000-8000-000000000010', 7, 'customer asked', '20000000-0000-4000-8000-0000000000ff', NULL, 'single'))->>'was_locked' = 'true',
  'extend reports the shop was locked');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-000000000010') IS NULL, 'the extended trial is not locked');
SELECT pg_temp.check(
  pg_temp.sub_status('20000000-0000-4000-8000-000000000010') = 'trialing'
  AND (SELECT current_period_end = t.trial_ends_at AND t.trial_ends_at > now() + interval '6 days'
         FROM public.subscriptions s JOIN public.tenants t ON t.id = s.tenant_id
        WHERE s.tenant_id = '20000000-0000-4000-8000-000000000010'),
  'the subscription is trialing again and ends with the trial');
SELECT pg_temp.check(
  (SELECT details->>'reason' = 'customer asked' AND actor_email = 'staff@example.test' AND admin_label IS NULL AND (details->>'subscriptions_moved')::int = 1
     FROM public.admin_activity_logs WHERE tenant_id = '20000000-0000-4000-8000-000000000010' AND action = 'extend_trial'),
  'extend_trial is logged with its reason');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-000000000010', 'X3');
SELECT pg_temp.check(pg_temp.phase('X3') = 'trial', 'orders in the extension are trial orders');
SELECT pg_temp.check(
  (public.admin_extend_trial('20000000-0000-4000-8000-000000000011', 7, 'customer asked', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_trial'
  AND pg_temp.logs('20000000-0000-4000-8000-000000000011', 'extend_trial') = 0,
  'a paid shop cannot be put back on trial');

-- 15d. Free unlock: a new paid period, no charge, the shop active; renewal
--      charges as usual when it ends.
SELECT pg_temp.check(
  (public.admin_force_unlock('20000000-0000-4000-8000-000000000011', 30, 'paid in cash', '20000000-0000-4000-8000-0000000000ff'))->>'lock_reason' = 'unpaid',
  'unlocking an unpaid shop');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-000000000011') IS NULL, 'the unpaid shop is unlocked');
SELECT pg_temp.check(
  pg_temp.sub_status('20000000-0000-4000-8000-000000000011') = 'active'
  AND pg_temp.shop_status('20000000-0000-4000-8000-000000000011') = 'active'
  AND pg_temp.balance('20000000-0000-4000-8000-000000000011') = 500
  AND (SELECT current_period_end BETWEEN now() + interval '29 days' AND now() + interval '31 days'
         FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-000000000011'),
  'a free 30-day period, nothing charged');
SELECT pg_temp.check(
  (SELECT details->>'reason' = 'paid in cash' AND details->>'lock_reason' = 'unpaid' AND admin_user_id = '20000000-0000-4000-8000-0000000000ff'
     FROM public.admin_activity_logs WHERE tenant_id = '20000000-0000-4000-8000-000000000011' AND action = 'force_unlock'),
  'force_unlock is logged with its reason and the admin');
SELECT pg_temp.shop_order('20000000-0000-4000-8000-000000000011', 'Y1');
SELECT pg_temp.check(pg_temp.phase('Y1') IS NULL, 'orders after the unlock are ordinary paid orders');
SELECT pg_temp.check(
  (public.admin_force_unlock('20000000-0000-4000-8000-000000000011', 30, 'paid in cash', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_locked'
  AND pg_temp.logs('20000000-0000-4000-8000-000000000011', 'force_unlock') = 1,
  'unlocking twice does nothing the second time');
SELECT pg_temp.check(
  (public.admin_force_unlock('20000000-0000-4000-8000-000000000013', 14, 'launch partner', '20000000-0000-4000-8000-0000000000ff'))->>'lock_reason' = 'trial_ended',
  'unlocking an ended trial with no subscription row');
SELECT pg_temp.check(
  pg_temp.lock('20000000-0000-4000-8000-000000000013') IS NULL
  AND pg_temp.shop_status('20000000-0000-4000-8000-000000000013') = 'active'
  AND pg_temp.sub_status('20000000-0000-4000-8000-000000000013') = 'active',
  'the ended trial becomes an active shop with a subscription');
SELECT pg_temp.check(
  (public.admin_force_unlock('20000000-0000-4000-8000-000000000012', 30, 'paid in cash', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_locked'
  AND pg_temp.shop_status('20000000-0000-4000-8000-000000000012') = 'trial',
  'a running trial is not touched');

-- 16. The staff console's read of the lock: the same snapshot the shop reads
--     (section 6 runs billing_lock_status on it). Its grants (service role
--     only) are not applied here; they are checked on the live database.
-- V: trial ended unpaid, one storefront order taken while locked.
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('20000000-0000-4000-8000-000000000014', 'starter', 'trial', now() - interval '1 day');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES ('20000000-0000-4000-8000-000000000014', 0);
SELECT pg_temp.shop_order('20000000-0000-4000-8000-000000000014', 'V1');
SELECT pg_temp.check(
  (SELECT s->>'locked' = 'true' AND s->>'reason' = 'trial_ended' AND (s->>'orders_left')::int = 2
          AND (s->>'allowance')::int = 3 AND (s->>'price_iqd')::numeric = 9000 AND s->>'since' IS NOT NULL
          AND NOT s ? 'balance_iqd' AND s->>'renewal_off' = 'false'
     FROM public.billing_lock_snapshot('20000000-0000-4000-8000-000000000014') s),
  'the snapshot shows a locked shop, its orders left and its price, never the balance');
SELECT pg_temp.check(
  (SELECT s->>'locked' = 'false' AND s->'reason' = 'null'::jsonb AND s->'orders_left' = 'null'::jsonb
     FROM public.billing_lock_snapshot('20000000-0000-4000-8000-000000000012') s),
  'a running trial is not locked');
SELECT pg_temp.check(public.billing_lock_snapshot(gen_random_uuid()) IS NULL, 'an unknown shop has no snapshot');

-- 17. The lock closes the store's finances on the server too: its expenses
--     cannot be read or written by a signed-in user, and the finance summary
--     refuses with PT402 (HTTP 402). V is locked, Z (running trial) is not.
INSERT INTO public.expenses (tenant_id, amount) VALUES
  ('20000000-0000-4000-8000-000000000014', 1000),
  ('20000000-0000-4000-8000-000000000012', 2000);
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false);
SELECT set_config('test.member_of', '20000000-0000-4000-8000-000000000014', false);
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-000000000014', false);
SET ROLE authenticated;
SELECT pg_temp.check((SELECT count(*) FROM public.expenses) = 0, 'a locked store cannot read its expenses');
SELECT pg_temp.check(
  pg_temp.raises($q$INSERT INTO public.expenses (tenant_id, amount) VALUES ('20000000-0000-4000-8000-000000000014', 5)$q$) LIKE '%row-level security%',
  'a locked store cannot add an expense');
RESET ROLE;
SELECT pg_temp.check(
  pg_temp.raises($q$SELECT public.get_finance_summary('20000000-0000-4000-8000-000000000014', current_date - 30, current_date)$q$) = 'this store is locked until its bill is paid',
  'the finance summary refuses a locked store');
SELECT pg_temp.check(
  pg_temp.raises($q$SELECT public.get_finance_summary('20000000-0000-4000-8000-000000000012', current_date - 30, current_date)$q$) = 'not allowed to read this shop''s finances',
  'a stranger is refused before the lock is read');
SELECT set_config('test.member_of', '20000000-0000-4000-8000-000000000012', false);
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-000000000012', false);
SET ROLE authenticated;
SELECT pg_temp.check((SELECT count(*) FROM public.expenses) = 1, 'an unlocked store reads its own expenses');
INSERT INTO public.expenses (tenant_id, amount) VALUES ('20000000-0000-4000-8000-000000000012', 7);
RESET ROLE;
SELECT pg_temp.check(
  (public.get_finance_summary('20000000-0000-4000-8000-000000000012', current_date - 30, current_date))->>'tenant_id' = '20000000-0000-4000-8000-000000000012',
  'an unlocked store reads its finance summary');
SELECT set_config('test.uid', '', false);
SELECT set_config('test.member_of', '', false);
SELECT set_config('test.admin_of', '', false);

-- 18. Extending a trial, in detail (moved here from the by-hand
--     tests/admin_extend_trial.sql when the five-argument version was dropped).
-- R: running trial.  D: bill date drifted
-- behind the trial date.  N: no end date, no subscription.  S: suspended.
-- L: paused (limited).  K: wallet for the top-up key.
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('20000000-0000-4000-8000-000000000015', 'starter', 'trial', now() + interval '3 days'),
  ('20000000-0000-4000-8000-000000000016', 'starter', 'trial', now() + interval '2 days'),
  ('20000000-0000-4000-8000-000000000017', 'starter', 'trial', NULL),
  ('20000000-0000-4000-8000-000000000018', 'starter', 'suspended', now() - interval '1 day'),
  ('20000000-0000-4000-8000-000000000019', 'starter', 'limited', now() + interval '1 day'),
  ('20000000-0000-4000-8000-00000000001a', 'starter', 'active', NULL);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES ('20000000-0000-4000-8000-00000000001a', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-000000000015', 'starter', 'trialing', now() - interval '4 days', now() + interval '3 days', now() - interval '4 days'),
  ('20000000-0000-4000-8000-000000000016', 'starter', 'trialing', now() - interval '7 days', now() - interval '6 hours', now() - interval '7 days'),
  ('20000000-0000-4000-8000-000000000018', 'starter', 'past_due', now() - interval '31 days', now() - interval '1 day', now() - interval '31 days'),
  ('20000000-0000-4000-8000-000000000019', 'starter', 'trialing', now() - interval '6 days', now() + interval '1 day', now() - interval '6 days');

-- 18a. 0, -1, 91 and no days are refused, and write nothing.
DO $$
DECLARE _d integer;
BEGIN
  FOREACH _d IN ARRAY ARRAY[0, -1, 91, NULL]::integer[] LOOP
    PERFORM pg_temp.check(
      pg_temp.raises(format('SELECT public.admin_extend_trial(%L, %s, %L, %L)',
        '20000000-0000-4000-8000-000000000015', coalesce(_d::text, 'NULL'), 'customer asked',
        '20000000-0000-4000-8000-0000000000ff')) LIKE '%between 1 and 90%',
      'extending by ' || coalesce(_d::text, 'no') || ' days is refused');
  END LOOP;
  PERFORM pg_temp.check(pg_temp.logs('20000000-0000-4000-8000-000000000015', 'extend_trial') = 0, 'a refused extension writes no log');
END $$;

-- 18b. A running trial: both dates move together, from the old end; one log
--      row with the actor and dates.
DO $$
DECLARE _before timestamptz; _r jsonb; _t timestamptz;
BEGIN
  SELECT trial_ends_at INTO _before FROM public.tenants WHERE id = '20000000-0000-4000-8000-000000000015';
  _r := public.admin_extend_trial('20000000-0000-4000-8000-000000000015', 7, 'customer asked',
    '20000000-0000-4000-8000-0000000000ff', 'staff@example.test', 'single');
  SELECT trial_ends_at INTO _t FROM public.tenants WHERE id = '20000000-0000-4000-8000-000000000015';
  PERFORM pg_temp.check((_r->>'success')::boolean AND (_r->>'trial_ends_at')::timestamptz = _t
    AND (_r->>'subscriptions_moved')::int = 1 AND (_r->>'was_locked')::boolean IS FALSE, 'running: extended');
  PERFORM pg_temp.check(_t = _before + interval '7 days', 'running: the trial ends 7 days after its old end');
  PERFORM pg_temp.check(
    (SELECT current_period_end = _t FROM public.subscriptions
      WHERE tenant_id = '20000000-0000-4000-8000-000000000015' AND status = 'trialing'),
    'running: the bill date moves with the trial date');
  PERFORM pg_temp.check(pg_temp.shop_status('20000000-0000-4000-8000-000000000015') = 'trial', 'running: still on trial');
  PERFORM pg_temp.check(
    (SELECT count(*) = 1
        AND bool_and(admin_user_id = '20000000-0000-4000-8000-0000000000ff')
        AND bool_and(actor_email = 'staff@example.test')
        AND bool_and(admin_label IS NULL)
        AND bool_and((details->>'days')::int = 7)
        AND bool_and((details->>'previous_trial_ends_at')::timestamptz = _before)
        AND bool_and((details->>'new_trial_ends_at')::timestamptz = _t)
        AND bool_and(details->>'source' = 'single')
       FROM public.admin_activity_logs
      WHERE tenant_id = '20000000-0000-4000-8000-000000000015' AND action = 'extend_trial'),
    'running: one log row with the admin, the old and new dates and the source');
END $$;

-- 18c. A bill date that drifted behind the trial date is healed.
DO $$
DECLARE _before timestamptz; _t timestamptz;
BEGIN
  SELECT trial_ends_at INTO _before FROM public.tenants WHERE id = '20000000-0000-4000-8000-000000000016';
  PERFORM public.admin_extend_trial('20000000-0000-4000-8000-000000000016', 3, 'courier strike', '20000000-0000-4000-8000-0000000000ff', NULL, 'bulk');
  SELECT trial_ends_at INTO _t FROM public.tenants WHERE id = '20000000-0000-4000-8000-000000000016';
  PERFORM pg_temp.check(_t = _before + interval '3 days', 'drifted: the trial ends 3 days after its old end');
  PERFORM pg_temp.check(
    (SELECT current_period_end = _t FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-000000000016'),
    'drifted: the bill date catches up with the trial date');
  PERFORM pg_temp.check(
    (SELECT count(*) = 1 AND bool_and(actor_email = 'staff@example.test' AND admin_label IS NULL) AND bool_and(details->>'source' = 'bulk')
       FROM public.admin_activity_logs WHERE tenant_id = '20000000-0000-4000-8000-000000000016'),
    'drifted: the log names the staff member in admin_users');
END $$;

-- 18d. No end date and no subscription row: counts from now.
DO $$
DECLARE _r jsonb;
BEGIN
  _r := public.admin_extend_trial('20000000-0000-4000-8000-000000000017', 2, 'customer asked', '20000000-0000-4000-8000-0000000000ff');
  PERFORM pg_temp.check((_r->>'success')::boolean AND (_r->>'subscriptions_moved')::int = 0, 'no subscription: extended');
  PERFORM pg_temp.check(
    (SELECT trial_ends_at = now() + interval '2 days' FROM public.tenants WHERE id = '20000000-0000-4000-8000-000000000017'),
    'no subscription: the trial ends 2 days from now');
END $$;

-- 18e. A suspended or paused shop is refused; no date moves, no log.
DO $$
DECLARE _id uuid; _t timestamptz; _s timestamptz; _r jsonb;
BEGIN
  FOREACH _id IN ARRAY ARRAY['20000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-000000000019']::uuid[] LOOP
    SELECT trial_ends_at INTO _t FROM public.tenants WHERE id = _id;
    SELECT current_period_end INTO _s FROM public.subscriptions WHERE tenant_id = _id;
    _r := public.admin_extend_trial(_id, 30, 'customer asked', '20000000-0000-4000-8000-0000000000ff');
    PERFORM pg_temp.check(_r->>'error' = 'not_trial', pg_temp.shop_status(_id::text) || ': refused as not on trial');
    PERFORM pg_temp.check(
      (SELECT trial_ends_at IS NOT DISTINCT FROM _t FROM public.tenants WHERE id = _id)
      AND (SELECT current_period_end = _s FROM public.subscriptions WHERE tenant_id = _id),
      pg_temp.shop_status(_id::text) || ': no date moved');
    PERFORM pg_temp.check(pg_temp.logs(_id::text, 'extend_trial') = 0, pg_temp.shop_status(_id::text) || ': nothing logged');
  END LOOP;
  PERFORM pg_temp.check(
    (public.admin_extend_trial(gen_random_uuid(), 7, 'customer asked', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_found', 'extending an unknown store');
END $$;

-- 18f. The staff top-up key: the same reference credits once, and a second
--      ledger row with it is refused by uq_wallet_tx_admin_topup.
DO $$
DECLARE _ref text := 'admin_topup:' || gen_random_uuid()::text; _r1 jsonb; _r2 jsonb;
BEGIN
  _r1 := public.admin_topup_wallet('20000000-0000-4000-8000-00000000001a', 25000, 'first', '20000000-0000-4000-8000-0000000000ff', 'manual', _ref);
  _r2 := public.admin_topup_wallet('20000000-0000-4000-8000-00000000001a', 25000, 'first', '20000000-0000-4000-8000-0000000000ff', 'manual', _ref);
  PERFORM pg_temp.check((_r1->>'success')::boolean AND (_r2->>'duplicate')::boolean, 'a repeated top-up reports duplicate');
  PERFORM pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-00000000001a') = 25000
    AND (SELECT count(*) = 1 FROM public.wallet_transactions WHERE tenant_id = '20000000-0000-4000-8000-00000000001a'),
    'a repeated top-up credits once');
  PERFORM pg_temp.check(
    pg_temp.raises(format(
      'INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id) VALUES (%L, %L, 25000, 50000, %L)',
      '20000000-0000-4000-8000-00000000001a', 'topup', _ref)) LIKE '%uq_wallet_tx_admin_topup%',
    'a second ledger row with the same top-up key is refused');
END $$;

-- 19. A staff pause is not a billing state (20261117102504). Pause writes
--     status 'limited' and keeps what the shop was in
--     restrictions.status_before (pause_tenant). The lock, the order stamp and
--     the delivered-order fee read what the shop is underneath the pause.
--     Q: a running trial, paused, with money in the wallet (a merchant who
--        topped up early). R: a trial that ended unpaid, then paused.
--     S: a paying shop whose month went unpaid, then paused.
--     X: a pause written before status_before existed (counts as before: active).
INSERT INTO public.tenants (id, plan, status, trial_ends_at, restrictions) VALUES
  ('20000000-0000-4000-8000-0000000000a1', 'starter', 'limited', now() + interval '3 days',
   '{"new_products": true, "new_orders": false, "status_before": "trial"}'),
  ('20000000-0000-4000-8000-0000000000a2', 'starter', 'limited', now() - interval '1 day',
   '{"new_orders": false, "status_before": "trial"}'),
  ('20000000-0000-4000-8000-0000000000a3', 'starter', 'limited', now() - interval '60 days',
   '{"new_orders": false, "status_before": "active"}'),
  ('20000000-0000-4000-8000-0000000000a4', 'starter', 'limited', NULL, '{"new_orders": false}');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-0000000000a1', 20000),
  ('20000000-0000-4000-8000-0000000000a2', 0),
  ('20000000-0000-4000-8000-0000000000a3', 0),
  ('20000000-0000-4000-8000-0000000000a4', 20000);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-0000000000a2', 'starter', 'past_due', now() - interval '8 days', now() - interval '1 day', now() - interval '8 days'),
  ('20000000-0000-4000-8000-0000000000a3', 'starter', 'past_due', now() - interval '31 days', now() - interval '1 day', now() - interval '60 days');

SELECT pg_temp.check(
  public.tenant_effective_status('limited', '{"status_before": "trial"}') = 'trial'
  AND public.tenant_effective_status('limited', '{"status_before": "active"}') = 'active'
  AND public.tenant_effective_status('limited', '{"status_before": "suspended"}') = 'suspended'
  AND public.tenant_effective_status('limited', '{"status_before": "cancelled"}') = 'cancelled'
  AND public.tenant_effective_status('limited', '{}') = 'active'
  AND public.tenant_effective_status('limited', NULL) = 'active'
  AND public.tenant_effective_status('trial', '{"status_before": "active"}') = 'trial'
  AND public.tenant_effective_status('suspended', '{}') = 'suspended',
  'a paused shop is what it was before the pause; any other shop is its own status');

-- The lock sees through the pause.
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a1') IS NULL, 'a paused running trial is not locked');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a2') = 'trial_ended', 'a paused ended trial is still locked as trial_ended');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a3') = 'unpaid', 'a paused unpaid shop is still locked as unpaid');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a4') IS NULL, 'an old pause with no status_before is not locked');

-- A paused locked shop keeps its allowance: each order takes a slot (3 here).
SELECT pg_temp.check(public.take_lock_order_slot('20000000-0000-4000-8000-0000000000a2')
                     AND pg_temp.left_('20000000-0000-4000-8000-0000000000a2') = 2,
                     'a paused locked trial''s order takes a lock slot');

-- Orders are stamped by what the shop is underneath.
INSERT INTO public.orders (tenant_id, order_id) VALUES
  ('20000000-0000-4000-8000-0000000000a1', 'QP1'),
  ('20000000-0000-4000-8000-0000000000a2', 'RP1'),
  ('20000000-0000-4000-8000-0000000000a3', 'SP1'),
  ('20000000-0000-4000-8000-0000000000a4', 'XP1');
SELECT pg_temp.check(pg_temp.phase('QP1') = 'trial', 'a paused trial''s order is stamped trial');
SELECT pg_temp.check(pg_temp.phase('RP1') = 'trial_locked', 'a paused locked trial''s order is stamped trial_locked');
SELECT pg_temp.check(pg_temp.phase('SP1') = 'unpaid_locked', 'a paused unpaid shop''s order is stamped unpaid_locked');
SELECT pg_temp.check(pg_temp.phase('XP1') IS NULL, 'an old pause''s order has no phase, as before');

-- An order with no phase (every order before the stamp existed) is still
-- free while its shop is a paused trial: the fee reads the shop underneath.
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_billing_phase;
INSERT INTO public.orders (tenant_id, order_id) VALUES ('20000000-0000-4000-8000-0000000000a1', 'QP0');
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_billing_phase;
SELECT pg_temp.check(pg_temp.phase('QP0') IS NULL, 'the old order has no phase');

UPDATE public.orders SET status = 'delivered' WHERE order_id IN ('QP0', 'QP1', 'RP1', 'XP1');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-0000000000a1') = 20000,
                     'a paused trial pays nothing for its delivered orders (got ' || pg_temp.balance('20000000-0000-4000-8000-0000000000a1') || ')');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-0000000000a2') = 0,
                     'a paused locked trial pays nothing for its delivered lock orders');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-0000000000a4') = 19945,
                     'an old pause pays the fee, as it did before');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.wallet_transactions
               WHERE tenant_id IN ('20000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-0000000000a2')),
  'no ledger row for a paused trial''s orders');

-- Lifting the pause changes nothing in what was charged or stamped.
UPDATE public.tenants SET status = 'trial', restrictions = '{}' WHERE id = '20000000-0000-4000-8000-0000000000a1';
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a1') IS NULL
                     AND pg_temp.balance('20000000-0000-4000-8000-0000000000a1') = 20000,
                     'after the pause the trial is the same trial');

-- 20. A paused shop keeps its lock until it really pays, and a pause with an
--     end date ends on that date (20261117134448). The rule stays: no charge
--     while paused, the month is charged once the pause lifts.
--     a2: the paused ended trial from 19.  a3: the paused unpaid paying shop
--     from 19.  a5: paused with no end date.  a6: an end date that does not
--     parse.
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000a3', 1000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'p-1');
SELECT pg_temp.check(pg_temp.balance('20000000-0000-4000-8000-0000000000a3') = 1000, 'a credit while paused stays in the wallet');
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a3') = 'unpaid', 'a credit while paused keeps the unpaid lock');
SELECT pg_temp.check(pg_temp.sub_status('20000000-0000-4000-8000-0000000000a3') = 'past_due', 'and its month stays past_due');

SELECT pg_temp.check(
  public.settle_billing_lock('20000000-0000-4000-8000-0000000000a2', true)->>'outcome' = 'on_hold'
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000a2') = 'past_due'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000a2') = 'trial_ended'
  AND pg_temp.shop_status('20000000-0000-4000-8000-0000000000a2') = 'limited',
  'settling a paused locked trial changes nothing');

-- Unlock free refuses a paused shop and writes nothing.
SELECT pg_temp.check(
  public.admin_force_unlock('20000000-0000-4000-8000-0000000000a3', 7, 'merchant asked for time', '20000000-0000-4000-8000-0000000000ff')->>'error' = 'paused',
  'Unlock free refuses a paused shop');
SELECT pg_temp.check(
  pg_temp.shop_status('20000000-0000-4000-8000-0000000000a3') = 'limited'
  AND (SELECT restrictions->>'status_before' = 'active' FROM public.tenants WHERE id = '20000000-0000-4000-8000-0000000000a3')
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000a3') = 'past_due'
  AND NOT EXISTS (SELECT 1 FROM public.admin_activity_logs
                   WHERE tenant_id = '20000000-0000-4000-8000-0000000000a3' AND action = 'force_unlock'),
  'the refused unlock left the pause, the month and the log as they were');

-- The hourly job lifts only pauses whose end date has passed.
UPDATE public.tenants SET restrictions = restrictions || jsonb_build_object('paused_until', now() - interval '1 hour')
 WHERE id = '20000000-0000-4000-8000-0000000000a3';
UPDATE public.tenants SET restrictions = restrictions || jsonb_build_object('paused_until', now() + interval '1 day')
 WHERE id = '20000000-0000-4000-8000-0000000000a2';
INSERT INTO public.tenants (id, plan, status, trial_ends_at, restrictions) VALUES
  ('20000000-0000-4000-8000-0000000000a5', 'starter', 'limited', NULL, '{"new_orders": true, "status_before": "active"}'),
  ('20000000-0000-4000-8000-0000000000a6', 'starter', 'limited', NULL, '{"new_orders": true, "status_before": "active", "paused_until": "soon"}');

SELECT pg_temp.check(public.lift_ended_pauses() = 1, 'one pause had ended');
SELECT pg_temp.check(
  pg_temp.shop_status('20000000-0000-4000-8000-0000000000a3') = 'active'
  AND (SELECT restrictions = '{}'::jsonb FROM public.tenants WHERE id = '20000000-0000-4000-8000-0000000000a3'),
  'the ended pause gave the shop back its status and dropped its blocks');
SELECT pg_temp.check(
  (SELECT count(*) = 1 AND bool_and(admin_label = 'system' AND admin_user_id IS NULL
                                    AND details->>'status' = 'active' AND details->>'ended' = 'true')
     FROM public.admin_activity_logs
    WHERE tenant_id = '20000000-0000-4000-8000-0000000000a3' AND action = 'unpause_tenant'),
  'one system log row says the pause ended');
SELECT pg_temp.check(
  pg_temp.shop_status('20000000-0000-4000-8000-0000000000a2') = 'limited'
  AND pg_temp.shop_status('20000000-0000-4000-8000-0000000000a5') = 'limited'
  AND pg_temp.shop_status('20000000-0000-4000-8000-0000000000a6') = 'limited',
  'a running pause, a pause with no end date and an end date that does not parse all stay');
SELECT pg_temp.check(public.lift_ended_pauses() = 0
  AND (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'unpause_tenant') = 1,
  'a second run lifts nothing and logs nothing');

-- Back from the pause, the unpaid month is due again: still locked until the
-- wallet covers it, then charged once.
SELECT pg_temp.check(pg_temp.lock('20000000-0000-4000-8000-0000000000a3') = 'unpaid', 'back from the pause, still locked');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000a3', 8000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'p-2');
SELECT pg_temp.check(
  pg_temp.lock('20000000-0000-4000-8000-0000000000a3') IS NULL
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000a3') = 0
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000a3') = 'active',
  'the covering credit pays the 9,000 month and unlocks');

-- 21. A pause that lifts settles the lock at once, and the hourly check after
--     it finds nothing to charge (round 12, should-fix 1). One shop that fails
--     keeps its pause; the others are still lifted.
--     b1: paying shop, month unpaid, paused, the month credited while paused,
--     pause ended.  b2: the same, but its settle fails.  b3: paused ended
--     trial with the month in the wallet, pause still running (staff lift it).
INSERT INTO public.tenants (id, plan, status, trial_ends_at, restrictions) VALUES
  ('20000000-0000-4000-8000-0000000000b1', 'starter', 'limited', now() - interval '40 days',
   jsonb_build_object('new_orders', true, 'status_before', 'active', 'paused_until', now() - interval '1 hour')),
  ('20000000-0000-4000-8000-0000000000b2', 'starter', 'limited', now() - interval '40 days',
   jsonb_build_object('new_orders', true, 'status_before', 'active', 'paused_until', now() - interval '1 hour')),
  ('20000000-0000-4000-8000-0000000000b3', 'starter', 'limited', now() - interval '2 days',
   jsonb_build_object('new_orders', true, 'status_before', 'trial', 'paused_until', now() + interval '1 day'));
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-0000000000b1', 0),
  ('20000000-0000-4000-8000-0000000000b2', 0),
  ('20000000-0000-4000-8000-0000000000b3', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-0000000000b1', 'starter', 'past_due', now() - interval '32 days', now() - interval '2 days', now() - interval '40 days'),
  ('20000000-0000-4000-8000-0000000000b2', 'starter', 'past_due', now() - interval '32 days', now() - interval '2 days', now() - interval '40 days');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000b1', 9000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'b-1');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000b2', 9000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'b-2');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000b3', 9000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'b-3');
SELECT pg_temp.check(
  pg_temp.lock('20000000-0000-4000-8000-0000000000b1') = 'unpaid'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000b3') = 'trial_ended'
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b1') = 9000
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b3') = 9000,
  'while paused the month sits in the wallet and the lock stays');

CREATE FUNCTION pg_temp.debits(p_tenant text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.wallet_transactions WHERE tenant_id = p_tenant::uuid AND amount_iqd < 0;
$$;

-- b2's settle fails: its month cannot be written.
CREATE FUNCTION public.tt_refuse_b2() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'b2 refuses';
END $$;
CREATE TRIGGER tt_refuse_b2 BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW WHEN (NEW.tenant_id = '20000000-0000-4000-8000-0000000000b2')
  EXECUTE FUNCTION public.tt_refuse_b2();

SELECT pg_temp.check(public.lift_ended_pauses() = 1, 'the :21 run lifts b1 and not b2');
SELECT pg_temp.check(
  pg_temp.shop_status('20000000-0000-4000-8000-0000000000b1') = 'active'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000b1') IS NULL
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000b1') = 'active'
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b1') = 0
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000b1') = 1,
  'b1 is charged its month once as the pause lifts, and unlocked');
SELECT pg_temp.check(
  (SELECT count(*) = 1 AND bool_and(details->>'status' = 'active' AND details->>'ended' = 'true')
     FROM public.admin_activity_logs
    WHERE tenant_id = '20000000-0000-4000-8000-0000000000b1' AND action = 'unpause_tenant'),
  'one system log row for b1');
SELECT pg_temp.check(
  pg_temp.shop_status('20000000-0000-4000-8000-0000000000b2') = 'limited'
  AND (SELECT restrictions->>'status_before' = 'active' AND restrictions ? 'paused_until'
         FROM public.tenants WHERE id = '20000000-0000-4000-8000-0000000000b2')
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000b2') = 'past_due'
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b2') = 9000
  AND NOT EXISTS (SELECT 1 FROM public.admin_activity_logs
                   WHERE tenant_id = '20000000-0000-4000-8000-0000000000b2' AND action = 'unpause_tenant'),
  'b2''s failed settle undid only b2''s lift: still paused, nothing charged, nothing logged');

-- The :17 lock check after it: nothing due for b1, and settling it again
-- charges nothing.
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.billing_lock_due() d WHERE d.tenant_id = '20000000-0000-4000-8000-0000000000b1'),
  'the :17 check does not list b1');
SELECT pg_temp.check(
  public.settle_billing_lock('20000000-0000-4000-8000-0000000000b1', true)->>'outcome' = 'not_locked'
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b1') = 0
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000b1') = 1,
  'settling b1 again charges nothing');

-- Once b2 can be written, the next run lifts and charges it.
DROP TRIGGER tt_refuse_b2 ON public.subscriptions;
SELECT pg_temp.check(public.lift_ended_pauses() = 1, 'the next run lifts b2');
SELECT pg_temp.check(
  pg_temp.shop_status('20000000-0000-4000-8000-0000000000b2') = 'active'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000b2') IS NULL
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b2') = 0
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000b2') = 1,
  'b2 is charged once and unlocked');

-- "Lift the pause now" on a paused ended trial: lifted, charged once, open.
SELECT pg_temp.check(
  (SELECT l.status::text FROM public.lift_pause_and_settle('20000000-0000-4000-8000-0000000000b3') l) = 'active'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000b3') IS NULL
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000b3') = 0
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000b3') = 1,
  'staff lift a paused ended trial: it pays its month from the wallet and opens');
SELECT pg_temp.check(
  (SELECT count(*) FROM public.lift_pause_and_settle('20000000-0000-4000-8000-0000000000b3')) = 0
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000b3') = 1,
  'a second press answers no row and charges nothing');

-- 12. The renewal date. The renewal job runs once a day (03:00 UTC), so a
--     month is renewed up to a day after it ends. c1 ended 18 hours ago and
--     c3 failed its renewal 10 hours ago (a short lock); c2 ended 2 days ago.
INSERT INTO public.tenants (id, plan, status) VALUES
  ('20000000-0000-4000-8000-0000000000c1', 'starter', 'active'),
  ('20000000-0000-4000-8000-0000000000c2', 'starter', 'active'),
  ('20000000-0000-4000-8000-0000000000c3', 'starter', 'active');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-0000000000c1', 9000),
  ('20000000-0000-4000-8000-0000000000c2', 9000),
  ('20000000-0000-4000-8000-0000000000c3', 9000);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-0000000000c1', 'starter', 'active',   now() - interval '30 days 18 hours', now() - interval '18 hours', now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000c2', 'starter', 'active',   now() - interval '32 days',          now() - interval '2 days',   now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000c3', 'starter', 'past_due', now() - interval '30 days 10 hours', now() - interval '10 hours', now() - interval '60 days');
CREATE TEMP TABLE ended AS
  SELECT tenant_id, id, current_period_end AS ended FROM public.subscriptions
   WHERE tenant_id IN ('20000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000c2', '20000000-0000-4000-8000-0000000000c3');

SELECT pg_temp.check(
  (SELECT (public.renew_subscription_core(id, ended))->>'outcome' FROM ended WHERE tenant_id = '20000000-0000-4000-8000-0000000000c1') = 'renewed'
  AND (SELECT (public.renew_subscription_core(id, ended))->>'outcome' FROM ended WHERE tenant_id = '20000000-0000-4000-8000-0000000000c2') = 'renewed'
  AND (public.settle_billing_lock('20000000-0000-4000-8000-0000000000c3', true))->>'outcome' = 'renewed',
  'the three months are paid');
SELECT pg_temp.check(
  (SELECT s.current_period_start = date_trunc('second', e.ended)
          AND s.current_period_end = date_trunc('second', e.ended) + interval '30 days'
     FROM public.subscriptions s JOIN ended e ON e.id = s.id
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000c1'),
  'renewed 18 hours late: the month carries on from where the last ended, 30 days, not 31');
SELECT pg_temp.check(
  (SELECT w.reference_id = 'subscription:' || e.id || ':' || to_char(s.current_period_start AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS')
     FROM public.subscriptions s JOIN ended e ON e.id = s.id
     JOIN public.wallet_transactions w ON w.tenant_id = s.tenant_id AND w.type = 'charge'
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000c1'),
  'the charge''s reference names the end the month carries on from');
SELECT pg_temp.check(
  (SELECT s.current_period_start = date_trunc('second', e.ended)
     FROM public.subscriptions s JOIN ended e ON e.id = s.id
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000c3'),
  'paid 10 hours into a lock: the month keeps its date');
SELECT pg_temp.check(
  (SELECT s.current_period_start > now() - interval '1 minute'
          AND s.current_period_end = s.current_period_start + interval '30 days'
     FROM public.subscriptions s
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000c2'),
  'renewed 2 days late: the month starts when it is paid');

-- 12b. The paying count reads the same month as the renewal (staff console
--      audit round 20, tests new 5). paid_plan_months rebuilds each month
--      from the ledger with renew_subscription_core's "less than a day"
--      rule; if one of the two windows changes alone, a month renewed late
--      is drawn with a gap and the Paying page drops the shop. c4 ended 25
--      hours ago: past the day, so its month starts when it is paid.
INSERT INTO public.tenants (id, plan, status) VALUES ('20000000-0000-4000-8000-0000000000c4', 'starter', 'active');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES ('20000000-0000-4000-8000-0000000000c4', 9000);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-0000000000c4', 'starter', 'active', now() - interval '31 days 1 hour', now() - interval '25 hours', now() - interval '60 days');
SELECT pg_temp.check(
  (SELECT (public.renew_subscription_core(s.id, s.current_period_end))->>'outcome' FROM public.subscriptions s
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000c4') = 'renewed',
  'the month 25 hours late is paid');
SELECT pg_temp.check(
  (SELECT s.current_period_start > now() - interval '1 minute' FROM public.subscriptions s
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000c4'),
  'renewed 25 hours late: the month starts when it is paid');
SELECT pg_temp.check(
  (SELECT count(*) = 4 AND bool_and(p.month_end = s.current_period_end AND p.paid_until = s.current_period_end)
     FROM public.paid_plan_months() p
     JOIN public.subscriptions s ON s.tenant_id = p.tenant_id
    WHERE p.tenant_id IN ('20000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000c2',
                          '20000000-0000-4000-8000-0000000000c3', '20000000-0000-4000-8000-0000000000c4')),
  'the paying count draws each renewed month where the renewal put it: 18 hours, 10 hours locked, 2 days and 25 hours late');

-- 22. Renewal off (staff console audit round 20, data new 1). A month that
--     ends with renewal off is not charged: past_due locks the shop like an
--     unpaid month. No job charges it: not a wallet credit, not the hourly
--     job. The shop paying from its lock screen turns renewal back on and
--     pays, with one log row by the shop; if it cannot pay, renewal stays
--     off. Staff turning renewal on lets money in pay it again. The demo
--     store renews at no charge whatever the switch says.
--     d1 has the month's money; d2 has none; d3 is the demo store.
INSERT INTO public.tenants (id, plan, status, is_demo) VALUES
  ('20000000-0000-4000-8000-0000000000d1', 'starter', 'active', false),
  ('20000000-0000-4000-8000-0000000000d2', 'starter', 'active', false),
  ('20000000-0000-4000-8000-0000000000d3', 'starter', 'active', true);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-0000000000d1', 50000),
  ('20000000-0000-4000-8000-0000000000d2', 0),
  ('20000000-0000-4000-8000-0000000000d3', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew, created_at) VALUES
  ('20000000-0000-4000-8000-0000000000d1', 'starter', 'active', now() - interval '30 days 1 hour', now() - interval '1 hour', false, now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000d2', 'starter', 'active', now() - interval '30 days 1 hour', now() - interval '1 hour', false, now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000d3', 'starter', 'active', now() - interval '30 days 1 hour', now() - interval '1 hour', false, now() - interval '60 days');
CREATE TEMP TABLE off_ended AS
  SELECT tenant_id, id, current_period_end AS ended FROM public.subscriptions
   WHERE tenant_id IN ('20000000-0000-4000-8000-0000000000d1', '20000000-0000-4000-8000-0000000000d2', '20000000-0000-4000-8000-0000000000d3');
CREATE FUNCTION pg_temp.renew_off(p_tenant text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.renew_subscription_core(id, ended) FROM off_ended WHERE tenant_id = p_tenant::uuid;
$$;
CREATE FUNCTION pg_temp.auto_renew(p_tenant text) RETURNS boolean LANGUAGE sql AS $$
  SELECT auto_renew FROM public.subscriptions WHERE tenant_id = p_tenant::uuid ORDER BY created_at DESC LIMIT 1;
$$;

-- The daily renewal: not charged, locked like an unpaid month.
SELECT pg_temp.check(
  (SELECT r->>'outcome' = 'not_renewed' AND r->>'plan' = 'starter'
     FROM pg_temp.renew_off('20000000-0000-4000-8000-0000000000d1') r),
  'renewal off: the renewal answers not_renewed');
SELECT pg_temp.check(
  pg_temp.debits('20000000-0000-4000-8000-0000000000d1') = 0
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000d1') = 50000,
  'renewal off: nothing is charged, though the wallet holds the month');
SELECT pg_temp.check(
  pg_temp.sub_status('20000000-0000-4000-8000-0000000000d1') = 'past_due'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000d1') = 'unpaid'
  AND pg_temp.shop_status('20000000-0000-4000-8000-0000000000d1') = 'active',
  'renewal off: the shop locks like an unpaid month, never suspended');
SELECT pg_temp.check(
  (pg_temp.renew_off('20000000-0000-4000-8000-0000000000d2'))->>'outcome' = 'not_renewed'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000d2') = 'unpaid',
  'renewal off with an empty wallet: the same lock');

-- No job charges it.
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.billing_lock_due()
               WHERE tenant_id IN ('20000000-0000-4000-8000-0000000000d1', '20000000-0000-4000-8000-0000000000d2')),
  'the hourly job leaves a shop with renewal off alone');
CREATE TEMP TABLE off_before AS
  SELECT updated_at FROM public.subscriptions WHERE tenant_id = '20000000-0000-4000-8000-0000000000d1';
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-0000000000d1', true))->>'outcome' = 'not_renewed'
  AND (public.settle_billing_lock('20000000-0000-4000-8000-0000000000d1', false))->>'outcome' = 'not_renewed'
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000d1') = 0
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000d1') = 'past_due',
  'settling the lock with renewal off charges nothing');
SELECT pg_temp.check(
  (SELECT s.updated_at = b.updated_at FROM public.subscriptions s, off_before b
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000d1'),
  'settling the lock with renewal off does not touch the month');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000d1', 9000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'off-1');
SELECT pg_temp.check(
  pg_temp.balance('20000000-0000-4000-8000-0000000000d1') = 59000
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000d1') = 0
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000d1') = 'unpaid',
  'money in does not buy a month staff stopped');
SELECT pg_temp.check(
  (SELECT (s->>'locked')::boolean AND s->>'reason' = 'unpaid' AND (s->>'renewal_off')::boolean
     FROM public.billing_lock_snapshot('20000000-0000-4000-8000-0000000000d1') s),
  'the snapshot says renewal is off, so money does not open the lock');

-- The shop pays from its lock screen: renewal back on, the month paid.
SELECT set_config('test.uid', '30000000-0000-4000-8000-0000000000d1', false);
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-0000000000d2', false);
SELECT pg_temp.check(
  (public.pay_billing_lock('20000000-0000-4000-8000-0000000000d2'))->>'outcome' = 'locked'
  AND pg_temp.auto_renew('20000000-0000-4000-8000-0000000000d2') = false
  AND pg_temp.logs('20000000-0000-4000-8000-0000000000d2', 'auto_renew_toggle') = 0
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000d2') = 'unpaid',
  'a shop that cannot pay keeps the lock, and renewal stays off');
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-0000000000d1', false);
SELECT pg_temp.check(
  (public.pay_billing_lock('20000000-0000-4000-8000-0000000000d1'))->>'outcome' = 'renewed',
  'the shop pays its month from the lock screen');
SELECT pg_temp.check(
  pg_temp.auto_renew('20000000-0000-4000-8000-0000000000d1')
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000d1') IS NULL
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000d1') = 'active'
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000d1') = 50000
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000d1') = 1,
  'paying turns renewal back on, charges the month once and opens the shop');
SELECT pg_temp.check(
  (public.billing_lock_snapshot('20000000-0000-4000-8000-0000000000d1'))->>'renewal_off' = 'false',
  'after paying, the snapshot says renewal is on');
SELECT pg_temp.check(
  (SELECT count(*) = 1
          AND bool_and(admin_user_id IS NULL AND actor_email IS NULL AND admin_label = 'The shop'
                       AND details->>'auto_renew' = 'true' AND details->>'source' = 'shop_paid'
                       AND details->>'reason' IS NOT NULL)
     FROM public.admin_activity_logs
    WHERE tenant_id = '20000000-0000-4000-8000-0000000000d1' AND action = 'auto_renew_toggle'),
  'one log row says the shop turned renewal back on by paying');
SELECT set_config('test.uid', '', false);
SELECT set_config('test.admin_of', '', false);

-- Staff turn renewal back on: money in pays the month again.
UPDATE public.subscriptions SET auto_renew = true WHERE tenant_id = '20000000-0000-4000-8000-0000000000d2';
SELECT pg_temp.check(
  (SELECT (s->>'locked')::boolean AND s->>'renewal_off' = 'false'
     FROM public.billing_lock_snapshot('20000000-0000-4000-8000-0000000000d2') s),
  'staff turned renewal on: the snapshot says money opens the lock again');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000d2', 9000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'off-2');
SELECT pg_temp.check(
  pg_temp.lock('20000000-0000-4000-8000-0000000000d2') IS NULL
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000d2') = 0
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000d2') = 1,
  'with renewal back on, a credit that covers the month pays it and unlocks');

-- The demo store: renewal off changes nothing, it renews at no charge.
SELECT pg_temp.check(
  (SELECT r->>'outcome' = 'renewed' AND (r->>'demo')::boolean AND (r->>'charged')::numeric = 0
     FROM pg_temp.renew_off('20000000-0000-4000-8000-0000000000d3') r)
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000d3') IS NULL,
  'the demo store renews at no charge even with renewal off');
SELECT pg_temp.check(
  (public.billing_lock_snapshot('20000000-0000-4000-8000-0000000000d3'))->>'renewal_off' = 'false',
  'the demo store''s snapshot never says renewal is off');

-- 22a. Renewal off at a trial's end (staff console audit round 21). Staff can
--      turn renewal off on a trial. When the trial ends, nothing is charged:
--      the subscription goes past_due and the shop keeps its trial lock
--      (trial_ended), never active, never suspended. The hourly job leaves
--      it, settling charges nothing, and money in does not pay it. The shop
--      paying from its lock screen turns renewal back on and pays its first
--      month. The demo store's ended trial stays on the hourly list: it
--      renews at no charge whatever the switch says.
--      e1 has the month's money; e2 is the demo store.
INSERT INTO public.tenants (id, plan, status, trial_ends_at, is_demo) VALUES
  ('20000000-0000-4000-8000-0000000000e1', 'starter', 'trial', now() - interval '1 hour', false),
  ('20000000-0000-4000-8000-0000000000e2', 'starter', 'trial', now() - interval '1 hour', true);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-0000000000e1', 50000),
  ('20000000-0000-4000-8000-0000000000e2', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew, created_at)
SELECT t.id, 'starter', 'trialing', t.trial_ends_at - interval '7 days', t.trial_ends_at, false, t.trial_ends_at - interval '7 days'
  FROM public.tenants t
 WHERE t.id IN ('20000000-0000-4000-8000-0000000000e1', '20000000-0000-4000-8000-0000000000e2');
-- The daily renewal of the shop's newest subscription, at the end it reads now.
CREATE FUNCTION pg_temp.renew_latest(p_tenant text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.renew_subscription_core(s.id, s.current_period_end)
    FROM public.subscriptions s WHERE s.tenant_id = p_tenant::uuid ORDER BY s.created_at DESC LIMIT 1;
$$;

SELECT pg_temp.check(
  pg_temp.lock('20000000-0000-4000-8000-0000000000e1') = 'trial_ended'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000e2') = 'trial_ended',
  'renewal off at a trial''s end: the ended trials are locked before the renewal runs');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.billing_lock_due() WHERE tenant_id = '20000000-0000-4000-8000-0000000000e1')
  AND EXISTS (SELECT 1 FROM public.billing_lock_due() WHERE tenant_id = '20000000-0000-4000-8000-0000000000e2'),
  'the hourly job leaves an ended trial with renewal off alone, but not the demo store''s');

-- The daily renewal: not charged, the trial lock stays.
SELECT pg_temp.check(
  (pg_temp.renew_latest('20000000-0000-4000-8000-0000000000e1'))->>'outcome' = 'not_renewed',
  'renewal off at a trial''s end: the renewal answers not_renewed');
SELECT pg_temp.check(
  pg_temp.debits('20000000-0000-4000-8000-0000000000e1') = 0
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000e1') = 50000
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000e1') = 'past_due'
  AND pg_temp.shop_status('20000000-0000-4000-8000-0000000000e1') = 'trial'
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000e1') = 'trial_ended',
  'renewal off at a trial''s end: nothing is charged, the trial stays locked, never active or suspended');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.billing_lock_due() WHERE tenant_id = '20000000-0000-4000-8000-0000000000e1'),
  'the hourly job still leaves it alone once the month is past_due, though the wallet holds it');
SELECT pg_temp.check(
  (public.settle_billing_lock('20000000-0000-4000-8000-0000000000e1', true))->>'outcome' = 'not_renewed'
  AND (public.settle_billing_lock('20000000-0000-4000-8000-0000000000e1', false))->>'outcome' = 'not_renewed'
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000e1') = 0
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000e1') = 'past_due',
  'settling an ended trial with renewal off charges nothing');
SELECT public.admin_topup_wallet('20000000-0000-4000-8000-0000000000e1', 9000, 'receipt', '20000000-0000-4000-8000-0000000000ff', 'manual', 'off-trial-1');
SELECT pg_temp.check(
  pg_temp.balance('20000000-0000-4000-8000-0000000000e1') = 59000
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000e1') = 0
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000e1') = 'trial_ended',
  'money in does not buy a first month staff stopped');
SELECT pg_temp.check(
  (SELECT (s->>'locked')::boolean AND s->>'reason' = 'trial_ended' AND (s->>'renewal_off')::boolean
     FROM public.billing_lock_snapshot('20000000-0000-4000-8000-0000000000e1') s),
  'the snapshot says the trial ended and renewal is off');

-- The shop pays from its lock screen: renewal back on, the first month paid
-- from the trial's end (less than a day ago).
SELECT set_config('test.uid', '30000000-0000-4000-8000-0000000000e1', false);
SELECT set_config('test.admin_of', '20000000-0000-4000-8000-0000000000e1', false);
SELECT pg_temp.check(
  (public.pay_billing_lock('20000000-0000-4000-8000-0000000000e1'))->>'outcome' = 'renewed',
  'the shop pays its first month from the lock screen');
SELECT pg_temp.check(
  pg_temp.auto_renew('20000000-0000-4000-8000-0000000000e1')
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000e1') IS NULL
  AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000e1') = 'active'
  AND pg_temp.shop_status('20000000-0000-4000-8000-0000000000e1') = 'active'
  AND pg_temp.balance('20000000-0000-4000-8000-0000000000e1') = 50000
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000e1') = 1
  AND pg_temp.logs('20000000-0000-4000-8000-0000000000e1', 'auto_renew_toggle') = 1,
  'paying turns renewal back on, charges the first month once and opens the shop as paying');
SELECT pg_temp.check(
  (SELECT s.current_period_start = date_trunc('second', t.trial_ends_at)
     FROM public.subscriptions s JOIN public.tenants t ON t.id = s.tenant_id
    WHERE s.tenant_id = '20000000-0000-4000-8000-0000000000e1'),
  'the first month runs from the trial''s end');
SELECT set_config('test.uid', '', false);
SELECT set_config('test.admin_of', '', false);

-- The demo store: the hourly job renews its ended trial at no charge.
SELECT pg_temp.check(
  (SELECT r->>'outcome' = 'renewed' AND (r->>'demo')::boolean AND (r->>'charged')::numeric = 0
     FROM public.settle_billing_lock('20000000-0000-4000-8000-0000000000e2', false) r)
  AND pg_temp.lock('20000000-0000-4000-8000-0000000000e2') IS NULL
  AND pg_temp.debits('20000000-0000-4000-8000-0000000000e2') = 0,
  'the demo store''s ended trial renews at no charge with renewal off');

-- 22b. Paying from the lock screen against a second writer (staff console
--      audit round 21). The shop's press holds the shop's billing lock while
--      it pays; a second writer at the same moment cannot charge twice:
--        f1: staff turn renewal off. They wait, then win: the month the shop
--            paid stays paid, and renewal is off for the next one.
--        f2: the hourly job answers busy and changes nothing.
--        f3: a second press (another tab) waits, then finds the shop open.
--      Each shop has exactly one month in its wallet. Session A is the
--      shop's press; session B the second writer. The rows are committed so
--      both sessions see them; the database is thrown away.
INSERT INTO public.tenants (id, plan, status) VALUES
  ('20000000-0000-4000-8000-0000000000f1', 'starter', 'active'),
  ('20000000-0000-4000-8000-0000000000f2', 'starter', 'active'),
  ('20000000-0000-4000-8000-0000000000f3', 'starter', 'active'),
  ('20000000-0000-4000-8000-0000000000f4', 'starter', 'active');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('20000000-0000-4000-8000-0000000000f1', 9000),
  ('20000000-0000-4000-8000-0000000000f2', 9000),
  ('20000000-0000-4000-8000-0000000000f3', 9000),
  ('20000000-0000-4000-8000-0000000000f4', 0);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew, created_at) VALUES
  ('20000000-0000-4000-8000-0000000000f1', 'starter', 'past_due', now() - interval '30 days 1 hour', now() - interval '1 hour', false, now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000f2', 'starter', 'past_due', now() - interval '30 days 1 hour', now() - interval '1 hour', true, now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000f3', 'starter', 'past_due', now() - interval '30 days 1 hour', now() - interval '1 hour', false, now() - interval '60 days'),
  ('20000000-0000-4000-8000-0000000000f4', 'starter', 'past_due', now() - interval '30 days 1 hour', now() - interval '1 hour', true, now() - interval '60 days');
-- Session B waits on session A: it holds a lock it has not been granted.
CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE _tries integer := 0;
BEGIN
  WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = p_pid AND NOT granted) LOOP
    _tries := _tries + 1;
    IF _tries > 200 THEN RAISE EXCEPTION 'FAIL %: session B never waited on session A', p_label; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END $$;

CREATE EXTENSION IF NOT EXISTS dblink;

DO $$
DECLARE
    _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
        current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
    _pay constant text := 'SELECT public.pay_billing_lock(%L)::text';
    _b_pid integer;
    _a jsonb;
    _b jsonb;
BEGIN
    PERFORM dblink_connect('a', _conn);
    PERFORM dblink_connect('b', _conn);
    SELECT pid INTO _b_pid FROM dblink('b', 'SELECT pg_backend_pid()') AS t(pid integer);
    PERFORM dblink_exec('a', 'SET test.uid = ''30000000-0000-4000-8000-0000000000f0''');

    -- f1: staff turn renewal off while the shop pays.
    PERFORM dblink_exec('a', 'SET test.admin_of = ''20000000-0000-4000-8000-0000000000f1''');
    PERFORM dblink_exec('a', 'BEGIN');
    SELECT r::jsonb INTO _a FROM dblink('a', format(_pay, '20000000-0000-4000-8000-0000000000f1')) AS t(r text);
    PERFORM dblink_send_query('b', 'SELECT public.admin_update_shop(_tenant_id => ''20000000-0000-4000-8000-0000000000f1'', '
        '_auto_renew => false, _admin_user_id => ''20000000-0000-4000-8000-0000000000ff'', '
        '_reason => ''Owner asked to stop renewing'')::text');
    PERFORM pg_temp.wait_for(_b_pid, 'staff switch');
    PERFORM dblink_exec('a', 'COMMIT');
    SELECT r::jsonb INTO _b FROM dblink_get_result('b') AS t(r text);
    PERFORM * FROM dblink_get_result('b') AS t(r text);
    PERFORM pg_temp.check(_a->>'outcome' = 'renewed', 'two writers, f1: the shop''s press pays the month');
    PERFORM pg_temp.check((_b->>'success')::boolean AND _b->'changed' ? 'auto_renew_toggle',
        'two writers, f1: staff''s switch waits, then turns renewal off');
    PERFORM pg_temp.check(
        pg_temp.debits('20000000-0000-4000-8000-0000000000f1') = 1
        AND pg_temp.balance('20000000-0000-4000-8000-0000000000f1') = 0
        AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000f1') = 'active'
        AND pg_temp.lock('20000000-0000-4000-8000-0000000000f1') IS NULL
        AND NOT pg_temp.auto_renew('20000000-0000-4000-8000-0000000000f1'),
        'two writers, f1: one charge, the shop open for the month it paid, and staff''s switch stands');
    PERFORM pg_temp.check(
        (SELECT count(*) FILTER (WHERE admin_label = 'The shop' AND details->>'auto_renew' = 'true' AND details->>'source' = 'shop_paid') = 1
            AND count(*) FILTER (WHERE actor_email = 'staff@example.test' AND details->>'auto_renew' = 'false') = 1
            AND count(*) = 2
           FROM public.admin_activity_logs
          WHERE tenant_id = '20000000-0000-4000-8000-0000000000f1' AND action = 'auto_renew_toggle'),
        'two writers, f1: the log says the shop turned renewal on by paying, then staff turned it off');

    -- f2: the hourly job while the shop pays. It must not wait: if it did,
    -- B would wait on A here, and lock_timeout ends that wait with an error.
    PERFORM dblink_exec('a', 'SET test.admin_of = ''20000000-0000-4000-8000-0000000000f2''');
    PERFORM dblink_exec('b', 'SET lock_timeout = ''5s''');
    PERFORM dblink_exec('a', 'BEGIN');
    SELECT r::jsonb INTO _a FROM dblink('a', format(_pay, '20000000-0000-4000-8000-0000000000f2')) AS t(r text);
    SELECT r::jsonb INTO _b FROM dblink('b',
        'SELECT public.settle_billing_lock(''20000000-0000-4000-8000-0000000000f2'', false)::text') AS t(r text);
    PERFORM dblink_exec('a', 'COMMIT');
    PERFORM dblink_exec('b', 'RESET lock_timeout');
    PERFORM pg_temp.check(_a->>'outcome' = 'renewed', 'two writers, f2: the shop''s press pays the month');
    PERFORM pg_temp.check(_b->>'outcome' = 'busy', 'two writers, f2: the hourly job answers busy and does not wait');
    PERFORM pg_temp.check(
        (public.settle_billing_lock('20000000-0000-4000-8000-0000000000f2', false))->>'outcome' = 'not_locked'
        AND pg_temp.debits('20000000-0000-4000-8000-0000000000f2') = 1
        AND pg_temp.balance('20000000-0000-4000-8000-0000000000f2') = 0
        AND pg_temp.lock('20000000-0000-4000-8000-0000000000f2') IS NULL,
        'two writers, f2: one charge; the next hourly run finds the shop open');

    -- f3: a second press while the first one pays.
    PERFORM dblink_exec('a', 'SET test.admin_of = ''20000000-0000-4000-8000-0000000000f3''');
    PERFORM dblink_exec('b', 'SET test.uid = ''30000000-0000-4000-8000-0000000000f0''');
    PERFORM dblink_exec('b', 'SET test.admin_of = ''20000000-0000-4000-8000-0000000000f3''');
    PERFORM dblink_exec('a', 'BEGIN');
    SELECT r::jsonb INTO _a FROM dblink('a', format(_pay, '20000000-0000-4000-8000-0000000000f3')) AS t(r text);
    PERFORM dblink_send_query('b', format(_pay, '20000000-0000-4000-8000-0000000000f3'));
    PERFORM pg_temp.wait_for(_b_pid, 'second press');
    PERFORM dblink_exec('a', 'COMMIT');
    SELECT r::jsonb INTO _b FROM dblink_get_result('b') AS t(r text);
    PERFORM * FROM dblink_get_result('b') AS t(r text);
    PERFORM pg_temp.check(_a->>'outcome' = 'renewed', 'two writers, f3: the first press pays the month');
    PERFORM pg_temp.check(_b->>'outcome' = 'not_locked', 'two writers, f3: the second press waits, then finds the shop open');
    PERFORM pg_temp.check(
        pg_temp.debits('20000000-0000-4000-8000-0000000000f3') = 1
        AND pg_temp.balance('20000000-0000-4000-8000-0000000000f3') = 0
        AND pg_temp.auto_renew('20000000-0000-4000-8000-0000000000f3')
        AND pg_temp.logs('20000000-0000-4000-8000-0000000000f3', 'auto_renew_toggle') = 1,
        'two writers, f3: one charge and one log row');

    -- f4: money comes in while an order of the shop is being saved. Every
    -- INSERT that points at the shop holds this lock on its row until it ends.
    PERFORM dblink_exec('a', 'BEGIN');
    PERFORM * FROM dblink('a', 'SELECT 1 FROM public.tenants WHERE id = ''20000000-0000-4000-8000-0000000000f4'' FOR KEY SHARE') AS t(x integer);
    PERFORM dblink_exec('b', 'SET lock_timeout = ''5s''');
    PERFORM dblink_exec('b', 'WITH paid AS (UPDATE public.wallet SET balance_iqd = 9000 WHERE tenant_id = ''20000000-0000-4000-8000-0000000000f4'' RETURNING tenant_id) '
        'INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd) SELECT tenant_id, ''topup'', 9000, 9000 FROM paid');
    PERFORM pg_temp.check(
        pg_temp.lock('20000000-0000-4000-8000-0000000000f4') IS NULL
        AND pg_temp.debits('20000000-0000-4000-8000-0000000000f4') = 1
        AND pg_temp.balance('20000000-0000-4000-8000-0000000000f4') = 0
        AND pg_temp.sub_status('20000000-0000-4000-8000-0000000000f4') = 'active',
        'two writers, f4: the money pays the month at once, without waiting for the order');
    PERFORM dblink_exec('a', 'COMMIT');

    PERFORM dblink_disconnect('a');
    PERFORM dblink_disconnect('b');
END $$;

-- Only the service role is granted settle_billing_lock, so it is also run
-- with that role's own rights, not the database owner's.
DO $$
DECLARE
    _r jsonb;
BEGIN
    SET LOCAL ROLE service_role;
    IF current_user <> 'service_role' THEN
        RAISE EXCEPTION 'not running as service_role';
    END IF;
    _r := public.settle_billing_lock('20000000-0000-4000-8000-0000000000f4', true);
    RESET ROLE;
    PERFORM pg_temp.check(_r->>'outcome' = 'not_locked', 'f4 as the service role: the paid shop reads as not locked');
END $$;

-- Security week B-01 (20261129213537): settle_billing_lock and
-- billing_lock_snapshot check their caller inside, whatever the grants say.
-- Our server passes; a member of the shop passes (pay_billing_lock and
-- billing_lock_status keep the merchant's JWT); anyone else is refused, and
-- so is a session with no JWT unless the database owner opened it.
SELECT pg_temp.check(public.is_internal_caller(), 'the service role is not internal');
SELECT set_config('test.role', 'authenticated', false);
SELECT set_config('test.member_of', '20000000-0000-4000-8000-00000000000b', false);
SELECT pg_temp.check(NOT public.is_internal_caller(), 'a merchant is internal');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.settle_billing_lock('20000000-0000-4000-8000-00000000000c', true)$$) = 'not allowed',
  'a merchant of another shop settled its lock');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.billing_lock_snapshot('20000000-0000-4000-8000-00000000000c')$$) = 'not allowed',
  'a merchant of another shop read its lock');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.settle_billing_lock('20000000-0000-4000-8000-00000000000b', false)$$) IS NULL,
  'a merchant could not settle its own shop''s lock');
SELECT pg_temp.check(public.billing_lock_snapshot('20000000-0000-4000-8000-00000000000b') ? 'locked',
  'a merchant could not read its own shop''s lock');
SELECT set_config('test.role', 'anon', false);
SELECT set_config('test.member_of', '', false);
SELECT pg_temp.check(pg_temp.raises($$SELECT public.billing_lock_snapshot('20000000-0000-4000-8000-00000000000b')$$) = 'not allowed',
  'anon read a shop''s lock');
SELECT set_config('test.role', '', false);

-- No JWT at all: internal only for the database owner (pg_cron runs as postgres).
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE current_setting('test.role', true) WHEN 'none' THEN NULL
                ELSE coalesce(nullif(current_setting('test.role', true), ''), 'service_role') END
$$;
SELECT set_config('test.role', 'none', false);
SELECT pg_temp.check(public.is_internal_caller(), 'a job with no JWT run by the owner is not internal');
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'b01_other_login') THEN CREATE ROLE b01_other_login NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA auth TO b01_other_login;
SET SESSION AUTHORIZATION b01_other_login;
SELECT set_config('tt.b01_other', public.is_internal_caller()::text, false);
RESET SESSION AUTHORIZATION;
SELECT pg_temp.check(current_setting('tt.b01_other') = 'false', 'another login with no JWT is internal');
SELECT set_config('test.role', '', false);

-- 20. Who does it comes from admin_users (security audit round 4, MD-01).
--     A free unlock and extending a trial are for super admins only (Ali,
--     16 Dec: only he gives trial days). No staff member, an unknown one, one removed
--     since (fd) and the wrong role are refused before anything is read or
--     written, and the log carries the email on file, never the one sent.
DO $$
DECLARE
  _t constant uuid := '20000000-0000-4000-8000-000000000015';
  _ff constant uuid := '20000000-0000-4000-8000-0000000000ff';
  _fe constant uuid := '20000000-0000-4000-8000-0000000000fe';
  _fd constant uuid := '20000000-0000-4000-8000-0000000000fd';
  _logs bigint;
  _r jsonb;
BEGIN
  SELECT count(*) INTO _logs FROM public.admin_activity_logs;

  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_extend_trial(%L, 3, %L)', _t, 'customer asked'))
    LIKE '%not an active staff member%', 'extend: no staff member is refused');
  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_extend_trial(%L, 3, %L, %L)', _t, 'customer asked', gen_random_uuid()))
    LIKE '%not an active staff member%', 'extend: an unknown staff member is refused');
  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_extend_trial(%L, 3, %L, %L)', _t, 'customer asked', _fd))
    LIKE '%not an active staff member%', 'extend: a staff member removed since is refused');
  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_force_unlock(%L, 30, %L)', _t, 'paid in cash'))
    LIKE '%not an active staff member%', 'unlock: no staff member is refused');
  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_force_unlock(%L, 30, %L, %L)', _t, 'paid in cash', gen_random_uuid()))
    LIKE '%not an active staff member%', 'unlock: an unknown staff member is refused');
  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_force_unlock(%L, 30, %L, %L)', _t, 'paid in cash', _fd))
    LIKE '%not an active staff member%', 'unlock: a staff member removed since is refused');
  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_force_unlock(%L, 30, %L, %L)', _t, 'paid in cash', _fe))
    LIKE '%not an active staff member%', 'unlock: support staff is refused, free paid days are for super admins');
  PERFORM pg_temp.check((SELECT count(*) FROM public.admin_activity_logs) = _logs, 'refused steps wrote no log');

  PERFORM pg_temp.check(pg_temp.raises(format('SELECT public.admin_extend_trial(%L, 3, %L, %L)', _t, 'customer asked', _fe))
    LIKE '%not an active staff member%', 'extend: support staff is refused, trial days are for super admins');
  PERFORM pg_temp.check((SELECT count(*) FROM public.admin_activity_logs) = _logs, 'refused extend wrote no log');

  _r := public.admin_extend_trial(_t, 1, 'customer asked', _ff, 'forged@example.test', 'single');
  PERFORM pg_temp.check((_r->>'success')::boolean, 'extend: a super admin may extend a trial');
  PERFORM pg_temp.check(
    (SELECT actor_email = 'staff@example.test' AND admin_user_id = _ff AND admin_label IS NULL
       FROM public.admin_activity_logs
      WHERE tenant_id = _t AND action = 'extend_trial' ORDER BY created_at DESC, id DESC LIMIT 1),
    'extend: the log has the email in admin_users, not the one sent');
END $$;

-- 23. With the admin app's own rights (build plan base rule): the database
--     role service_role can call the trial-days and lock-orders steps, and
--     support staff are still refused there (Ali, 16 Dec).
BEGIN;
SELECT set_config('test.role', 'service_role', true);
SET LOCAL ROLE service_role;
SELECT pg_temp.check(current_user = 'service_role', 'running as service_role');
SELECT pg_temp.check(
  (public.admin_extend_trial(gen_random_uuid(), 3, 'customer asked', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_found',
  'service_role: a super admin reaches the extend step');
SELECT pg_temp.check(
  (public.admin_add_lock_orders(gen_random_uuid(), 5, 'customer asked', '20000000-0000-4000-8000-0000000000ff'))->>'error' = 'not_found',
  'service_role: a super admin reaches the lock orders step');
SELECT pg_temp.check(pg_temp.raises($$SELECT public.admin_add_lock_orders(gen_random_uuid(), 5, 'customer asked', '20000000-0000-4000-8000-0000000000fe')$$)
  LIKE '%not an active staff member%', 'service_role: support staff cannot add lock orders');
-- The store's order step asks for a slot with these rights: a shop with no lock takes none.
SELECT pg_temp.check(public.take_lock_order_slot(gen_random_uuid()), 'service_role: no lock, no slot to take');
ROLLBACK;

-- 24. The shop reads the fee its orders really pay (money audit B14): the one
-- in force when its month started, not the list's after a price change.
SELECT set_config('test.role', '', false);
INSERT INTO public.tenants (id, plan, status) VALUES ('20000000-0000-4000-8000-000000390001', 'starter', 'active');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES ('20000000-0000-4000-8000-000000390001', 5000);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, created_at) VALUES
  ('20000000-0000-4000-8000-000000390001', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', now());
INSERT INTO public.plan_price_history (plan, base_price_iqd, order_price_iqd, valid_from) VALUES
  ('starter', 9000, 55, now() - interval '100 days'), ('starter', 9000, 70, now() - interval '1 day');
UPDATE public.plan_limits SET order_price_iqd = 70 WHERE plan = 'starter';
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false),
       set_config('test.member_of', '20000000-0000-4000-8000-000000390001', false),
       set_config('test.admin_of', '20000000-0000-4000-8000-000000390001', false);
SELECT pg_temp.check(
  (SELECT (s->>'order_fee_iqd')::numeric = 55 FROM public.billing_lock_status('20000000-0000-4000-8000-000000390001') s),
  'the lock status says this month''s order fee, 55, not the new 70');
