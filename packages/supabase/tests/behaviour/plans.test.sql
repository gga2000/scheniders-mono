-- Plans and pricing (Fermi B1, 20261116042723). Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Shops: T trial on Team (growth); P paid Start (starter), half its month left;
-- Q paid Start with almost nothing in the wallet; B paid Business
-- (professional); R paid Team whose month is over, a downgrade waiting.

\set ON_ERROR_STOP 1

CREATE TRIGGER trg_orders_charge_delivered
    AFTER INSERT OR UPDATE OF status ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.charge_delivered_order();

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- SQLSTATE and hint a statement raises, as 'PT402/BRANCH_LIMIT', or NULL.
CREATE FUNCTION pg_temp.raised(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _state text; _hint text;
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _state = RETURNED_SQLSTATE, _hint = PG_EXCEPTION_HINT;
  RETURN _state || '/' || coalesce(_hint, '');
END $$;
-- Act as the admin of a shop.
CREATE FUNCTION pg_temp.as_admin(p_tenant text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.role', 'authenticated', false),
         set_config('test.uid', '90000000-0000-4000-8000-000000000001', false),
         set_config('test.admin_of', p_tenant, false),
         set_config('test.member_of', p_tenant, false);
$$;
CREATE FUNCTION pg_temp.balance(p_tenant text) RETURNS numeric LANGUAGE sql AS $$
  SELECT balance_iqd FROM public.wallet WHERE tenant_id = p_tenant::uuid;
$$;
CREATE FUNCTION pg_temp.plan_of(p_tenant text) RETURNS text LANGUAGE sql AS $$
  SELECT plan::text FROM public.tenants WHERE id = p_tenant::uuid;
$$;
CREATE FUNCTION pg_temp.pending_of(p_tenant text) RETURNS text LANGUAGE sql AS $$
  SELECT pending_plan::text FROM public.subscriptions WHERE tenant_id = p_tenant::uuid;
$$;

-- 1. The plans after the change.
SELECT pg_temp.check((SELECT base_price_iqd = 9000 AND order_price_iqd = 55 AND max_team_members = 2 AND self_serve
                        AND extra_member_price_iqd IS NULL AND pos_branch_price_iqd IS NULL
                        FROM public.plan_limits WHERE plan = 'starter'), 'Start: 9,000 + 55, 2 members, no add-ons');
SELECT pg_temp.check((SELECT base_price_iqd = 25000 AND order_price_iqd = 55 AND max_team_members = 6 AND self_serve AND recommended
                        AND extra_member_price_iqd = 5000 AND pos_branch_price_iqd = 15000 AND pos_branches_included = 0
                        FROM public.plan_limits WHERE plan = 'growth'), 'Team: 25,000 + 55, 6 members, the highlighted plan');
SELECT pg_temp.check((SELECT base_price_iqd = 89000 AND order_price_iqd = 40 AND max_team_members = 20 AND self_serve AND NOT recommended
                        AND max_stores = 3 AND pos_branches_included = 1 AND extra_brand_price_iqd = 15000
                        FROM public.plan_limits WHERE plan = 'professional'), 'Business: 89,000 + 40, 20 members, 1 branch, 3 stores');
SELECT pg_temp.check((SELECT bool_and(NOT self_serve) FROM public.plan_limits WHERE plan IN ('enterprise', 'internal')),
                     'Custom and internal are never offered to merchants');
SELECT pg_temp.check((SELECT bool_and(max_orders_per_month = -1 AND trial_order_cap = 0 AND overage_price_iqd = 0) FROM public.plan_limits),
                     'no plan caps orders, in the trial or after');

INSERT INTO auth.users (id) VALUES ('90000000-0000-4000-8000-000000000001');
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('a0000000-0000-4000-8000-00000000000a', 'growth', 'trial', now() + interval '5 days'),
  ('a0000000-0000-4000-8000-00000000000b', 'starter', 'active', NULL),
  ('a0000000-0000-4000-8000-00000000000c', 'starter', 'active', NULL),
  ('a0000000-0000-4000-8000-00000000000d', 'professional', 'active', NULL),
  ('a0000000-0000-4000-8000-00000000000e', 'growth', 'active', NULL),
  ('a0000000-0000-4000-8000-00000000000f', 'internal', 'active', NULL);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan) VALUES
  ('a0000000-0000-4000-8000-00000000000a', 'growth', 'trialing', now() - interval '2 days', now() + interval '5 days', NULL),
  ('a0000000-0000-4000-8000-00000000000b', 'starter', 'active', now() - interval '15 days', now() + interval '15 days', NULL),
  ('a0000000-0000-4000-8000-00000000000c', 'starter', 'active', now() - interval '15 days', now() + interval '15 days', NULL),
  ('a0000000-0000-4000-8000-00000000000d', 'professional', 'active', now() - interval '15 days', now() + interval '15 days', NULL),
  ('a0000000-0000-4000-8000-00000000000e', 'growth', 'active', now() - interval '31 days', now() - interval '1 day', 'starter'),
  ('a0000000-0000-4000-8000-00000000000f', 'internal', 'active', now() - interval '1 day', now() + interval '29 days', NULL);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('a0000000-0000-4000-8000-00000000000a', 0),
  ('a0000000-0000-4000-8000-00000000000b', 20000),
  ('a0000000-0000-4000-8000-00000000000c', 1000),
  ('a0000000-0000-4000-8000-00000000000d', 100000),
  ('a0000000-0000-4000-8000-00000000000e', 100000),
  ('a0000000-0000-4000-8000-00000000000f', 0);

-- 2. Only the shop's admin changes its plan.
SELECT set_config('test.role', 'authenticated', false), set_config('test.uid', '90000000-0000-4000-8000-000000000001', false),
       set_config('test.admin_of', '', false);
SELECT pg_temp.check(pg_temp.raised($$SELECT public.change_plan('a0000000-0000-4000-8000-00000000000b', 'growth', true)$$) LIKE '42501/%',
                     'a member who is not the admin cannot change the plan');
SELECT pg_temp.check(pg_temp.raised($$SELECT public.set_addon_quantity('a0000000-0000-4000-8000-00000000000b', 'extra_member', 1, true)$$) LIKE '42501/%',
                     'a member who is not the admin cannot buy add-ons');

-- 3. In the trial the choice is the plan the first payment buys; nothing is charged.
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT r->>'kind' = 'pick' AND (r->>'charge_now_iqd')::numeric = 0 AND (r->>'monthly_iqd')::numeric = 9000
                        FROM public.change_plan('a0000000-0000-4000-8000-00000000000a', 'starter', false) r),
                     'trial quote: Start, 9,000 a month, nothing now');
SELECT pg_temp.check(pg_temp.pending_of('a0000000-0000-4000-8000-00000000000a') IS NULL, 'a quote changes nothing');
SELECT public.change_plan('a0000000-0000-4000-8000-00000000000a', 'starter', true);
SELECT pg_temp.check(pg_temp.pending_of('a0000000-0000-4000-8000-00000000000a') = 'starter'
                     AND pg_temp.plan_of('a0000000-0000-4000-8000-00000000000a') = 'growth',
                     'the trial stays on Team; Start waits for the payment');
SELECT pg_temp.check(public.team_seat_limit('a0000000-0000-4000-8000-00000000000a') = 2,
                     'with Start waiting, the team cannot grow past Start');
SELECT public.change_plan('a0000000-0000-4000-8000-00000000000a', 'growth', true);
SELECT pg_temp.check(pg_temp.pending_of('a0000000-0000-4000-8000-00000000000a') IS NULL
                     AND public.team_seat_limit('a0000000-0000-4000-8000-00000000000a') = 6,
                     'picking Team again clears the waiting plan');

-- 4. A plan the team does not fit is refused.
INSERT INTO public.user_profiles (id, email) VALUES
  ('91000000-0000-4000-8000-000000000001', 'a@example.test'),
  ('91000000-0000-4000-8000-000000000002', 'b@example.test'),
  ('91000000-0000-4000-8000-000000000003', 'c@example.test');
INSERT INTO public.tenant_members (tenant_id, user_id) VALUES
  ('a0000000-0000-4000-8000-00000000000a', '91000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-00000000000a', '91000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-00000000000a', '91000000-0000-4000-8000-000000000003');
SELECT pg_temp.check((SELECT r->>'error' = 'too_many_members' AND (r->>'seats_used')::int = 3 AND (r->>'seat_limit')::int = 2
                        FROM public.change_plan('a0000000-0000-4000-8000-00000000000a', 'starter', true) r),
                     '3 members do not fit Start: refused with the numbers');
SELECT pg_temp.check(pg_temp.pending_of('a0000000-0000-4000-8000-00000000000a') IS NULL, 'the refused change wrote nothing');

-- 5. Custom and internal are not for sale; an internal shop has no plan to change.
SELECT pg_temp.check((SELECT r->>'error' FROM public.change_plan('a0000000-0000-4000-8000-00000000000a', 'enterprise', true) r) = 'not_offered',
                     'Custom is not self-serve');
SELECT pg_temp.check((SELECT r->>'error' FROM public.change_plan('a0000000-0000-4000-8000-00000000000a', 'internal', true) r) = 'not_offered',
                     'internal is not self-serve');
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000f');
SELECT pg_temp.check((SELECT r->>'error' FROM public.change_plan('a0000000-0000-4000-8000-00000000000f', 'growth', true) r) = 'exempt',
                     'the internal shop keeps its plan');

-- 6. Upgrade in a paid month: now, the difference for the half month left.
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000b');
SELECT pg_temp.check((SELECT r->>'kind' = 'upgrade' AND (r->>'charge_now_iqd')::numeric = 8000 AND (r->>'balance_ok')::boolean
                        FROM public.change_plan('a0000000-0000-4000-8000-00000000000b', 'growth', false) r),
                     'Start -> Team with half a month left: (25,000 - 9,000) / 2 = 8,000 now');
SELECT public.change_plan('a0000000-0000-4000-8000-00000000000b', 'growth', true);
SELECT pg_temp.check(pg_temp.plan_of('a0000000-0000-4000-8000-00000000000b') = 'growth'
                     AND (SELECT plan::text FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b') = 'growth',
                     'the upgrade is on now');
SELECT pg_temp.check(pg_temp.balance('a0000000-0000-4000-8000-00000000000b') = 12000, '8,000 taken from the wallet');
SELECT pg_temp.check((SELECT count(*) FROM public.wallet_transactions
                       WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b' AND type = 'charge'
                         AND reference_id LIKE 'plan_change:%' AND description = 'Plan upgrade to growth plan (rest of this month)') = 1,
                     'the upgrade charge is in the ledger once');
SELECT pg_temp.check((SELECT r->>'kind' FROM public.change_plan('a0000000-0000-4000-8000-00000000000b', 'growth', true) r) = 'keep'
                     AND pg_temp.balance('a0000000-0000-4000-8000-00000000000b') = 12000,
                     'pressing it twice charges once');

-- 7. Not enough in the wallet: refused, nothing changes.
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000c');
SELECT pg_temp.check((SELECT r->>'error' = 'insufficient_balance' AND (r->>'charge_now_iqd')::numeric = 8000
                        FROM public.change_plan('a0000000-0000-4000-8000-00000000000c', 'growth', true) r),
                     'an upgrade the wallet cannot pay is refused with the amount');
SELECT pg_temp.check(pg_temp.plan_of('a0000000-0000-4000-8000-00000000000c') = 'starter'
                     AND pg_temp.balance('a0000000-0000-4000-8000-00000000000c') = 1000, 'and changes nothing');

-- 8. Downgrade: from the next renewal; staying calls it off.
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000b');
SELECT pg_temp.check((SELECT r->>'kind' = 'downgrade' AND (r->>'charge_now_iqd')::numeric = 0
                             AND (r->>'effective_at')::timestamptz = (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b')
                        FROM public.change_plan('a0000000-0000-4000-8000-00000000000b', 'starter', true) r),
                     'Team -> Start waits for the renewal');
SELECT pg_temp.check(pg_temp.plan_of('a0000000-0000-4000-8000-00000000000b') = 'growth'
                     AND pg_temp.pending_of('a0000000-0000-4000-8000-00000000000b') = 'starter', 'still Team until then');
SELECT public.change_plan('a0000000-0000-4000-8000-00000000000b', 'growth', true);
SELECT pg_temp.check(pg_temp.pending_of('a0000000-0000-4000-8000-00000000000b') IS NULL, 'choosing Team again calls the downgrade off');

-- 9. The per-order fee follows the plan on the delivery day: Team 55, Business 40.
INSERT INTO public.orders (tenant_id, order_id, status) VALUES
  ('a0000000-0000-4000-8000-00000000000b', 'P1', 'delivered'),
  ('a0000000-0000-4000-8000-00000000000d', 'B1', 'delivered'),
  ('a0000000-0000-4000-8000-00000000000d', 'B2', 'cancelled');
SELECT pg_temp.check(pg_temp.balance('a0000000-0000-4000-8000-00000000000b') = 11945, 'Team delivered order: 55');
SELECT pg_temp.check(pg_temp.balance('a0000000-0000-4000-8000-00000000000d') = 99960, 'Business delivered order: 40, cancelled: 0');

-- 10. Add-ons: extra members on Team, charged for the half month left.
SELECT pg_temp.check((SELECT r->>'kind' = 'extra_member' AND (r->>'charge_now_iqd')::numeric = 5000 AND (r->>'monthly_iqd')::numeric = 35000
                        FROM public.set_addon_quantity('a0000000-0000-4000-8000-00000000000b', 'extra_member', 2, false) r),
                     '2 extra members: 5,000 now, 35,000 a month');
SELECT public.set_addon_quantity('a0000000-0000-4000-8000-00000000000b', 'extra_member', 2, true);
SELECT pg_temp.check(pg_temp.balance('a0000000-0000-4000-8000-00000000000b') = 6945, '5,000 taken');
SELECT pg_temp.check(public.team_seat_limit('a0000000-0000-4000-8000-00000000000b') = 8, 'Team 6 + 2 bought = 8 seats');
SELECT pg_temp.check(public.subscription_price_iqd('a0000000-0000-4000-8000-00000000000b', 'growth') = 35000
                     AND public.subscription_price_iqd('a0000000-0000-4000-8000-00000000000b', 'starter') = 9000,
                     'monthly price counts the add-ons the plan sells, and only those');
INSERT INTO public.user_profiles (id, email)
SELECT ('92000000-0000-4000-8000-00000000000' || g)::uuid, 'm' || g || '@example.test' FROM generate_series(1, 7) g;
INSERT INTO public.tenant_members (tenant_id, user_id)
SELECT 'a0000000-0000-4000-8000-00000000000b', ('92000000-0000-4000-8000-00000000000' || g)::uuid FROM generate_series(1, 7) g;
SELECT pg_temp.check((SELECT r->>'error' = 'in_use' AND (r->>'in_use')::int = 7 AND (r->>'limit')::int = 6
                        FROM public.set_addon_quantity('a0000000-0000-4000-8000-00000000000b', 'extra_member', 0, true) r),
                     'cannot give back a seat someone sits in');
SELECT pg_temp.check((SELECT r->>'error' = 'too_many_members' FROM public.change_plan('a0000000-0000-4000-8000-00000000000b', 'starter', true) r),
                     'a 7-person team cannot move to Start');
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000c');
SELECT pg_temp.check((SELECT r->>'error' FROM public.set_addon_quantity('a0000000-0000-4000-8000-00000000000c', 'extra_member', 1, true) r) = 'not_on_plan',
                     'Start sells no extra members');
SELECT pg_temp.check((SELECT r->>'error' FROM public.set_addon_quantity('a0000000-0000-4000-8000-00000000000c', 'extra_brand', 1, true) r) = 'not_offered',
                     'extra brands are not sold yet');

-- 11. POS branches: Business includes one; a second needs one bought.
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000d');
INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-00000000000d', 'Main');
SELECT pg_temp.check(pg_temp.raised($$INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-00000000000d', 'Second')$$) = 'PT402/BRANCH_LIMIT',
                     'a second branch needs a branch bought');
INSERT INTO public.shops (tenant_id, name, is_active) VALUES ('a0000000-0000-4000-8000-00000000000d', 'Closed', false);
SELECT pg_temp.check(pg_temp.raised($$UPDATE public.shops SET is_active = true WHERE name = 'Closed'$$) = 'PT402/BRANCH_LIMIT',
                     'switching a closed shop on counts too');
SELECT public.set_addon_quantity('a0000000-0000-4000-8000-00000000000d', 'pos_branch', 1, true);
SELECT pg_temp.check(pg_temp.balance('a0000000-0000-4000-8000-00000000000d') = 92460, 'a branch for half a month: 7,500');
SELECT pg_temp.check(pg_temp.raised($$UPDATE public.shops SET is_active = true WHERE name = 'Closed'$$) IS NULL,
                     'with a branch bought the shop opens');
SELECT pg_temp.check((SELECT r->>'error' FROM public.set_addon_quantity('a0000000-0000-4000-8000-00000000000d', 'pos_branch', 0, true) r) = 'in_use',
                     'cannot give back a branch that is open');
UPDATE public.shops SET is_active = false WHERE name = 'Closed';
SELECT pg_temp.check((SELECT (r->>'charged_iqd')::numeric = 0 FROM public.set_addon_quantity('a0000000-0000-4000-8000-00000000000d', 'pos_branch', 0, true) r),
                     'giving a branch back takes effect now, no refund');
SELECT pg_temp.check((SELECT r->>'error' FROM public.change_plan('a0000000-0000-4000-8000-00000000000d', 'starter', true) r) = 'too_many_branches',
                     'Start has no POS branch: an open shop blocks the move');

-- 12. Renewal: the waiting downgrade applies, add-ons Start does not sell are dropped.
INSERT INTO public.tenant_addons (tenant_id, kind, quantity) VALUES ('a0000000-0000-4000-8000-00000000000e', 'extra_member', 1);
SELECT pg_temp.check((SELECT r->>'outcome' = 'plan_changed' AND (r->>'charged')::numeric = 9000
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000e'),
                               (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000e')) r),
                     'renewal moves to Start and charges 9,000');
SELECT pg_temp.check(pg_temp.plan_of('a0000000-0000-4000-8000-00000000000e') = 'starter'
                     AND NOT EXISTS (SELECT 1 FROM public.tenant_addons WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000e'),
                     'the extra member Start does not sell is gone');

-- 13. Renewal on Team with add-ons charges them.
UPDATE public.subscriptions SET current_period_start = now() - interval '31 days', current_period_end = now() - interval '1 day'
 WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b';
SELECT pg_temp.check((SELECT (r->>'charged')::numeric = 35000
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b'),
                               (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b')) r)
                     IS NOT TRUE,
                     'Team + 2 members (35,000) is not paid from 6,945');
SELECT pg_temp.check((SELECT status::text FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000b') = 'past_due',
                     'so the shop is locked, not charged a part');

-- 14. The demo store (B13, 20261116114258): its month renews at no charge,
-- whatever the made-up wallet holds, and it is never locked.
INSERT INTO public.tenants (id, plan, status, trial_ends_at, is_demo) VALUES
  ('a0000000-0000-4000-8000-000000000010', 'growth', 'active', NULL, true),
  ('a0000000-0000-4000-8000-000000000011', 'growth', 'suspended', NULL, true);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan) VALUES
  ('a0000000-0000-4000-8000-000000000010', 'growth', 'active', now() - interval '31 days', now() - interval '1 day', 'professional'),
  ('a0000000-0000-4000-8000-000000000011', 'growth', 'active', now() - interval '31 days', now() - interval '1 day', NULL);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('a0000000-0000-4000-8000-000000000010', 1000),
  ('a0000000-0000-4000-8000-000000000011', 0);
INSERT INTO public.usage_tracking (tenant_id, year, month, orders_count, orders_charged, last_updated_at)
VALUES ('a0000000-0000-4000-8000-000000000010', extract(year FROM now() AT TIME ZONE 'UTC')::int,
        extract(month FROM now() AT TIME ZONE 'UTC')::int, 40, 40, now());
SELECT pg_temp.check((SELECT r->>'outcome' = 'plan_changed' AND r->>'plan' = 'professional'
                             AND (r->>'charged')::numeric = 0 AND (r->>'demo')::boolean
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000010'),
                               (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000010')) r),
                     'the demo store renews onto Business (89,000) at no charge from 1,000');
SELECT pg_temp.check((SELECT s.status::text = 'active' AND s.current_period_end > now() + interval '29 days'
                        FROM public.subscriptions s WHERE s.tenant_id = 'a0000000-0000-4000-8000-000000000010')
                     AND pg_temp.plan_of('a0000000-0000-4000-8000-000000000010') = 'professional',
                     'its next month starts: active, not past_due, so never locked');
SELECT pg_temp.check(pg_temp.balance('a0000000-0000-4000-8000-000000000010') = 1000
                     AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000010'),
                     'its wallet and ledger are untouched');
SELECT pg_temp.check((SELECT orders_count = 0 FROM public.usage_tracking WHERE tenant_id = 'a0000000-0000-4000-8000-000000000010'),
                     'its month of orders starts again, like any shop');
SELECT pg_temp.check((SELECT r->>'outcome' = 'already_processed'
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000010'),
                               now() - interval '1 day') r),
                     'a retry of the same month does nothing');
SELECT pg_temp.check((SELECT r->>'outcome' = 'on_hold' AND r ? 'demo' IS NOT TRUE
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011'),
                               (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011')) r)
                     AND (SELECT status::text FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000011') = 'active',
                     'a demo store on staff hold stays on hold, untouched');

-- 15. Every real plan change is on record with its day (20261117054950), for
-- the staff console's Plan Movements: the merchant's upgrade (6) and the
-- waiting plans the renewal applied (12, 14). A choice made in the trial (3),
-- a downgrade called off (8), a refusal (4, 7, 11) and a renewal that keeps
-- the plan (13) are not changes.
SELECT pg_temp.check((SELECT array_agg(right(tenant_id::text, 2) || ':' || from_plan || '>' || to_plan ORDER BY id)
                        FROM public.subscription_plan_changes)
                     = ARRAY['0b:starter>growth', '0e:growth>starter', '10:growth>professional'],
                     'three changes on record: the upgrade and two renewals onto a waiting plan');
SELECT pg_temp.check((SELECT bool_and(changed_at > now() - interval '1 minute') FROM public.subscription_plan_changes),
                     'each with its day');
SELECT pg_temp.check((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.subscription_plan_changes'::regclass)
                     AND NOT has_table_privilege('anon', 'public.subscription_plan_changes', 'SELECT')
                     AND NOT has_table_privilege('authenticated', 'public.subscription_plan_changes', 'SELECT')
                     AND has_table_privilege('service_role', 'public.subscription_plan_changes', 'SELECT'),
                     'only the staff console server reads the record');

-- 16. A trial's end applies the merchant's first choice; the record says it
-- came from the trial (20261117071812), so Plan Movements does not count it
-- as an upgrade or a downgrade. It is on record even when the first payment
-- fails and the shop is locked. The changes in 15 were not from a trial.
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT r->>'kind' = 'pick' FROM public.change_plan('a0000000-0000-4000-8000-00000000000a', 'professional', true) r),
                     'the trial shop picks Business');
UPDATE public.subscriptions SET current_period_end = now() - interval '1 minute'
 WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000a';
SELECT pg_temp.check((SELECT r->>'outcome' = 'locked'
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000a'),
                               (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000a')) r)
                     AND pg_temp.plan_of('a0000000-0000-4000-8000-00000000000a') = 'professional',
                     'the trial ends on Business with an empty wallet: locked');
SELECT pg_temp.check((SELECT array_agg(right(tenant_id::text, 2) || ':' || from_plan || '>' || to_plan || ':' || from_trial ORDER BY id)
                        FROM public.subscription_plan_changes)
                     = ARRAY['0b:starter>growth:false', '0e:growth>starter:false', '10:growth>professional:false',
                             '0a:growth>professional:true'],
                     'the first choice is on record as from the trial; the others are not');

-- 17. Staff change the plan of a locked trial shop (20261117091510): the
-- subscription is 'past_due' but the shop is still 'trial', so it is still
-- the first choice, not a move. Statements in admin_update_shop's order: the
-- shop's plan, then the subscription's. A locked trial that became 'active'
-- (by paying, or by convert-trial; staff can no longer set it,
-- 20261117102504) is a paying shop by then: a plan change is a real move.
SELECT pg_temp.check((SELECT t.status = 'trial' AND s.status = 'past_due'
                        FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id
                       WHERE t.id = 'a0000000-0000-4000-8000-00000000000a'),
                     'the locked trial shop is trial on the shop and past_due on the subscription');
UPDATE public.tenants SET plan = 'starter' WHERE id = 'a0000000-0000-4000-8000-00000000000a';
UPDATE public.subscriptions SET plan = 'starter', updated_at = now() WHERE tenant_id = 'a0000000-0000-4000-8000-00000000000a';
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('a0000000-0000-4000-8000-000000000012', 'growth', 'trial', now() - interval '1 day');
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan) VALUES
  ('a0000000-0000-4000-8000-000000000012', 'growth', 'past_due', now() - interval '8 days', now() - interval '1 day', NULL);
UPDATE public.tenants SET status = 'active' WHERE id = 'a0000000-0000-4000-8000-000000000012';
UPDATE public.tenants SET plan = 'starter' WHERE id = 'a0000000-0000-4000-8000-000000000012';
UPDATE public.subscriptions SET plan = 'starter', updated_at = now() WHERE tenant_id = 'a0000000-0000-4000-8000-000000000012';
SELECT pg_temp.check((SELECT array_agg(right(tenant_id::text, 2) || ':' || from_plan || '>' || to_plan || ':' || from_trial ORDER BY id)
                        FROM public.subscription_plan_changes)
                     = ARRAY['0b:starter>growth:false', '0e:growth>starter:false', '10:growth>professional:false',
                             '0a:growth>professional:true', '0a:professional>starter:true', '12:growth>starter:false'],
                     'a staff change on a locked trial is from the trial; after staff made the shop active it is a move');

-- 18. Till › Shops reads its branches before the add-shop form (new-merchant
-- test C4, 20261129205128): the limit shop_branch_guard checks and the price
-- set_addon_quantity charges, so the page and the guard cannot disagree.
-- Shops: 20 Team paid, 21 Start paid, 22 Business trial, 23 Business with
-- Start waiting for the renewal, 24 internal, 25 Team with the payment overdue,
-- 26 Business with Team waiting for the renewal, 27 a Team trial that picked
-- Start, 28 a Team trial that picked Business, 29 Business with Team waiting
-- and more shops open than Team allows.
CREATE FUNCTION pg_temp.branches(p_tenant text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.till_branch_status(p_tenant::uuid);
$$;
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('a0000000-0000-4000-8000-000000000020', 'growth', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000021', 'starter', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000022', 'professional', 'trial', now() + interval '5 days'),
  ('a0000000-0000-4000-8000-000000000023', 'professional', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000024', 'internal', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000025', 'growth', 'active', NULL);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan) VALUES
  ('a0000000-0000-4000-8000-000000000020', 'growth', 'active', now() - interval '10 days', now() + interval '20 days', NULL),
  ('a0000000-0000-4000-8000-000000000021', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', NULL),
  ('a0000000-0000-4000-8000-000000000022', 'professional', 'trialing', now() - interval '2 days', now() + interval '5 days', NULL),
  ('a0000000-0000-4000-8000-000000000023', 'professional', 'active', now() - interval '10 days', now() + interval '20 days', 'starter'),
  ('a0000000-0000-4000-8000-000000000024', 'internal', 'active', now() - interval '1 day', now() + interval '29 days', NULL),
  ('a0000000-0000-4000-8000-000000000025', 'growth', 'past_due', now() - interval '31 days', now() - interval '1 day', NULL);

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000020');
SELECT pg_temp.check((SELECT b->'used' = '0' AND b->'limit' = '0' AND b->'branch_price_iqd' = '15000'
                             AND b->'paid_month' = 'true' AND b->'can_buy' = 'true'
                             AND b->>'plan' = 'growth' AND b->'pending_plan' = 'null'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000020') b),
                     'till: Team includes no branch, one more is 15,000 a month, charged now, and the admin may buy it');
SELECT pg_temp.check(pg_temp.raised($$INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-000000000020', 'Till 20 first')$$) = 'PT402/BRANCH_LIMIT',
                     'till: the guard refuses the shop the page says has no room');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000021');
SELECT pg_temp.check((SELECT b->'limit' = '0' AND b->'branch_price_iqd' = 'null'
                             AND jsonb_path_query_array(b->'till_plans', '$[*].plan') = '["growth", "professional"]'
                             AND b->'till_plans'->0 = '{"plan": "growth", "base_price_iqd": 25000, "pos_branches_included": 0, "pos_branch_price_iqd": 15000}'
                             AND b->'till_plans'->1 = '{"plan": "professional", "base_price_iqd": 89000, "pos_branches_included": 1, "pos_branch_price_iqd": 15000}'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000021') b),
                     'till: Start sells no branch, so the page offers the plans that run a till, with their prices');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000022');
INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-000000000022', 'Till 22 main');
INSERT INTO public.shops (tenant_id, name, is_active) VALUES ('a0000000-0000-4000-8000-000000000022', 'Till 22 closed', false);
SELECT pg_temp.check((SELECT b->'used' = '1' AND b->'limit' = '1' AND b->'branch_price_iqd' = '15000' AND b->'paid_month' = 'false'
                             AND b->>'plan' = 'professional' AND b->'pending_plan' = 'null'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000022') b),
                     'till: a closed shop is not a branch in use; in the trial one more is paid with the plan, not now');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000023');
SELECT pg_temp.check((SELECT b->'limit' = '0' AND b->'branch_price_iqd' = 'null'
                             AND b->>'plan' = 'professional' AND b->>'pending_plan' = 'starter'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000023') b),
                     'till: with Start waiting for the renewal the limit is Start''s, buying a branch would not lift it, and the page is told Start is why');
SELECT pg_temp.check(pg_temp.raised($$INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-000000000023', 'Till 23 first')$$) = 'PT402/BRANCH_LIMIT',
                     'till: and the guard says the same');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000024');
SELECT pg_temp.check((SELECT b->'limit' = 'null' AND b->'branch_price_iqd' = 'null'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000024') b),
                     'till: the house shop has no branch limit');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000025');
SELECT pg_temp.check((SELECT b->'paid_month' = 'false' AND b->'branch_price_iqd' = '15000'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000025') b),
                     'till: with the payment overdue nothing is charged now; the price is the next payment''s');

-- A plan waiting for the next payment (a downgrade at the renewal, or the
-- trial pick) caps the shop now too. The page is told which plan holds it
-- back, so it does not say "your plan has no POS" to a shop on Business.
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('a0000000-0000-4000-8000-000000000026', 'professional', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000027', 'growth', 'trial', now() + interval '5 days'),
  ('a0000000-0000-4000-8000-000000000028', 'growth', 'trial', now() + interval '5 days'),
  ('a0000000-0000-4000-8000-000000000029', 'professional', 'active', NULL);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan) VALUES
  ('a0000000-0000-4000-8000-000000000026', 'professional', 'active', now() - interval '10 days', now() + interval '20 days', 'growth'),
  ('a0000000-0000-4000-8000-000000000027', 'growth', 'trialing', now() - interval '2 days', now() + interval '5 days', 'starter'),
  ('a0000000-0000-4000-8000-000000000028', 'growth', 'trialing', now() - interval '2 days', now() + interval '5 days', 'professional'),
  ('a0000000-0000-4000-8000-000000000029', 'professional', 'active', now() - interval '10 days', now() + interval '20 days', NULL);

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000026');
SELECT pg_temp.check((SELECT b->'used' = '0' AND b->'limit' = '0' AND b->'branch_price_iqd' = '15000' AND b->'paid_month' = 'true'
                             AND b->>'plan' = 'professional' AND b->>'pending_plan' = 'growth'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000026') b),
                     'till: Business with Team waiting: Team''s limit applies now, a bought branch lifts it, and Team is named');
SELECT pg_temp.check(pg_temp.raised($$INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-000000000026', 'Till 26 first')$$) = 'PT402/BRANCH_LIMIT',
                     'till: the guard refuses that shop too');
SELECT pg_temp.check((SELECT r->>'success' = 'true' FROM public.set_addon_quantity('a0000000-0000-4000-8000-000000000026', 'pos_branch', 1, false) r),
                     'till: and the billing page sells the branch the page offers');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000027');
SELECT pg_temp.check((SELECT b->'limit' = '0' AND b->'branch_price_iqd' = 'null'
                             AND b->>'plan' = 'growth' AND b->>'pending_plan' = 'starter'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000027') b),
                     'till: a Team trial that picked Start: Start sells no branch, so none can be bought, and Start is named');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000028');
SELECT pg_temp.check((SELECT b->'limit' = '0' AND b->'branch_price_iqd' = '15000' AND b->'paid_month' = 'false'
                             AND b->>'plan' = 'growth' AND b->'pending_plan' = 'null'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000028') b),
                     'till: a Team trial that picked Business is held by Team, not Business: no plan is named');

SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000029');
INSERT INTO public.shops (tenant_id, name) VALUES ('a0000000-0000-4000-8000-000000000029', 'Till 29 main');
UPDATE public.subscriptions SET pending_plan = 'growth' WHERE tenant_id = 'a0000000-0000-4000-8000-000000000029';
SELECT pg_temp.check((SELECT b->'used' = '1' AND b->'limit' = '0' AND b->'branch_price_iqd' = '15000' AND b->>'pending_plan' = 'growth'
                        FROM pg_temp.branches('a0000000-0000-4000-8000-000000000029') b),
                     'till: one shop open and Team waiting with no branch: more open than the limit, and Team is named');

-- Staff of the store read it but are told the owner buys; anyone else is refused.
SELECT set_config('test.admin_of', '', false), set_config('test.member_of', 'a0000000-0000-4000-8000-000000000020', false);
SELECT pg_temp.check((SELECT b->'can_buy' = 'false' FROM pg_temp.branches('a0000000-0000-4000-8000-000000000020') b),
                     'till: a member who is not the admin sees the numbers and may not buy');
SELECT set_config('test.member_of', 'a0000000-0000-4000-8000-000000000021', false);
SELECT pg_temp.check(pg_temp.raised($$SELECT public.till_branch_status('a0000000-0000-4000-8000-000000000020')$$) = '42501/',
                     'till: another store''s member is refused');
-- The stub then returns one NULL id: NOT IN would let the store through.
SELECT set_config('test.member_of', '', false);
SELECT pg_temp.check(pg_temp.raised($$SELECT public.till_branch_status('a0000000-0000-4000-8000-000000000020')$$) = '42501/',
                     'till: a NULL among the caller''s stores lets nothing through');
SELECT set_config('test.uid', '', false);
SELECT pg_temp.check(pg_temp.raised($$SELECT public.till_branch_status('a0000000-0000-4000-8000-000000000020')$$) = '42501/',
                     'till: no signed-in caller is refused');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.till_branch_status(uuid)', 'EXECUTE')
                     AND has_function_privilege('authenticated', 'public.till_branch_status(uuid)', 'EXECUTE'),
                     'till: signed-in callers only');

-- 19. An upgrade pays its 30-day price for the days left, however long the
-- period is (money audit B8): 3 free days, and a paid month plus 30 free days.
SELECT set_config('test.role', '', false);
INSERT INTO public.tenants (id, plan, status, trial_ends_at) VALUES
  ('a0000000-0000-4000-8000-000000000031', 'starter', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000032', 'starter', 'active', NULL),
  ('a0000000-0000-4000-8000-000000000033', 'growth', 'active', NULL);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan) VALUES
  ('a0000000-0000-4000-8000-000000000031', 'starter', 'active', now(), now() + interval '3 days', NULL),
  ('a0000000-0000-4000-8000-000000000032', 'starter', 'active', now() - interval '15 days', now() + interval '45 days', NULL),
  ('a0000000-0000-4000-8000-000000000033', 'growth', 'active', now() - interval '30 days 10 hours', now() - interval '10 hours', NULL);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('a0000000-0000-4000-8000-000000000031', 100000),
  ('a0000000-0000-4000-8000-000000000032', 100000),
  ('a0000000-0000-4000-8000-000000000033', 100000);
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000031');
SELECT pg_temp.check((SELECT (r->>'charge_now_iqd')::numeric = 1600 FROM public.change_plan('a0000000-0000-4000-8000-000000000031', 'growth', false) r),
                     'an upgrade on 3 free days pays 3 of 30 days: 1,600, not 16,000');
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000032');
SELECT pg_temp.check((SELECT (r->>'charge_now_iqd')::numeric = 24000 FROM public.change_plan('a0000000-0000-4000-8000-000000000032', 'growth', false) r),
                     'an upgrade with 45 days left pays 45 days: 24,000');

-- 20. A price change between a month's end and its renewal run. The month
-- started at the old price, so that is what it costs (B16), as its order fee
-- already was; and the shop is told the fee it pays, not the list's (B14).
INSERT INTO public.plan_price_history (plan, base_price_iqd, order_price_iqd, valid_from)
SELECT plan, base_price_iqd, order_price_iqd, now() - interval '100 days' FROM public.plan_limits WHERE plan = 'growth';
UPDATE public.plan_limits SET base_price_iqd = 29000, order_price_iqd = 70 WHERE plan = 'growth';
INSERT INTO public.plan_price_history (plan, base_price_iqd, order_price_iqd, valid_from) VALUES ('growth', 29000, 70, now() - interval '2 hours');
SELECT pg_temp.check((SELECT r->>'outcome' = 'renewed' AND (r->>'charged')::numeric = 25000
                        FROM public.renew_subscription_core(
                               (SELECT id FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000033'),
                               (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'a0000000-0000-4000-8000-000000000033')) r),
                     'a month that began before the price rose costs the old price');
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000033');
SELECT pg_temp.check((SELECT r->>'kind' = 'keep' AND (r->>'order_fee_iqd')::numeric = 55 AND (r->>'monthly_iqd')::numeric = 29000
                        FROM public.change_plan('a0000000-0000-4000-8000-000000000033', 'growth', false) r),
                     'this month''s order fee is still 55; 29,000 is the next month''s price');
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000031');
SELECT pg_temp.check((SELECT r->>'kind' = 'upgrade' AND (r->>'order_fee_iqd')::numeric = 70
                        FROM public.change_plan('a0000000-0000-4000-8000-000000000031', 'growth', false) r),
                     'a month that began after the change pays the new fee');

-- 21. As the renewal job and the staff console call them: with the service
-- role's own rights.
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check(public.plan_base_price_at('growth', now()) = 29000 AND public.plan_base_price_at('growth', now() - interval '3 hours') = 25000
                     AND public.subscription_price_at('a0000000-0000-4000-8000-000000000033', 'growth', now() - interval '3 hours') = 25000,
                     'service role: a plan''s price on a day');
SELECT pg_temp.check((SELECT r->>'error' = 'Subscription not found'
                        FROM public.renew_subscription_core(gen_random_uuid(), now()) r),
                     'service role: the renewal runs');
RESET ROLE;
SELECT pg_temp.as_admin('a0000000-0000-4000-8000-000000000033');
SET LOCAL ROLE authenticated;
SELECT pg_temp.check((SELECT r->>'kind' = 'upgrade' FROM public.change_plan('a0000000-0000-4000-8000-000000000033', 'professional', false) r),
                     'a shop''s admin reads a plan quote as a merchant login');
RESET ROLE;
SELECT pg_temp.check(public.subscription_month_left(jsonb_populate_record(NULL::public.subscriptions,
                       jsonb_build_object('current_period_end', now() + interval '45 days')), now()) = 1.5,
                     '45 days left are a month and a half, whatever the period''s length');
ROLLBACK;
