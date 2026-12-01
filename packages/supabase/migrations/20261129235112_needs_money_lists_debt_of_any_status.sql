-- Needs money lists a shop that owes money whatever its status (round 3
-- critic, 29 Nov, P2).
--
-- admin_shops_needing_money (20261129230113) listed only trial and active
-- shops, so a paused, on-hold or cancelled shop with a wallet below zero was
-- missing, while Revenue's "owed now" (admin_given_away_months) counts it:
-- the total said money was owed and the list could not say by whom. Those
-- fees are earned and unpaid, whatever the shop's status.
--
-- Now a shop of any status is listed when its wallet is below zero, with the
-- reason 'debt' only: a paused, on-hold or cancelled shop is not locked,
-- renewing or running low, because renewal skips it (as before). The row's
-- status says which it is, and the console tags it. Trial and active shops
-- come out exactly as before. Same columns; read-only; service role only.

CREATE OR REPLACE FUNCTION public.admin_shops_needing_money(_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _rows jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shops_needing_money is service-role only' USING ERRCODE = '42501';
    END IF;

    -- The shop's own status, not tenant_effective_status: that one sees
    -- through a pause ('limited' reads as trial or active). A paused, on-hold
    -- or cancelled shop is listed only when its wallet is below zero (fees it
    -- already owes); it is not locked, renewing or running low, as renewal
    -- skips it.
    WITH shops AS (
        SELECT t.id, t.display_id, t.business_name, t.contact_phone, t.plan, t.trial_ends_at,
               t.status
          FROM public.tenants t
         WHERE NOT t.is_demo
           AND NOT coalesce(t.is_prospect, false)
           AND t.plan IS DISTINCT FROM 'internal'
    ),
    base AS (
        SELECT s.*,
               coalesce(w.balance_iqd, 0) AS balance,
               coalesce(public.wallet_daily_spend_iqd(s.id), 0) AS daily,
               l.reason AS lock_reason, l.since AS lock_since,
               sub.status AS sub_status, sub.current_period_end, sub.auto_renew,
               coalesce(public.subscription_price_iqd(s.id, coalesce(sub.pending_plan, sub.plan, s.plan)), 0) AS price,
               CASE WHEN s.status = 'trial' THEN coalesce(s.trial_ends_at, sub.current_period_end)
                    ELSE sub.current_period_end END AS due_at
          FROM shops s
          LEFT JOIN public.wallet w ON w.tenant_id = s.id
          LEFT JOIN LATERAL (SELECT bl.reason, bl.since FROM public.tenant_billing_lock(s.id) bl LIMIT 1) l ON true
          LEFT JOIN LATERAL (SELECT x.status, x.current_period_end, x.auto_renew, x.plan, x.pending_plan
                               FROM public.subscriptions x
                              WHERE x.tenant_id = s.id
                              ORDER BY x.created_at DESC
                              LIMIT 1) sub ON true
         WHERE s.status IN ('trial', 'active') OR coalesce(w.balance_iqd, 0) < 0
    ),
    judged AS (
        SELECT b.*,
               (b.status IN ('trial', 'active') AND b.lock_reason IS NOT NULL) AS is_locked,
               b.balance < 0 AS in_debt,
               (    b.status IN ('trial', 'active')
                AND b.lock_reason IS NULL
                AND coalesce(b.auto_renew, true)
                AND (b.status = 'trial' OR b.sub_status IN ('active', 'trialing'))
                AND b.due_at <= _now + interval '3 days'
                AND b.price > 0
                AND b.balance < b.price) AS renewing_short,
               (    b.lock_reason IS NULL
                AND b.status = 'active'
                AND b.daily > 0
                AND b.balance >= 0
                AND b.balance < 2 * b.daily) AS running_low
          FROM base b
    ),
    picked AS (
        SELECT j.*,
               CASE WHEN j.is_locked THEN 0 WHEN j.in_debt THEN 1 WHEN j.renewing_short THEN 2 ELSE 3 END AS rank
          FROM judged j
         WHERE j.is_locked OR j.in_debt OR j.renewing_short OR j.running_low
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', p.id,
               'display_id', p.display_id,
               'business_name', p.business_name,
               'contact_phone', p.contact_phone,
               'status', p.status::text,
               'plan', p.plan::text,
               'price_iqd', p.price,
               'balance_iqd', p.balance,
               'owed_iqd', greatest(-p.balance, 0),
               'short_iqd', CASE WHEN p.is_locked OR p.renewing_short THEN greatest(p.price - p.balance, 0)
                                 WHEN p.in_debt THEN -p.balance END,
               'daily_spend_iqd', p.daily,
               'renews_at', p.due_at,
               'renewal_off', coalesce(NOT p.auto_renew, false),
               'on_trial', p.status = 'trial',
               'lock_reason', CASE WHEN p.is_locked THEN p.lock_reason END,
               'lock_since', CASE WHEN p.is_locked THEN p.lock_since END,
               'reasons', to_jsonb(array_remove(ARRAY[
                    CASE WHEN p.is_locked THEN 'locked' END,
                    CASE WHEN p.in_debt THEN 'debt' END,
                    CASE WHEN p.renewing_short THEN 'renewing_short' END,
                    CASE WHEN p.running_low THEN 'running_low' END], NULL)),
               -- The first row that left the wallet below zero after the last
               -- one that left it at zero or above. A gift row moves no money
               -- (amount 0), so its balance_after says nothing of the wallet.
               'debt_since', CASE WHEN p.in_debt THEN (
                    SELECT min(x.created_at) FROM public.wallet_transactions x
                     WHERE x.tenant_id = p.id
                       AND x.type <> 'gift'
                       AND x.balance_after_iqd < 0
                       AND x.created_at > coalesce((
                            SELECT max(y.created_at) FROM public.wallet_transactions y
                             WHERE y.tenant_id = p.id AND y.type <> 'gift' AND y.balance_after_iqd >= 0), '-infinity')) END,
               'pending_receipt_iqd', (
                    SELECT sum(r.amount_iqd) FROM public.wallet_topup_requests r
                     WHERE r.tenant_id = p.id AND r.decided_at IS NULL),
               'last_topup', (
                    SELECT jsonb_build_object('at', x.created_at, 'amount_iqd', x.amount_iqd)
                      FROM public.wallet_transactions x
                     WHERE x.tenant_id = p.id AND x.type = 'topup' AND x.amount_iqd > 0
                     ORDER BY x.created_at DESC LIMIT 1),
               'last_reminder', (
                    SELECT jsonb_build_object('at', a.created_at, 'admin_user_id', a.admin_user_id,
                                              'actor_email', a.actor_email)
                      FROM public.admin_activity_logs a
                     WHERE a.tenant_id = p.id AND a.action = 'money_reminder'
                     ORDER BY a.created_at DESC LIMIT 1))
             ORDER BY p.rank,
                      CASE WHEN p.rank = 0 THEN p.lock_since END NULLS LAST,
                      CASE WHEN p.rank = 1 THEN p.balance END,
                      CASE WHEN p.rank = 2 THEN p.due_at END,
                      CASE WHEN p.rank = 3 THEN p.balance - 2 * p.daily END,
                      p.display_id), '[]'::jsonb)
      INTO _rows
      FROM picked p;

    RETURN jsonb_build_object('checked_at', _now, 'shops', _rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_shops_needing_money(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shops_needing_money(timestamptz) TO service_role;
