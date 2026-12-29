-- Admin app round 2, idea 5 (Ali's yes 24 Dec 2026): a transfer receipt reads
-- itself. Claude reads the photo a shop sent (app, amount, transfer number,
-- day, account, whether it looks real); the checks are made HERE, never by the
-- model. Ali's rule: when every check passes the shop gets its money at once,
-- a second person still looks later, and takes it back if something is wrong.
--
-- Off until a super admin turns it on (admin_settings 'receipt_reader'):
--   off     nothing is read (no row reads as off);
--   read    each receipt is read and checked, staff still decide;
--   credit  a receipt that passes everything is added at once, in the name of
--           the super admin who turned this on.
--
-- Added by itself only when ALL of this holds, or a person decides:
--   the five checks pass, and the reader wrote no doubt;
--   the amount is at most 100,000 IQD, and nobody on the team is checking it;
--   the shop has no earlier one still waiting for its second look, and none
--   that was ever taken back; fewer than 20 wait for theirs in all;
--   nothing says the same transfer may be in already: the shop got the same
--   amount by hand in the last 3 days, or a receipt of those days has no known
--   number and is the shop's own, or was approved for the same app and amount.
-- A transfer counts only when made that day or the evening before, so 3 days
-- cover every receipt that can show it. Receipts staff decided without typing
-- the number are read too, so their numbers are known.
-- decide_wallet_topup_request still does the crediting, with its own rules.
--
-- Taking back writes a minus line 'take_back:<line>' (as admin_take_back_topup),
-- so every money report already leaves it out, turns the receipt into a refused
-- one with the reason the shop reads, and may leave the wallet below zero when
-- the shop spent it: that is what the shop then owes.
--
-- Service role only. Rollback: drop the six functions and the table, and
-- delete the 'receipt_reader' setting.

CREATE TABLE public.wallet_topup_reads (
    request_id   uuid PRIMARY KEY REFERENCES public.wallet_topup_requests(id) ON DELETE CASCADE,
    state        text NOT NULL DEFAULT 'reading' CHECK (state IN ('reading', 'read', 'failed')),
    tries        integer NOT NULL DEFAULT 1,
    started_at   timestamptz NOT NULL DEFAULT now(),
    read_at      timestamptz,
    model        text,
    -- What the receipt says, as read.
    app          text CHECK (app IN ('qi_card', 'zain_cash', 'other')),
    amount_iqd   bigint,
    transfer_no  text,
    paid_on      date,
    to_account   text,
    doubt        text,
    -- Which part of the receipt that doubt is about; null when it is about all of it, or there is none.
    doubt_about  text CHECK (doubt_about IN ('amount', 'number', 'day', 'account')),
    -- Our checks: {amount, number, day, account, real}, each true or false.
    checks       jsonb,
    credited_at  timestamptz,
    second_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    second_at    timestamptz,
    second_ok    boolean,
    CHECK ((second_at IS NULL) = (second_ok IS NULL)),
    CHECK (second_at IS NULL OR credited_at IS NOT NULL)
);
CREATE INDEX wallet_topup_reads_second_look ON public.wallet_topup_reads (credited_at)
    WHERE credited_at IS NOT NULL AND second_at IS NULL;
CREATE INDEX wallet_topup_reads_second_by ON public.wallet_topup_reads (second_by) WHERE second_by IS NOT NULL;
CREATE INDEX wallet_topup_reads_started ON public.wallet_topup_reads (started_at);
ALTER TABLE public.wallet_topup_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wallet_topup_reads FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.wallet_topup_reads TO service_role;
COMMENT ON TABLE public.wallet_topup_reads IS
    'What Claude read off a top-up receipt, our checks on it, and the second person''s look. Service role only: RLS on, no policies.';

-- Twenty wait for a second look: nothing more is added by itself until some are done.
CREATE FUNCTION public.receipt_reader_full()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT count(*) >= 20 FROM public.wallet_topup_reads d WHERE d.credited_at IS NOT NULL AND d.second_at IS NULL;
$function$;

-- The next receipt to read, marked as being read, or null: one of the last 3
-- days that waits, or that was decided with no number known. At most 200 a
-- day, three tries each; a read that never came back is tried again after 5 minutes.
CREATE FUNCTION public.receipt_read_next()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_mode text;
    v_req public.wallet_topup_requests;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'receipt_read_next is service-role only' USING ERRCODE = '42501';
    END IF;
    SELECT s.value ->> 'mode' INTO v_mode FROM public.admin_settings s WHERE s.key = 'receipt_reader';
    IF coalesce(v_mode, 'off') NOT IN ('read', 'credit') THEN RETURN NULL; END IF;
    IF (SELECT coalesce(sum(d.tries), 0) FROM public.wallet_topup_reads d
         WHERE d.started_at >= now() - interval '1 day') >= 200 THEN RETURN NULL; END IF;

    SELECT r.* INTO v_req
      FROM public.wallet_topup_requests r
      LEFT JOIN public.wallet_topup_reads d ON d.request_id = r.id
     WHERE r.created_at > now() - interval '3 days'
       AND (r.decided_at IS NULL OR NOT EXISTS (SELECT 1 FROM public.wallet_topup_checks c
                                                 WHERE c.request_id = r.id AND c.transfer_no IS NOT NULL))
       AND (d.request_id IS NULL
            OR (d.state <> 'read' AND d.tries < 3 AND d.started_at < now() - interval '5 minutes'))
     ORDER BY r.created_at
     LIMIT 1
       FOR NO KEY UPDATE OF r SKIP LOCKED;
    IF NOT FOUND THEN RETURN NULL; END IF;

    INSERT INTO public.wallet_topup_reads (request_id) VALUES (v_req.id)
    ON CONFLICT (request_id) DO UPDATE
       SET state = 'reading', tries = public.wallet_topup_reads.tries + 1, started_at = now();
    RETURN jsonb_build_object('id', v_req.id, 'receipt_path', v_req.receipt_path);
END;
$function$;

-- Saves one read and checks it. p_read null: the read failed. Answers
-- {credited, go_ahead}. The money only moves here, after our own checks.
CREATE FUNCTION public.receipt_read_save(p_request_id uuid, p_read jsonb, p_file_sha256 text, p_model text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_req public.wallet_topup_requests;
    v_setting jsonb;
    v_by uuid;
    v_no text;
    v_amount bigint;
    v_paid date;
    v_sent date;
    v_theirs text;
    v_ours text;
    v_n integer;
    v_doubt text;
    v_about text;
    v_checks jsonb;
    v_go boolean;
    v_answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'receipt_read_save is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_read IS NULL THEN
        UPDATE public.wallet_topup_reads SET state = 'failed' WHERE request_id = p_request_id AND state = 'reading';
        RETURN jsonb_build_object('credited', false, 'go_ahead', false);
    END IF;
    IF p_file_sha256 IS NULL OR p_file_sha256 !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'file hash required' USING ERRCODE = '22023';
    END IF;

    -- The receipt first, as every other step on it: a person deciding it now is
    -- waited for. NO KEY UPDATE, so the sweep's new checks rows are never blocked by it.
    SELECT * INTO v_req FROM public.wallet_topup_requests r WHERE r.id = p_request_id FOR NO KEY UPDATE;
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.wallet_topup_reads d WHERE d.request_id = p_request_id AND d.state = 'reading') THEN
        RETURN jsonb_build_object('credited', false, 'go_ahead', false);
    END IF;

    v_amount := (p_read ->> 'amount_iqd')::bigint;
    v_paid := (p_read ->> 'paid_on')::date;
    v_sent := (v_req.created_at AT TIME ZONE 'Asia/Baghdad')::date;
    v_no := nullif(public.topup_transfer_no_clean(p_read ->> 'transfer_no'), '');
    IF v_no !~ '^[0-9A-Z]{4,40}$' THEN v_no := NULL; END IF;

    -- Our own account: the receipt may hide the middle of the number, so the
    -- digits after the last hidden one are compared, at least four of them.
    SELECT regexp_replace(translate(coalesce(CASE v_req.method WHEN 'zain_cash' THEN s.value ->> 'zain_cash' ELSE s.value ->> 'qi_card' END, ''),
                                    '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9]', '', 'g')
      INTO v_ours FROM public.admin_settings s WHERE s.key = 'topup_payment';
    v_theirs := substring(regexp_replace(translate(coalesce(p_read ->> 'to_account', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'),
                                         '[^0-9*xX•]', '', 'g') FROM '[0-9]*$');
    v_n := least(length(v_theirs), length(coalesce(v_ours, '')), 10);
    v_doubt := left(nullif(btrim(p_read ->> 'doubt'), ''), 300);
    -- A doubt about one part is shown on that part, and stops the money as any other does.
    IF p_read ->> 'doubt_about' IN ('amount', 'number', 'day', 'account')
       AND (v_doubt IS NOT NULL OR (p_read ->> 'looks_real')::boolean IS NOT TRUE) THEN
        v_about := p_read ->> 'doubt_about';
    END IF;

    v_checks := jsonb_build_object(
        'amount', coalesce(v_amount = v_req.amount_iqd, false),
        -- Never on another receipt, of any shop, whatever became of it; nor the same file.
        'number', v_no IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM public.wallet_topup_checks c WHERE c.transfer_no = v_no AND c.request_id <> v_req.id)
            AND NOT EXISTS (SELECT 1 FROM public.wallet_topup_reads d WHERE d.transfer_no = v_no AND d.request_id <> v_req.id)
            AND NOT EXISTS (SELECT 1 FROM public.wallet_topup_requests o
                             WHERE o.id <> v_req.id AND (o.file_sha256 = p_file_sha256 OR o.receipt_sha256 = p_file_sha256)),
        -- Paid the day it was sent, or the evening before.
        'day', coalesce(v_paid BETWEEN v_sent - 1 AND v_sent, false),
        'account', coalesce(v_n >= 4 AND right(v_ours, v_n) = right(v_theirs, v_n), false),
        'real', coalesce((p_read ->> 'went_through')::boolean AND p_read ->> 'app' = v_req.method
                         AND (v_about IS NOT NULL OR ((p_read ->> 'looks_real')::boolean AND v_doubt IS NULL)), false));
    v_go := v_about IS NULL AND NOT EXISTS (SELECT 1 FROM jsonb_each_text(v_checks) c WHERE c.value <> 'true');

    UPDATE public.wallet_topup_reads
       SET state = 'read', read_at = now(), model = left(p_model, 60),
           app = p_read ->> 'app', amount_iqd = v_amount, transfer_no = v_no, paid_on = v_paid,
           to_account = left(nullif(btrim(p_read ->> 'to_account'), ''), 60),
           doubt = v_doubt, doubt_about = v_about, checks = v_checks
     WHERE request_id = v_req.id;
    IF v_req.decided_at IS NOT NULL THEN
        RETURN jsonb_build_object('credited', false, 'go_ahead', v_go);
    END IF;
    -- Saves staff the typing, and makes the repeat block see the number; never over a number staff typed.
    IF v_no IS NOT NULL THEN
        INSERT INTO public.wallet_topup_checks AS c (request_id, transfer_no, transfer_no_at) VALUES (v_req.id, v_no, now())
        ON CONFLICT (request_id) DO UPDATE SET transfer_no = excluded.transfer_no, transfer_no_at = excluded.transfer_no_at
         WHERE c.transfer_no IS NULL;
    END IF;

    SELECT s.value INTO v_setting FROM public.admin_settings s WHERE s.key = 'receipt_reader';
    SELECT a.user_id INTO v_by FROM public.admin_users a
     WHERE a.user_id = (v_setting ->> 'by')::uuid AND a.is_active AND a.admin_role = 'super_admin';
    -- One shop's receipts are judged one at a time, so two sent together
    -- cannot both slip past the "one waiting" rule.
    PERFORM pg_advisory_xact_lock(hashtextextended('receipt_read_shop:' || v_req.tenant_id::text, 0));
    IF NOT v_go OR v_setting ->> 'mode' IS DISTINCT FROM 'credit' OR v_by IS NULL
       OR v_req.amount_iqd > 100000
       OR public.receipt_reader_full()
       -- The same amount by hand: most likely this very transfer.
       OR EXISTS (SELECT 1 FROM public.wallet_transactions w
                   WHERE w.tenant_id = v_req.tenant_id AND w.type = 'topup' AND w.amount_iqd = v_req.amount_iqd
                     AND starts_with(coalesce(w.reference_id, ''), 'admin_topup:') AND w.created_at > now() - interval '3 days')
       -- A receipt whose number nobody knows, and that could show this transfer.
       OR EXISTS (SELECT 1 FROM public.wallet_topup_requests o
                    LEFT JOIN public.wallet_topup_checks c ON c.request_id = o.id
                    LEFT JOIN public.wallet_topup_reads d ON d.request_id = o.id
                   WHERE o.id <> v_req.id AND o.created_at > now() - interval '3 days'
                     AND c.transfer_no IS NULL AND d.transfer_no IS NULL
                     AND (o.decided_at IS NOT NULL OR o.created_at < v_req.created_at)
                     AND (o.tenant_id = v_req.tenant_id
                          OR (o.outcome = 'approved' AND o.method = v_req.method AND o.amount_iqd = v_req.amount_iqd)))
       OR EXISTS (SELECT 1 FROM public.wallet_topup_checks c
                   WHERE c.request_id = v_req.id AND (c.claimed_by IS NOT NULL OR c.transfer_no IS DISTINCT FROM v_no))
       OR EXISTS (SELECT 1 FROM public.wallet_topup_reads d
                    JOIN public.wallet_topup_requests o ON o.id = d.request_id
                   WHERE o.tenant_id = v_req.tenant_id AND d.credited_at IS NOT NULL
                     AND d.second_ok IS NOT TRUE) THEN
        RETURN jsonb_build_object('credited', false, 'go_ahead', v_go);
    END IF;

    v_answer := public.decide_wallet_topup_request(v_req.id, true, v_by, v_req.amount_iqd, NULL, false, p_file_sha256, NULL);
    IF (v_answer ->> 'success')::boolean IS NOT TRUE THEN
        RETURN jsonb_build_object('credited', false, 'go_ahead', v_go);
    END IF;
    UPDATE public.wallet_topup_reads SET credited_at = now() WHERE request_id = v_req.id;
    -- Nobody's own step: counted as theirs, it would fill the day of who turned this on.
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES (NULL, NULL, 'Receipt reader', v_req.tenant_id, 'receipt_added_by_itself',
            jsonb_build_object('request_id', v_req.id, 'credited_iqd', v_req.amount_iqd, 'transfer_no', v_no));
    RETURN jsonb_build_object('credited', true, 'go_ahead', true);
END;
$function$;

-- The Receipts tab: the setting, each waiting receipt's read, and the ones
-- added by themselves that a second person has not looked at yet.
CREATE FUNCTION public.admin_receipt_reads()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_receipt_reads is service-role only' USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object(
        'mode', coalesce((SELECT s.value ->> 'mode' FROM public.admin_settings s WHERE s.key = 'receipt_reader'), 'off'),
        -- Whose name what it adds by itself is saved under.
        'by', (SELECT coalesce(nullif(btrim(a.display_name), ''), split_part(a.email, '@', 1))
                 FROM public.admin_settings s JOIN public.admin_users a ON a.user_id::text = s.value ->> 'by'
                WHERE s.key = 'receipt_reader'),
        'full', public.receipt_reader_full(),
        'reads', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                       'id', r.id, 'tenant_id', r.tenant_id, 'display_id', t.display_id, 'business_name', t.business_name,
                       'method', r.method, 'asked_iqd', r.amount_iqd, 'receipt_path', r.receipt_path, 'sent_at', r.created_at,
                       -- A read that never came back is no longer being read.
                       'state', CASE WHEN d.state = 'reading' AND d.started_at < now() - interval '5 minutes' THEN 'failed' ELSE d.state END,
                       'app', d.app, 'amount_iqd', d.amount_iqd, 'transfer_no', d.transfer_no,
                       'paid_on', d.paid_on, 'to_account', d.to_account, 'doubt', d.doubt, 'doubt_about', d.doubt_about, 'checks', d.checks,
                       'credited_at', d.credited_at)
                     ORDER BY r.created_at)
              FROM public.wallet_topup_reads d
              JOIN public.wallet_topup_requests r ON r.id = d.request_id
              JOIN public.tenants t ON t.id = r.tenant_id
             WHERE r.decided_at IS NULL OR (d.credited_at IS NOT NULL AND d.second_at IS NULL)), '[]'::jsonb));
END;
$function$;

-- Off, read, or credit. Super admins only; the money is added in their name.
CREATE FUNCTION public.admin_receipt_reader_set(p_admin_id uuid, p_mode text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_receipt_reader_set is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin']);
    IF p_mode IS NULL OR p_mode NOT IN ('off', 'read', 'credit') THEN
        RAISE EXCEPTION 'off, read or credit' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.admin_settings (key, value, updated_by, updated_at)
    VALUES ('receipt_reader', jsonb_build_object('mode', p_mode, 'by', p_admin_id), p_admin_id, now())
    ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, NULL, 'receipt_reader_set', jsonb_build_object('mode', p_mode));
END;
$function$;

-- The second look at a receipt that was added by itself: fine, or taken back.
CREATE FUNCTION public.admin_receipt_second_look(p_request_id uuid, p_admin_id uuid, p_ok boolean, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_req public.wallet_topup_requests;
    v_read public.wallet_topup_reads;
    v_tx public.wallet_transactions;
    v_why text := btrim(coalesce(p_reason, ''));
    v_new numeric;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_receipt_second_look is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);
    IF p_ok IS NULL OR (NOT p_ok AND char_length(v_why) NOT BETWEEN 3 AND 300) THEN
        RAISE EXCEPTION 'second_look_needs_reason' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_req FROM public.wallet_topup_requests r WHERE r.id = p_request_id FOR UPDATE;
    SELECT * INTO v_read FROM public.wallet_topup_reads d WHERE d.request_id = p_request_id FOR UPDATE;
    IF v_read.credited_at IS NULL THEN
        RAISE EXCEPTION 'second_look_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_read.second_at IS NOT NULL THEN
        RAISE EXCEPTION 'second_look_done' USING ERRCODE = 'P0001';
    END IF;

    IF NOT p_ok THEN
        PERFORM 1 FROM public.wallet w WHERE w.tenant_id = v_req.tenant_id FOR UPDATE;
        SELECT * INTO STRICT v_tx FROM public.wallet_transactions x
         WHERE x.tenant_id = v_req.tenant_id AND x.type = 'topup' AND x.reference_id = 'topup_request:' || v_req.id::text;
        UPDATE public.wallet w
           SET balance_iqd = w.balance_iqd - v_tx.amount_iqd,
               total_topped_up_iqd = greatest(0, w.total_topped_up_iqd - v_tx.amount_iqd),
               updated_at = now()
         WHERE w.tenant_id = v_req.tenant_id
        RETURNING w.balance_iqd INTO v_new;
        INSERT INTO public.wallet_transactions
            (tenant_id, type, amount_iqd, balance_after_iqd, description, created_by, reference_id, created_at)
        VALUES (v_req.tenant_id, 'adjustment', -v_tx.amount_iqd, v_new, 'Taken back: ' || v_why,
                p_admin_id, 'take_back:' || v_tx.id, clock_timestamp());
        UPDATE public.wallet_topup_requests r
           SET outcome = 'rejected', reject_reason = v_why, credited_iqd = NULL, receipt_no = NULL,
               decided_by = p_admin_id, decided_at = now()
         WHERE r.id = v_req.id;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (v_req.tenant_id, 'wallet.topup_rejected', 'finance', 'tenant', NULL,
                jsonb_build_object('amount', v_tx.amount_iqd, 'reason', v_why, 'taken_back', true), 'high',
                'wallet.topup:' || v_req.id::text || ':taken_back');
    END IF;

    UPDATE public.wallet_topup_reads
       SET second_by = p_admin_id, second_at = now(), second_ok = p_ok
     WHERE request_id = v_req.id;
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, v_req.tenant_id, 'receipt_second_look',
            jsonb_strip_nulls(jsonb_build_object('request_id', v_req.id, 'ok', p_ok, 'amount_iqd', v_req.amount_iqd,
                'reason', nullif(v_why, ''), 'receipt_no', v_req.receipt_no, 'new_balance_iqd', v_new)));
    RETURN jsonb_build_object('success', true, 'new_balance', v_new);
END;
$function$;

REVOKE ALL ON FUNCTION public.receipt_reader_full() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receipt_reader_full() TO service_role;
REVOKE ALL ON FUNCTION public.receipt_read_next() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receipt_read_next() TO service_role;
REVOKE ALL ON FUNCTION public.receipt_read_save(uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receipt_read_save(uuid, jsonb, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_receipt_reads() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_receipt_reads() TO service_role;
REVOKE ALL ON FUNCTION public.admin_receipt_reader_set(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_receipt_reader_set(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_receipt_second_look(uuid, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_receipt_second_look(uuid, uuid, boolean, text) TO service_role;
