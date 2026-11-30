-- Security round 4 (30 Nov 2026), lane prime. A "now" migration: backward
-- compatible with the code on main (cc28e25b), so it can go live before the
-- r4/prime deploy. Bodies start from live (pg_get_functiondef, 30 Nov).
--
-- 1. D-01 rest (also Staff N1, TI-R3-02), part 1 of 2.
--    approve_prime_link_request no longer takes the console's word that the
--    approver is a super admin: every override (sharing an account another
--    store holds, linking one whose codes are locked, linking without its
--    code one a code can still reach) needs the passed _may_override AND an
--    active admin_users row with admin_role 'super_admin' for _approved_by.
--    Main passes _may_override only for super admins, so its approvals are
--    unchanged. Part 2, 20261130100190 (after the deploy), makes every link
--    of an existing account the store did not prove a super admin's, with a
--    reason of 10 characters or more.
--
-- 2. TI-R3-03: other stores can no longer lock a store out of proving an
--    account with their wrong codes. Wrong tries count per (account, asking
--    store), under a higher ceiling for the account as a whole:
--      5 a code       unchanged. A code is six random digits and takes five
--                     tries, so any one code is guessed with at most 5
--                     chances in a million, whoever types.
--      10 a store     a store's own room on one account in 24 hours, counted
--                     on its own codes only: two codes' worth, the room the
--                     whole account had before. At 10 that store's codes for
--                     the account lock (its request waits as code_locked for
--                     a super admin); every other store keeps its own room.
--      30 an account  all stores together in 24 hours: three stores' full
--                     room. It caps the guesses at one account's codes at 30
--                     a day (it was 10), however many stores type, so a
--                     store opening more stores gains nothing past it. Two
--                     other stores spending all their tries leave the owner
--                     all of its own; locking the owner out takes three, each
--                     a store with its own signed-in admin, and each store's
--                     lock alerts staff with the stores named.
--    The sends follow the same rule in the merchant app's route (a store's
--    own 3 codes a day to a phone; 9 a day to the phone from all stores).
--    A right code still starts the count again for the codes before it to
--    its phone or its very same login, in every store (20261129211322).
--    prime_link_code_locked_for(_login, _tenant_id) is the new check, and
--    the one place both limits live; prime_link_code_locked(_login), which
--    main calls, now answers the account's ceiling (locked for every store).
--    Main still sends a code to a store locked by its own ten (bounded by
--    that store's 3 a day), and prime_link_code_check refuses it as
--    account_locked, which main already handles.
--    prime_link_request_wrong_tries keeps its columns: account_locked now
--    says whether the request's own store is locked out of the account.
--
-- The service-role check of approve_prime_link_request and
-- prime_link_code_check keeps the strict form (B-03). Grants as before;
-- the new function is service-role only.
--
-- Rollback: prime_link_code_locked, prime_link_code_check,
--   prime_link_request_wrong_tries and approve_prime_link_request as in
--   20261129211322_prime_link_code_proof.sql;
--   DROP FUNCTION public.prime_link_code_locked_for(text, uuid);

-- 2. The lock, for one asking store: its own ten wrong tries on the account,
-- or thirty on the account by all stores. With no store (NULL), only the
-- account's ceiling.
CREATE OR REPLACE FUNCTION public.prime_link_code_locked_for(_login text, _tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(sum(w.wrong), 0) >= 30
        OR coalesce(sum(w.wrong) FILTER (WHERE w.tenant_id = _tenant_id), 0) >= 10
    FROM public.prime_link_code_wrong_tries(_login) w
$function$;

REVOKE ALL ON FUNCTION public.prime_link_code_locked_for(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_code_locked_for(text, uuid) TO service_role;

-- The account's codes locked for every store: its ceiling alone.
CREATE OR REPLACE FUNCTION public.prime_link_code_locked(_login text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT public.prime_link_code_locked_for(_login, NULL)
$function$;

REVOKE ALL ON FUNCTION public.prime_link_code_locked(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_code_locked(text) TO service_role;

-- The store types the code (live body; the lock is now this store's).
CREATE OR REPLACE FUNCTION public.prime_link_code_check(_request_id uuid, _tenant_id uuid, _code_hash text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _req public.prime_link_requests%ROWTYPE;
    _code public.prime_link_codes%ROWTYPE;
    c_max_attempts CONSTANT smallint := 5;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'prime_link_code_check is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO _req FROM public.prime_link_requests
    WHERE id = _request_id AND tenant_id = _tenant_id AND kind = 'existing' AND linked_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN 'not_open';
    END IF;
    IF _req.prime_login_id IS NULL THEN
        RETURN 'expired';
    END IF;

    -- One count per account: tries from every store wait on the same lock.
    PERFORM pg_advisory_xact_lock(hashtextextended('prime_link:' || public.prime_merchant_key(_req.prime_login_id), 0));

    SELECT * INTO _code FROM public.prime_link_codes
    WHERE request_id = _req.id
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    -- No code, a spent or old one, or one for another phone or account than
    -- the request names now: the store asks for a new one.
    IF NOT FOUND
        OR _code.tenant_id <> _req.tenant_id
        OR _code.verified_at IS NOT NULL
        OR _code.expires_at <= clock_timestamp()
        OR _req.code_phone IS DISTINCT FROM _code.phone
        OR public.prime_merchant_key(_code.prime_login_id) <> public.prime_merchant_key(_req.prime_login_id) THEN
        RETURN 'expired';
    END IF;

    -- This store's own ten, or thirty on the account: no code passes for it.
    IF public.prime_link_code_locked_for(_req.prime_login_id, _req.tenant_id) THEN
        UPDATE public.prime_link_requests SET outcome = 'code_locked', checked_at = now() WHERE id = _req.id;
        RETURN 'account_locked';
    END IF;

    IF _code.attempts >= c_max_attempts THEN
        RETURN 'locked';
    END IF;

    IF _code.code_hash <> _code_hash THEN
        UPDATE public.prime_link_codes SET attempts = attempts + 1 WHERE id = _code.id;
        IF public.prime_link_code_locked_for(_req.prime_login_id, _req.tenant_id) THEN
            UPDATE public.prime_link_requests SET outcome = 'code_locked', checked_at = now() WHERE id = _req.id;
            RETURN 'account_locked';
        END IF;
        RETURN CASE WHEN _code.attempts + 1 >= c_max_attempts THEN 'locked' ELSE 'wrong' END;
    END IF;

    UPDATE public.prime_link_codes SET verified_at = now() WHERE id = _code.id;
    -- The codes this right code resets close with it, in every store.
    UPDATE public.prime_link_codes
    SET expires_at = now()
    WHERE id <> _code.id
      AND verified_at IS NULL
      AND expires_at > now()
      AND public.prime_merchant_key(prime_login_id) = public.prime_merchant_key(_code.prime_login_id)
      AND (phone = _code.phone OR prime_login_id = _code.prime_login_id);
    UPDATE public.prime_link_requests
    SET code_verified_login = _code.prime_login_id, code_verified_at = now()
    WHERE id = _req.id;
    RETURN 'ok';
END
$function$;

REVOKE ALL ON FUNCTION public.prime_link_code_check(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_code_check(uuid, uuid, text) TO service_role;

-- For the staff queue: the stores that typed the wrong codes counted now on
-- each request's Prime account, and whether the request's own store is
-- locked out of its codes (its own ten, or thirty on the account).
CREATE OR REPLACE FUNCTION public.prime_link_request_wrong_tries(_request_ids uuid[])
RETURNS TABLE(request_id uuid, tenant_id uuid, business_name text, slug text, wrong integer, account_locked boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT r.id, w.tenant_id, t.business_name, t.slug, w.wrong, public.prime_link_code_locked_for(r.prime_login_id, r.tenant_id)
    FROM public.prime_link_requests r
    CROSS JOIN LATERAL public.prime_link_code_wrong_tries(r.prime_login_id) w
    LEFT JOIN public.tenants t ON t.id = w.tenant_id
    WHERE r.id = ANY(_request_ids) AND r.prime_login_id IS NOT NULL
$function$;

REVOKE ALL ON FUNCTION public.prime_link_request_wrong_tries(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_request_wrong_tries(uuid[]) TO service_role;

-- 1. Staff approve an existing-account link from the console (live body).
-- _super is the super admin right, decided here: the flag the console passes
-- (override_prime_link) and an active super admin row for the approver.
-- It is needed to share an account another store holds, to link without the
-- code an account the store can still prove (any outcome but needs_review),
-- and to link one whose codes are locked for this store.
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
    IF NOT _proven AND NOT _super THEN
        -- Wrong codes locked this store out, whatever the outcome says: a super admin phones the owner.
        IF _locked THEN
            RETURN jsonb_build_object('success', false, 'error', 'code_locked', 'wrong_tries', _wrong);
        END IF;
        -- A code can still reach the owner: they prove it, or a super admin decides.
        IF _req.outcome IS DISTINCT FROM 'needs_review' THEN
            RETURN jsonb_build_object('success', false, 'error', 'needs_code');
        END IF;
    END IF;
    IF (_shared OR NOT _proven) AND _why IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_required');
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
