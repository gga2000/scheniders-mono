-- Staff console, shop window: take back money added by mistake (package 3, idea 7).
--
-- For 30 minutes after a staff member added money by hand (the Add money form,
-- reference 'admin_topup:<request>:<shop>'), a super admin may take that one
-- line back. It writes a matching minus line ('adjustment', reference
-- 'take_back:<line id>') and lowers the wallet and its "topped up" total; the
-- first line is never changed or deleted. It refuses:
--   take_back_too_late     30 minutes have passed;
--   take_back_done_twice   that line was already taken back (a unique index
--                          backs this, so two clicks cannot both pass);
--   take_back_spent        the wallet no longer holds the amount, or a plan
--                          charge came after the money (the money paid a month);
--   take_back_not_by_hand  the line is not a staff top-up of this shop;
--   42501                  the caller is not an active super admin.
-- Receipts staff approved and card payments are not taken back here: they
-- follow money that really arrived.
-- Service role only. Rollback: DROP FUNCTION public.admin_take_back_topup(uuid, uuid, uuid, text);
-- DROP INDEX public.uq_wallet_tx_take_back.

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_take_back ON public.wallet_transactions (reference_id)
    WHERE reference_id LIKE 'take_back:%';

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
    v_now timestamptz := clock_timestamp();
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
    IF v_wallet.balance_iqd < v_tx.amount_iqd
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
