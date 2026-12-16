-- Staff console, shop window: four facts under the band (package 3, idea 8).
--
-- One read for the window's new row of tiles, so a call starts with the
-- answers on screen:
--   wallet   how many days the wallet lasts at the shop's own pace: the balance
--            divided by its average daily fees (delivered orders and WhatsApp,
--            never the monthly plan) over the last 14 Baghdad days, or since
--            its first fee when that is newer. Under 3 days of fees it says
--            "too early" instead of a number.
--   owner    who signs in as the owner (the first admin to join, never a staff
--            or support-viewer login), when anyone in the shop last signed in,
--            on which of the last 7 Baghdad days someone in the shop did
--            anything (a sign-in, an order step, a logged step in the app, a
--            message to support), and the other shops that login opens.
--   receipt  transfer receipts the shop sent that nobody decided yet.
--   chat     support questions from the shop that are not solved.
--   call_back the call a staff member promised (20261216030500), if one waits.
--
-- Read only. SECURITY DEFINER because it reads auth.users (sign-in time and the
-- owner's login email); it returns nothing else of it. Service role only: the
-- console's server calls it, never a browser (the 14 Dec outage came from a
-- read the service role could not make, so the check sits in the function).
-- Rollback: DROP FUNCTION public.admin_shop_window_facts(uuid, timestamptz).

CREATE OR REPLACE FUNCTION public.admin_shop_window_facts(_tenant_id uuid, _now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_from timestamptz;
    v_balance numeric;
    v_first_fee timestamptz;
    v_fees numeric;
    v_fee_days integer;
    v_span integer;
    v_daily numeric;
    v_wallet jsonb;
    v_owner uuid;
    v_owner_email text;
    v_seen timestamptz;
    v_members uuid[];
    v_days jsonb;
    v_receipt jsonb;
    v_chat jsonb;
    v_call_back jsonb;
    v_other jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_window_facts is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _tenant_id) THEN
        RETURN NULL;
    END IF;

    -- ── Wallet: days left at the shop's own pace ──
    v_from := ((v_today - 13)::timestamp AT TIME ZONE 'Asia/Baghdad');
    SELECT w.balance_iqd INTO v_balance FROM public.wallet w WHERE w.tenant_id = _tenant_id;

    SELECT min(f.created_at) INTO v_first_fee
      FROM public.admin_income_facts f
     WHERE f.tenant_id = _tenant_id AND f.kind IN ('orders', 'whatsapp') AND f.amount_iqd > 0;

    SELECT coalesce(sum(f.amount_iqd), 0), count(DISTINCT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date)
      INTO v_fees, v_fee_days
      FROM public.admin_income_facts f
     WHERE f.tenant_id = _tenant_id
       AND f.kind IN ('orders', 'whatsapp')
       AND f.created_at >= v_from
       AND f.created_at <= _now;

    -- The days the average is over: 14, or fewer when the first fee is newer.
    v_span := CASE WHEN v_first_fee IS NULL THEN 0
                   ELSE least(14, v_today - (v_first_fee AT TIME ZONE 'Asia/Baghdad')::date + 1) END;
    v_daily := CASE WHEN v_span > 0 AND v_fees > 0 THEN round(v_fees / v_span) END;

    v_wallet := jsonb_build_object(
        'balance_iqd', coalesce(v_balance, 0),
        'fees_14d_iqd', v_fees,
        'fee_days', v_fee_days,
        'first_fee_at', v_first_fee,
        'daily_iqd', v_daily,
        'state', CASE
                     WHEN v_balance IS NULL THEN 'no_wallet'
                     WHEN v_first_fee IS NULL OR v_span < 3 THEN 'too_early'
                     WHEN v_fees <= 0 THEN 'no_fees'
                     ELSE 'ok'
                 END,
        'days_left', CASE
                         WHEN v_balance IS NULL OR v_first_fee IS NULL OR v_span < 3 OR v_fees <= 0 THEN NULL
                         ELSE greatest(0, floor(v_balance / greatest(v_daily, 1)))::integer
                     END,
        -- Fees per Baghdad day, oldest first: the tile's small bars.
        'by_day', (SELECT jsonb_agg(coalesce(d.fees, 0) ORDER BY g.day)
                     FROM generate_series(v_today - 13, v_today, interval '1 day') AS g(day)
                     LEFT JOIN (SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, sum(f.amount_iqd) AS fees
                                  FROM public.admin_income_facts f
                                 WHERE f.tenant_id = _tenant_id AND f.kind IN ('orders', 'whatsapp')
                                   AND f.created_at >= v_from AND f.created_at <= _now
                                 GROUP BY 1) d ON d.day = g.day::date)
    );

    -- ── Owner: the person who signed the shop up ──
    -- Members are 'admin' or 'employee'; the first admin to join, as the
    -- shop delete record names it (20261203215451). Staff and support-viewer
    -- logins added to a shop are never its owner.
    SELECT tm.user_id, u.email INTO v_owner, v_owner_email
      FROM public.tenant_members tm
      JOIN auth.users u ON u.id = tm.user_id
     WHERE tm.tenant_id = _tenant_id
       AND tm.role = 'admin'
       AND tm.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id)
     ORDER BY tm.joined_at NULLS LAST, tm.invited_at NULLS LAST, tm.user_id
     LIMIT 1;

    SELECT array_agg(tm.user_id) INTO v_members
      FROM public.tenant_members tm
     WHERE tm.tenant_id = _tenant_id
       AND tm.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id);

    SELECT max(u.last_sign_in_at) INTO v_seen
      FROM auth.users u WHERE u.id = ANY (coalesce(v_members, '{}'));

    -- Seven Baghdad days, oldest first: did anyone in the shop do anything?
    SELECT jsonb_agg(
               EXISTS (SELECT 1 FROM auth.users u
                        WHERE u.id = ANY (coalesce(v_members, '{}'))
                          AND (u.last_sign_in_at AT TIME ZONE 'Asia/Baghdad')::date = g.day::date)
            OR EXISTS (SELECT 1 FROM public.activity_logs l
                        WHERE l.tenant_id = _tenant_id
                          AND l.user_id = ANY (coalesce(v_members, '{}'))
                          AND l.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND l.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
            OR EXISTS (SELECT 1 FROM public.order_events e
                        WHERE e.tenant_id = _tenant_id
                          AND e.actor_id = ANY (coalesce(v_members, '{}'))
                          AND e.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND e.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
            OR EXISTS (SELECT 1 FROM public.support_messages m
                        WHERE m.tenant_id = _tenant_id
                          AND m.sender_kind = 'merchant'
                          AND m.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND m.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
             ORDER BY g.day)
      INTO v_days
      FROM generate_series(v_today - 6, v_today, interval '1 day') AS g(day);

    -- The other shops the owner's login opens: changing its email moves them too.
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', public.merchant_code(t), 'name', t.business_name)
                              ORDER BY t.created_at), '[]'::jsonb)
      INTO v_other
      FROM public.tenant_members tm
      JOIN public.tenants t ON t.id = tm.tenant_id
     WHERE tm.user_id = v_owner
       AND tm.status = 'active'
       AND tm.tenant_id <> _tenant_id;

    -- ── A receipt nobody decided yet: the oldest first ──
    SELECT jsonb_build_object(
               'waiting', count(*) OVER (),
               'id', r.id,
               'amount_iqd', r.amount_iqd,
               'sent_at', r.created_at)
      INTO v_receipt
      FROM public.wallet_topup_requests r
     WHERE r.tenant_id = _tenant_id AND r.decided_at IS NULL
     ORDER BY r.created_at
     LIMIT 1;

    -- ── Support questions not solved: the one waiting longest first ──
    SELECT jsonb_build_object(
               'open', count(*) OVER (),
               'id', c.id,
               'waiting_since', c.waiting_since,
               'last_from', c.last_sender_kind,
               'preview', left(c.last_message_preview, 140))
      INTO v_chat
      FROM public.support_cases c
     WHERE c.tenant_id = _tenant_id AND c.status <> 'solved'
     ORDER BY c.waiting_since NULLS LAST, c.last_message_at DESC NULLS LAST
     LIMIT 1;

    -- ── The call a staff member promised, if one waits ──
    SELECT jsonb_build_object('task_id', s.id, 'due_at', s.due_at)
      INTO v_call_back
      FROM public.support_tasks s
     WHERE s.tenant_id = _tenant_id AND s.kind = 'staff_call_back' AND s.done_at IS NULL
     ORDER BY s.due_at
     LIMIT 1;

    RETURN jsonb_build_object(
        'wallet', v_wallet,
        'owner', jsonb_build_object(
            'user_id', v_owner,
            'email', v_owner_email,
            'last_seen_at', v_seen,
            'active_days', coalesce(v_days, '[]'::jsonb),
            'other_shops', coalesce(v_other, '[]'::jsonb)),
        'receipt', v_receipt,
        'chat', v_chat,
        'call_back', v_call_back
    );
END;
$function$;

COMMENT ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) IS
    'Staff console shop window: wallet days left, owner seen days, waiting receipt, open support question, promised call. Service role only.';

REVOKE ALL ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) TO service_role;
