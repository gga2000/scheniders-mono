-- A receipt that was already credited cannot be credited again, unless a super
-- admin says why (Ali's rule, 30 Nov; security audit round 4, MD-03).
--
-- Before: the console showed a warning when another receipt carried the same
-- transfer number or the same file, and staff could still press Add. The file
-- hash was worked out by the shop's browser and sent as given, so a shop that
-- re-sent an old receipt could send any hash it liked and the warning never
-- showed.
--
-- Now decide_wallet_topup_request refuses to approve a receipt when another,
-- already approved receipt (any shop) has
--   * the transfer number staff typed on this one, or
--   * the same file: this receipt's file hash, read by the console's server
--     from the stored file when staff press Add (the new _file_sha256), against
--     the file hash kept on every approved receipt and the browser's hash on
--     older ones.
-- The answer is 'repeat_receipt' with the earlier receipts, and nothing is
-- credited. A receipt that was only refused, or is still waiting, does not
-- block: a shop whose receipt was refused sends the real one again, often with
-- the same number. A super admin can approve it anyway with a reason of 3 to
-- 300 characters (_override_reason); admin_users must say super admin, the
-- console's flag alone is not enough. The reason is kept as a team note on the
-- receipt, and the console puts it in the staff log.
--
-- Two receipts with the same number or file approved at the same moment would
-- both pass the check, so the check runs under a transaction lock on the
-- number and on the file hash: the second waits, then sees the first.
--
-- The console that is live when this is applied does not send the new
-- parameters: its approvals use the browser's hash and the typed number, which
-- is the check the console showed before, now enforced.
--
-- The hash is also kept on the approved receipt (file_sha256), so a later
-- receipt of the same file is found even if its own browser hash was made up.
-- No receipt exists yet on the live database (checked 30 Nov).
--
-- The new body is the live one (md5 of the source checked equal to
-- 20261130031531_staff_actor_checks_round4.sql) with those lines added. The
-- signature gains two parameters with defaults, so the old six-argument form
-- is dropped: a call that names six arguments finds the new function.

ALTER TABLE public.wallet_topup_requests
    ADD COLUMN IF NOT EXISTS file_sha256 text
    CONSTRAINT wallet_topup_requests_file_sha256_check CHECK (file_sha256 ~ '^[0-9a-f]{64}$');

COMMENT ON COLUMN public.wallet_topup_requests.file_sha256 IS
    'SHA-256 (hex) of the receipt file, read from storage by the staff console when the receipt was approved. receipt_sha256 is the shop browser''s own figure and is not trusted. Staff only; the shop has no grant on this column.';

CREATE INDEX IF NOT EXISTS wallet_topup_requests_file_sha256
    ON public.wallet_topup_requests (file_sha256) WHERE file_sha256 IS NOT NULL;

DROP FUNCTION IF EXISTS public.decide_wallet_topup_request(uuid, boolean, uuid, integer, text, boolean);

CREATE FUNCTION public.decide_wallet_topup_request(_request_id uuid, _approve boolean, _admin_id uuid, _amount integer DEFAULT NULL::integer, _reason text DEFAULT NULL::text, _may_add_more boolean DEFAULT false, _file_sha256 text DEFAULT NULL::text, _override_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _req public.wallet_topup_requests%ROWTYPE;
    _credit integer;
    _why text := nullif(btrim(_reason), '');
    _topup jsonb;
    _no integer;
    _email text;
    _is_super boolean;
    _hash text;
    _transfer_no text;
    _repeats jsonb;
    _override text := nullif(btrim(_override_reason), '');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'decide_wallet_topup_request is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _admin_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'admin_required');
    END IF;
    -- Who decides comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_id, ARRAY['super_admin', 'support_staff']);
    _is_super := EXISTS (
        SELECT 1 FROM public.admin_users a
         WHERE a.user_id = _admin_id AND a.is_active AND a.admin_role = 'super_admin');
    -- More than the receipt is a plain top-up: the console's flag and
    -- admin_users must both say super admin.
    _may_add_more := _may_add_more IS TRUE AND _is_super;

    SELECT * INTO _req FROM public.wallet_topup_requests WHERE id = _request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _req.decided_at IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided', 'outcome', _req.outcome);
    END IF;

    IF _approve THEN
        _credit := coalesce(_amount, _req.amount_iqd);
        IF _credit NOT BETWEEN 1000 AND 10000000 THEN
            RETURN jsonb_build_object('success', false, 'error', 'bad_amount');
        END IF;
        -- More than the shop said it sent is a plain top-up: super admins only.
        IF _credit > _req.amount_iqd AND _may_add_more IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', 'over_asked');
        END IF;

        -- A receipt already credited on another request is not credited again.
        IF _file_sha256 IS NOT NULL AND _file_sha256 !~ '^[0-9a-f]{64}$' THEN
            RETURN jsonb_build_object('success', false, 'error', 'bad_file_hash');
        END IF;
        _hash := coalesce(_file_sha256, _req.receipt_sha256);
        SELECT c.transfer_no INTO _transfer_no FROM public.wallet_topup_checks c WHERE c.request_id = _req.id;
        -- One at a time per number and per file, always in this order: the
        -- second approval of the same receipt waits here, then sees the first.
        IF _transfer_no IS NOT NULL THEN
            PERFORM pg_advisory_xact_lock(hashtextextended('topup_transfer_no:' || _transfer_no, 0));
        END IF;
        IF _hash IS NOT NULL THEN
            PERFORM pg_advisory_xact_lock(hashtextextended('topup_file_sha256:' || _hash, 0));
        END IF;
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', o.id,
                   'display_id', t.display_id,
                   'business_name', t.business_name,
                   'amount_iqd', o.amount_iqd,
                   'credited_iqd', o.credited_iqd,
                   'decided_at', o.decided_at,
                   'same_shop', o.tenant_id = _req.tenant_id,
                   'same_transfer_no', _transfer_no IS NOT NULL AND oc.transfer_no = _transfer_no,
                   'same_file', _hash IS NOT NULL AND (o.file_sha256 = _hash OR o.receipt_sha256 = _hash))
                 ORDER BY o.decided_at DESC), '[]'::jsonb)
          INTO _repeats
          FROM public.wallet_topup_requests o
          JOIN public.tenants t ON t.id = o.tenant_id
          LEFT JOIN public.wallet_topup_checks oc ON oc.request_id = o.id
         WHERE o.id <> _req.id
           AND o.outcome = 'approved'
           AND ((_transfer_no IS NOT NULL AND oc.transfer_no = _transfer_no)
                OR (_hash IS NOT NULL AND (o.file_sha256 = _hash OR o.receipt_sha256 = _hash)));
        IF jsonb_array_length(_repeats) > 0 THEN
            IF _override IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'repeat_receipt',
                                          'repeats', _repeats, 'can_override', _is_super);
            ELSIF _is_super IS NOT TRUE THEN
                RETURN jsonb_build_object('success', false, 'error', 'override_needs_super_admin', 'repeats', _repeats);
            ELSIF char_length(_override) NOT BETWEEN 3 AND 300 THEN
                RETURN jsonb_build_object('success', false, 'error', 'override_reason_required', 'repeats', _repeats);
            END IF;
        ELSE
            -- Nothing to approve over: a reason sent anyway is not kept.
            _override := NULL;
        END IF;

        _topup := public.admin_topup_wallet(
            _req.tenant_id, _credit,
            CASE _req.method WHEN 'zain_cash' THEN 'Top-up by Zain Cash' ELSE 'Top-up by Qi' END,
            _admin_id, _req.method, 'topup_request:' || _req.id::text);
        IF coalesce((_topup->>'success')::boolean, false) IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', coalesce(_topup->>'error', 'topup_failed'));
        END IF;
        _no := nextval('public.payment_receipt_no_seq');
    ELSIF _why IS NULL OR char_length(_why) NOT BETWEEN 3 AND 300 THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_required');
    END IF;

    UPDATE public.wallet_topup_requests
       SET decided_at = now(), decided_by = _admin_id,
           outcome = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
           credited_iqd = CASE WHEN _approve THEN _credit END,
           receipt_no = _no,
           reject_reason = CASE WHEN _approve THEN NULL ELSE _why END,
           file_sha256 = CASE WHEN _approve THEN _file_sha256 END
     WHERE id = _req.id;

    IF _override IS NOT NULL THEN
        INSERT INTO public.wallet_topup_notes (request_id, admin_user_id, admin_name, body, client_request_id)
        VALUES (_req.id, _admin_id, left(_email, 120),
                left('Approved although the transfer number or the file was already credited on another receipt: ' || _override, 500),
                gen_random_uuid());
    END IF;

    INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
    VALUES (_req.tenant_id,
            CASE WHEN _approve THEN 'wallet.topup_approved' ELSE 'wallet.topup_rejected' END,
            'finance', 'tenant', NULL,
            CASE WHEN _approve
                 THEN jsonb_build_object('amount', _credit, 'asked', _req.amount_iqd, 'receipt_no', _no)
                 ELSE jsonb_build_object('amount', _req.amount_iqd, 'reason', _why) END,
            'high', 'wallet.topup:' || _req.id::text);

    RETURN jsonb_build_object(
        'success', true,
        'outcome', CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
        'credited', _credit,
        'receipt_no', _no,
        'new_balance', _topup->'new_balance',
        'overridden', _override IS NOT NULL);
END;
$function$;

REVOKE ALL ON FUNCTION public.decide_wallet_topup_request(uuid, boolean, uuid, integer, text, boolean, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_wallet_topup_request(uuid, boolean, uuid, integer, text, boolean, text, text) TO service_role;
