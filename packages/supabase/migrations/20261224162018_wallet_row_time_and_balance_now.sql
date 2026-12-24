-- Money audit round 1, Fermi's own money: the wallet ledger's clock (B1) and
-- two staff top-up steps (B10, B15).
--
-- 1. wallet_transactions.created_at was now(), the start of the transaction,
--    so a top-up and the month it paid, or 40 fees of one bulk delivery, all
--    had one time and their order was random. clock_timestamp() is the moment
--    of the insert; every writer holds the shop's wallet row, so the times of
--    one shop's rows follow its balance. Rows already written keep their time
--    (the monthly invoice reads tied rows by their sum).
-- 2. admin_topup_wallet also answers wallet_now: a top-up that opens a billing
--    lock pays the month at once (settle_billing_lock_after_credit), so the
--    balance right after the credit (new_balance, which the staff log and the
--    shop timeline match to the ledger row) is not what the wallet holds.
-- 3. admin_take_back_topup judges "already spent" against the wallet before
--    the top-up: a shop 8,000 in debt that got 50,000 by mistake holds 42,000
--    and has spent nothing. Its ledger time is read after the wallet lock.
--
-- Rollback: ALTER ... SET DEFAULT now(), and run the function bodies from
-- 20261130031531_staff_actor_checks_round4.sql and
-- 20261216031000_take_back_topup.sql again.

ALTER TABLE public.wallet_transactions ALTER COLUMN created_at SET DEFAULT clock_timestamp();

CREATE OR REPLACE FUNCTION public.admin_topup_wallet(_tenant_id uuid, _amount numeric, _description text DEFAULT 'Admin top-up'::text, _created_by uuid DEFAULT NULL::uuid, _payment_method text DEFAULT 'manual'::text, _reference_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _wallet_id uuid;
    _new_balance numeric;
    _existing_balance numeric;
    _asked integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_wallet is service-role only' USING ERRCODE = '42501';
    END IF;

    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _amount IS NULL OR _amount <= 0 OR _amount > 10000000 OR _amount <> trunc(_amount) THEN
        RAISE EXCEPTION 'amount must be a whole IQD amount between 1 and 10,000,000' USING ERRCODE = '22023';
    END IF;

    -- Who added the money (B-02). A shop's own card payment names its payer
    -- on the payment row; a receipt staff checked, either staff role up to
    -- the receipt's amount; a top-up with no receipt, super admins only.
    IF starts_with(_reference_id, 'qi_payment:') THEN
        -- settle_qi_payment holds the payment locked and calls this before it
        -- moves the payment out of 'created': a settled, failed or canceled
        -- payment is never credited here.
        IF NOT EXISTS (
            SELECT 1 FROM public.qi_payments q
             WHERE q.id = (substring(_reference_id FROM
                       '^qi_payment:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'))::uuid
               AND q.tenant_id = _tenant_id
               AND q.amount_iqd = _amount
               AND q.requested_by IS NOT DISTINCT FROM _created_by
               AND q.status = 'created'
        ) THEN
            RAISE EXCEPTION 'no such card payment for this shop' USING ERRCODE = '42501';
        END IF;
    ELSIF starts_with(_reference_id, 'topup_request:') THEN
        SELECT r.amount_iqd INTO _asked
          FROM public.wallet_topup_requests r
         WHERE r.id = (substring(_reference_id FROM
                   '^topup_request:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'))::uuid
           AND r.tenant_id = _tenant_id
           AND r.decided_at IS NULL;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'no such open receipt for this shop' USING ERRCODE = '42501';
        END IF;
        -- More than the shop said it sent is a plain top-up: a super admin's
        -- (decide_wallet_topup_request's over_asked rule, held here too).
        PERFORM public.staff_actor_email(_created_by,
            CASE WHEN _amount > _asked THEN ARRAY['super_admin']
                 ELSE ARRAY['super_admin', 'support_staff'] END);
    ELSE
        PERFORM public.staff_actor_email(_created_by, ARRAY['super_admin']);
    END IF;

    -- Row lock first: concurrent calls with the same key serialize here, so the
    -- second one sees the first one's ledger row.
    SELECT id INTO _wallet_id
      FROM public.wallet
     WHERE tenant_id = _tenant_id
       FOR UPDATE;

    IF _wallet_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No wallet found');
    END IF;

    IF _reference_id IS NOT NULL THEN
        SELECT balance_after_iqd INTO _existing_balance
          FROM public.wallet_transactions
         WHERE tenant_id = _tenant_id
           AND type = 'topup'
           AND reference_id = _reference_id
         LIMIT 1;
        IF FOUND THEN
            RETURN jsonb_build_object('success', true, 'new_balance', _existing_balance, 'duplicate', true,
                                      'wallet_now', (SELECT w.balance_iqd FROM public.wallet w WHERE w.id = _wallet_id));
        END IF;
    END IF;

    UPDATE public.wallet
       SET balance_iqd = balance_iqd + _amount,
           total_topped_up_iqd = total_topped_up_iqd + _amount,
           updated_at = now()
     WHERE id = _wallet_id
    RETURNING balance_iqd INTO _new_balance;

    INSERT INTO public.wallet_transactions
        (tenant_id, type, amount_iqd, balance_after_iqd, description, payment_method, created_by, reference_id)
    VALUES
        (_tenant_id, 'topup', _amount, _new_balance,
         coalesce(nullif(btrim(_description), ''), 'Admin top-up'),
         coalesce(_payment_method, 'manual'), _created_by, _reference_id);

    -- new_balance is the ledger row's; the credit may have paid a waiting month since.
    RETURN jsonb_build_object('success', true, 'new_balance', _new_balance,
                              'wallet_now', (SELECT w.balance_iqd FROM public.wallet w WHERE w.id = _wallet_id));
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_wallet(uuid, numeric, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_wallet(uuid, numeric, text, uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_take_back_topup(
    p_tenant_id uuid,
    p_tx_id uuid,
    p_admin_id uuid,
    p_reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_now timestamptz;
    v_wallet public.wallet;
    v_tx public.wallet_transactions;
    v_reason text := btrim(coalesce(p_reason, ''));
    v_new numeric;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_take_back_topup is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin']);

    IF char_length(v_reason) < 3 OR char_length(v_reason) > 300 THEN
        RAISE EXCEPTION 'take_back_needs_reason' USING ERRCODE = 'P0001';
    END IF;

    -- The wallet row first: a top-up, a charge and this wait for each other here.
    SELECT * INTO v_wallet FROM public.wallet w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'take_back_not_by_hand' USING ERRCODE = 'P0001';
    END IF;
    v_now := clock_timestamp();

    SELECT * INTO v_tx FROM public.wallet_transactions x WHERE x.id = p_tx_id;
    IF NOT FOUND
       OR v_tx.tenant_id IS DISTINCT FROM p_tenant_id
       OR v_tx.type <> 'topup'
       OR v_tx.created_by IS NULL
       OR NOT starts_with(coalesce(v_tx.reference_id, ''), 'admin_topup:') THEN
        RAISE EXCEPTION 'take_back_not_by_hand' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (SELECT 1 FROM public.wallet_transactions x WHERE x.reference_id = 'take_back:' || v_tx.id) THEN
        RAISE EXCEPTION 'take_back_done_twice' USING ERRCODE = 'P0001';
    END IF;
    IF v_tx.created_at < v_now - interval '30 minutes' THEN
        RAISE EXCEPTION 'take_back_too_late' USING ERRCODE = 'P0001';
    END IF;
    -- Spent: without this money the wallet would be below zero, and below
    -- where it stood before the money came (a shop may have owed already).
    IF v_wallet.balance_iqd - v_tx.amount_iqd < least(0, v_tx.balance_after_iqd - v_tx.amount_iqd)
       OR EXISTS (SELECT 1 FROM public.admin_income_facts f
                   WHERE f.tenant_id = p_tenant_id
                     AND f.kind = 'subscription'
                     AND f.created_at >= v_tx.created_at) THEN
        RAISE EXCEPTION 'take_back_spent' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.wallet w
       SET balance_iqd = w.balance_iqd - v_tx.amount_iqd,
           total_topped_up_iqd = greatest(0, w.total_topped_up_iqd - v_tx.amount_iqd),
           updated_at = v_now
     WHERE w.id = v_wallet.id
    RETURNING w.balance_iqd INTO v_new;

    INSERT INTO public.wallet_transactions
        (tenant_id, type, amount_iqd, balance_after_iqd, description, created_by, reference_id, created_at)
    VALUES
        (p_tenant_id, 'adjustment', -v_tx.amount_iqd, v_new, 'Taken back: ' || v_reason,
         p_admin_id, 'take_back:' || v_tx.id, v_now);

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, p_tenant_id, 'take_back_topup',
            jsonb_build_object('tx_id', v_tx.id, 'amount_iqd', v_tx.amount_iqd,
                               'reason', v_reason, 'new_balance_iqd', v_new));

    RETURN jsonb_build_object('success', true, 'amount_iqd', v_tx.amount_iqd, 'new_balance', v_new);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_take_back_topup(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_take_back_topup(uuid, uuid, uuid, text) TO service_role;
