-- Security round 4 (30 Nov 2026), lane prime. AFTER DEPLOY: apply right
-- after the r4/prime code is deployed, after 20261130100100.
--
-- D-01 rest (also Staff N1, TI-R3-02), part 2 of 2. While the WhatsApp code
-- switch is off (live: no admin_settings 'signup_whatsapp' row), or the Prime
-- account has no mobile, every unproven existing-account link waits as
-- needs_review, and any staff member with link_prime (support staff too)
-- could link it with a 3-character reason. A store that talked a support
-- person into it got another merchant's Prime parcels and money statements.
-- Now an existing-account link the store did not prove with its code
-- (code_verified_login not this account) is a super admin's, whatever the
-- outcome: _may_override passed AND an active admin_users row with
-- admin_role 'super_admin' for _approved_by (20261130100100). A refused
-- needs_review answers super_admin_required. Its reason is 10 characters or
-- more (reason_too_short): who answered on the Prime account's number and
-- what they confirmed, not "ok". A link the store proved, or a share of a
-- proved account, keeps the old rule (any non-empty reason for a share).
--
-- NOT backward compatible with the console on main: it offers support staff
-- Approve on a needs_review request and takes a 3-character reason. From
-- this migration until the r4/prime console is deployed, such an approval is
-- refused ("Could not link"); nothing is linked wrongly in that window.
--
-- Rollback: approve_prime_link_request as in
--   20261130100100_prime_link_store_counts_super_admin.sql.

CREATE OR REPLACE FUNCTION public.approve_prime_link_request(
    _request_id uuid,
    _shop_id integer,
    _approved_by uuid,
    _may_override boolean,
    _reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _req public.prime_link_requests%ROWTYPE;
    _why text := nullif(btrim(coalesce(_reason, '')), '');
    -- The shortest reason for a link without the code proof.
    c_unproven_reason_min CONSTANT integer := 10;
    _super boolean;
    _shared boolean;
    _proven boolean;
    _wrong integer;
    _locked boolean;
    _answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'approve_prime_link_request is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _approved_by IS NULL THEN
        RAISE EXCEPTION 'approve_prime_link_request needs the staff member who approves' USING ERRCODE = '22023';
    END IF;
    IF _why IS NOT NULL AND length(_why) > 500 THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_too_long');
    END IF;

    SELECT * INTO _req FROM public.prime_link_requests WHERE id = _request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _req.linked_at IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_linked');
    END IF;
    IF _req.kind <> 'existing' THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_existing');
    END IF;
    IF _req.prime_login_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_resolved');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('prime_link:' || public.prime_merchant_key(_req.prime_login_id), 0));

    -- The super admin right, decided here: the flag the console passes
    -- (override_prime_link) and an active super admin row for the approver.
    _super := coalesce(_may_override, false) AND EXISTS (
        SELECT 1 FROM public.admin_users a
        WHERE a.user_id = _approved_by AND a.is_active AND a.admin_role = 'super_admin'
    );
    _shared := public.prime_account_taken(_req.tenant_id, _req.prime_login_id);
    IF _shared AND NOT _super THEN
        RETURN jsonb_build_object('success', false, 'error', 'shared_account');
    END IF;
    _proven := _req.code_verified_login IS NOT NULL
        AND public.prime_merchant_key(_req.code_verified_login) = public.prime_merchant_key(_req.prime_login_id);
    _wrong := public.prime_link_code_failures(_req.prime_login_id);
    _locked := _req.outcome IS NOT DISTINCT FROM 'code_locked'
        OR public.prime_link_code_locked_for(_req.prime_login_id, _req.tenant_id);
    -- No code proof: only a super admin links it. The error says why, for the console.
    IF NOT _proven AND NOT _super THEN
        -- Wrong codes locked this store out: a super admin phones the owner.
        IF _locked THEN
            RETURN jsonb_build_object('success', false, 'error', 'code_locked', 'wrong_tries', _wrong);
        END IF;
        -- A code can still reach the owner: they prove it, or a super admin decides.
        IF _req.outcome IS DISTINCT FROM 'needs_review' THEN
            RETURN jsonb_build_object('success', false, 'error', 'needs_code');
        END IF;
        -- No code can reach the account (codes off, or no mobile on it): a super admin phones the owner.
        RETURN jsonb_build_object('success', false, 'error', 'super_admin_required');
    END IF;
    IF (_shared OR NOT _proven) AND _why IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_required');
    END IF;
    IF NOT _proven AND length(_why) < c_unproven_reason_min THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_too_short', 'reason_min', c_unproven_reason_min);
    END IF;

    _answer := public.link_prime_request(_request_id, _shop_id, _approved_by);
    IF coalesce((_answer ->> 'success')::boolean, false) THEN
        UPDATE public.prime_link_requests SET approval_reason = _why WHERE id = _request_id;
    END IF;
    RETURN _answer || jsonb_build_object('shared', _shared, 'proven', _proven, 'code_locked', _locked, 'wrong_tries', _wrong);
END
$function$;

REVOKE ALL ON FUNCTION public.approve_prime_link_request(uuid, integer, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_prime_link_request(uuid, integer, uuid, boolean, text) TO service_role;
