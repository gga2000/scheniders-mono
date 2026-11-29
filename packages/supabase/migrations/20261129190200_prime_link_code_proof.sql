-- Security audit 29 Nov 2026, D-01 (P1) and F-01 (P2), approved by Ali
-- (security-picks section 2).
--
-- D-01: a store linked an EXISTING Prime account by typing its phone or login,
-- and nothing proved the account was the store's. Now the store proves it
-- with a 6-digit code sent on WhatsApp to the phone ON the Prime account (the
-- merchant's phone1 in Prime's list, or its login when that is an Iraqi
-- mobile), with the same code system as signup. An account no code can go to
-- waits for our team.
-- F-01: staff approving a link to an account another store holds skipped the
-- holder check. The queue now names the holders, and sharing needs a super
-- admin and a written reason, enforced here in one transaction.
--
-- 1. prime_link_requests (server-only columns: no grant to anon or authenticated):
--      code_phone           where the store's code goes (the store sees it masked)
--      code_verified_login  the Prime login a right code proved, for this request
--      code_verified_at     when
--      approval_reason      what staff wrote when approving without a code, or sharing
--    New outcomes: needs_code (the store types the code), needs_review (no
--    code can go: no mobile on the account, or WhatsApp codes are off; our
--    team checks), code_locked (wrong codes were typed ten times for the
--    account in a day: no code goes, and only a super admin links it, after
--    phoning the number on the account).
-- 2. prime_link_codes: each code sent, as an HMAC bound to the request, the
--    account and the phone; 5 tries; it expires. Server-only.
-- 3. prime_link_code_check: checks the request's latest code, counts wrong
--    tries, and on the right one keeps the proof on the request. Ten wrong
--    tries on one Prime account, across its codes and stores, lock its codes
--    (prime_link_code_locked): the request waits as code_locked and no code
--    passes for the account. The count (prime_link_code_wrong_tries) holds
--    only codes made in the last 24 hours, so a store burning the tries
--    locks the owner out for a day at most; the owner's right code closes
--    the open codes before it to the same phone (or the very same login), in
--    every store, and starts the count again for those codes once none of
--    them can take a try.
-- 4. prime_link_request_holders: the stores already on each request's Prime
--    account, for the staff queue; prime_link_request_wrong_tries: the stores
--    that typed the wrong codes counted now, and whether they lock it.
-- 5. approve_prime_link_request: the staff approval, under one lock on the
--    account. _may_override (super admins) is needed to share an account
--    another store holds, to link one the store can still prove with its
--    code (any outcome but needs_review) without the code, and to link one
--    whose codes are locked (code_locked, or ten wrong tries counted now,
--    whatever the outcome says). Sharing, or linking without the code, needs
--    a written reason.
-- 6. link_prime_request: a store's own link of a new account needs our
--    create call sent (C-03) and the account Prime lists under the very
--    login we created (a phone match could be someone else's account).
--
-- The service-role checks take the strict form (B-03): auth.role() IS
-- DISTINCT FROM 'service_role' refuses a call with no request claims too.
-- Every caller is a service-role client (the merchant app's Prime route and
-- prime-sync cron, the admin console's approval).
--
-- APPLY ORDER: this migration first, at any time before the sec/prime
-- deploy; then 20261129190210 right after that deploy.
-- Backward compatible with the code on main: columns are nullable, the
-- outcome list only grows, the new functions are unused by main,
-- prime_account_taken is unchanged here (main relies on it counting every
-- open ask), and main links a new account only after its create call, under
-- the login it created. 20261129190210 holds the two changes main does not
-- meet: a store's own link of an existing account needs a code, and an
-- unproved ask no longer holds an account.
--
-- Rollback:
--   DROP FUNCTION public.approve_prime_link_request(uuid, integer, uuid, boolean, text);
--   DROP FUNCTION public.prime_link_request_wrong_tries(uuid[]);
--   DROP FUNCTION public.prime_link_request_holders(uuid[]);
--   DROP FUNCTION public.prime_link_code_locked(text);
--   DROP FUNCTION public.prime_link_code_failures(text);
--   DROP FUNCTION public.prime_link_code_wrong_tries(text);
--   DROP FUNCTION public.prime_link_code_check(uuid, uuid, text);
--   DROP TABLE public.prime_link_codes;
--   link_prime_request as in 20261116034713_prime_self_serve_connect.sql;
--   ALTER TABLE public.prime_link_requests DROP COLUMN code_phone, DROP COLUMN code_verified_login,
--     DROP COLUMN code_verified_at, DROP COLUMN approval_reason;
--   and the outcome check from 20261126173600_prime_new_merchant_requests.sql.

ALTER TABLE public.prime_link_requests
    ADD COLUMN IF NOT EXISTS code_phone text
        CONSTRAINT prime_link_requests_code_phone_check CHECK (code_phone IS NULL OR code_phone ~ '^07[0-9]{9}$'),
    ADD COLUMN IF NOT EXISTS code_verified_login text
        CONSTRAINT prime_link_requests_code_verified_login_check CHECK (code_verified_login IS NULL OR length(btrim(code_verified_login)) > 0),
    ADD COLUMN IF NOT EXISTS code_verified_at timestamptz,
    ADD COLUMN IF NOT EXISTS approval_reason text
        CONSTRAINT prime_link_requests_approval_reason_check CHECK (approval_reason IS NULL OR length(btrim(approval_reason)) BETWEEN 1 AND 500);

ALTER TABLE public.prime_link_requests DROP CONSTRAINT prime_link_requests_outcome_check;
ALTER TABLE public.prime_link_requests ADD CONSTRAINT prime_link_requests_outcome_check
    CHECK (outcome IN ('not_linked', 'shared_account', 'choose_shop', 'no_shop', 'prime_down', 'awaiting_approval',
                       'login_taken', 'create_failed', 'needs_code', 'needs_review', 'code_locked'));

COMMENT ON COLUMN public.prime_link_requests.code_phone IS
    'The phone on the Prime account the store asked for, where its link code goes (needs_code). Server-only; the store sees it masked.';
COMMENT ON COLUMN public.prime_link_requests.code_verified_login IS
    'The Prime login a right WhatsApp code proved for this request. A store links an existing account by itself only when this is its prime_login_id.';
COMMENT ON COLUMN public.prime_link_requests.approval_reason IS
    'What staff wrote when approving a link without a code proof, or to an account another store holds.';

CREATE TABLE IF NOT EXISTS public.prime_link_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES public.prime_link_requests(id) ON DELETE CASCADE,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    prime_login_id text NOT NULL CHECK (length(btrim(prime_login_id)) > 0),
    phone text NOT NULL CHECK (phone ~ '^07[0-9]{9}$'),
    code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
    attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    message_id text,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    verified_at timestamptz
);
CREATE INDEX IF NOT EXISTS prime_link_codes_request_created ON public.prime_link_codes (request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prime_link_codes_tenant_id_fk ON public.prime_link_codes (tenant_id);
-- Wrong tries are counted per Prime account, across stores.
CREATE INDEX IF NOT EXISTS prime_link_codes_account_key ON public.prime_link_codes (public.prime_merchant_key(prime_login_id));
-- The stores that had codes sent to one phone in the last day (staff alert).
CREATE INDEX IF NOT EXISTS prime_link_codes_phone_created ON public.prime_link_codes (phone, created_at DESC);
COMMENT ON TABLE public.prime_link_codes IS
    'WhatsApp codes a store asked for to prove it owns the Prime account it links (D-01). Only an HMAC of the code is kept, bound to the request, the account and the phone. Server-only.';
ALTER TABLE public.prime_link_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prime_link_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.prime_link_codes TO service_role;

-- 3. Wrong tries on one Prime account, across its codes and stores, by store.
-- Only codes made in the last 24 hours count: whoever burns the tries locks
-- the account for a day at most. A right code starts the count again for the
-- codes made before it to the same phone, or for the very same login, that
-- could take no more tries by then (closed when it passed, expired, or
-- themselves proved): a right code on another Prime login that only shares
-- the key (another account, another phone) leaves this account's count
-- alone, and a code still open after it (one sent while it was being
-- checked) keeps counting. prime_link_code_check closes those earlier codes
-- when the right code passes, so no try on a wiped code goes uncounted.
CREATE OR REPLACE FUNCTION public.prime_link_code_wrong_tries(_login text)
RETURNS TABLE(tenant_id uuid, wrong integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT c.tenant_id, sum(c.attempts)::integer
    FROM public.prime_link_codes c
    WHERE public.prime_merchant_key(c.prime_login_id) = public.prime_merchant_key(_login)
      AND c.attempts > 0
      AND c.created_at > now() - interval '24 hours'
      AND NOT EXISTS (
            SELECT 1 FROM public.prime_link_codes v
            WHERE public.prime_merchant_key(v.prime_login_id) = public.prime_merchant_key(_login)
              AND v.verified_at > c.created_at
              AND (v.phone = c.phone OR v.prime_login_id = c.prime_login_id)
              AND (c.expires_at <= v.verified_at OR c.verified_at <= v.verified_at)
          )
    GROUP BY c.tenant_id
$function$;

REVOKE ALL ON FUNCTION public.prime_link_code_wrong_tries(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_code_wrong_tries(text) TO service_role;

-- All of them, for the account.
CREATE OR REPLACE FUNCTION public.prime_link_code_failures(_login text)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(sum(w.wrong), 0)::integer FROM public.prime_link_code_wrong_tries(_login) w
$function$;

REVOKE ALL ON FUNCTION public.prime_link_code_failures(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_code_failures(text) TO service_role;

-- Ten of them lock the account's codes: none is sent, none passes, and only a
-- super admin links a store to it without a proof. The one place the limit lives.
CREATE OR REPLACE FUNCTION public.prime_link_code_locked(_login text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT public.prime_link_code_failures(_login) >= 10
$function$;

REVOKE ALL ON FUNCTION public.prime_link_code_locked(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_code_locked(text) TO service_role;

-- The store types the code. 'ok' once, for the latest unexpired code of this
-- request, sent to the phone and for the account the request names now; it
-- closes the account's other open codes that the right code resets (same
-- phone, or the very same login), in every store, so a try typed on one of
-- them later is never left out of the count.
-- 'account_locked': the account's codes are locked (prime_link_code_locked),
-- so the request waits as code_locked and no code passes for it.
-- Locks: the request, then the account (every check, approval and link on
-- the account waits there), then the code rows, so the 'ok' branch can close
-- other stores' codes without waiting on a check that holds one.
-- A code is open while expires_at is after clock_timestamp(), read after the
-- account lock: now() is when this call's transaction began, which can be
-- before a right code that closed the code (expires_at = its now()) while
-- this call waited for the lock.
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

    IF public.prime_link_code_locked(_req.prime_login_id) THEN
        UPDATE public.prime_link_requests SET outcome = 'code_locked', checked_at = now() WHERE id = _req.id;
        RETURN 'account_locked';
    END IF;

    IF _code.attempts >= c_max_attempts THEN
        RETURN 'locked';
    END IF;

    IF _code.code_hash <> _code_hash THEN
        UPDATE public.prime_link_codes SET attempts = attempts + 1 WHERE id = _code.id;
        IF public.prime_link_code_locked(_req.prime_login_id) THEN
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

-- 4. For the staff queue: the other stores on each request's Prime account.
-- how: linked (a live link), holds (an open request that proved it, or the
-- new account we made for it), asked (an open request with no proof yet).
CREATE OR REPLACE FUNCTION public.prime_link_request_holders(_request_ids uuid[])
RETURNS TABLE(request_id uuid, tenant_id uuid, business_name text, slug text, how text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT r.id, c.tenant_id, t.business_name, t.slug, 'linked'::text
    FROM public.prime_link_requests r
    JOIN public.prime_connections c
      ON c.merchant_key = public.prime_merchant_key(r.prime_login_id) AND c.tenant_id <> r.tenant_id
    LEFT JOIN public.tenants t ON t.id = c.tenant_id
    WHERE r.id = ANY(_request_ids) AND r.prime_login_id IS NOT NULL
    UNION ALL
    SELECT r.id, o.tenant_id, t.business_name, t.slug,
           CASE
               WHEN (o.code_verified_login IS NOT NULL
                     AND public.prime_merchant_key(o.code_verified_login) = public.prime_merchant_key(o.prime_login_id))
                    OR (o.kind = 'new' AND o.create_sent_at IS NOT NULL
                        AND public.prime_merchant_key(o.new_login_id) = public.prime_merchant_key(o.prime_login_id))
                   THEN 'holds'
               ELSE 'asked'
           END
    FROM public.prime_link_requests r
    JOIN public.prime_link_requests o
      ON o.linked_at IS NULL
     AND o.tenant_id <> r.tenant_id
     AND o.prime_login_id IS NOT NULL
     AND public.prime_merchant_key(o.prime_login_id) = public.prime_merchant_key(r.prime_login_id)
    LEFT JOIN public.tenants t ON t.id = o.tenant_id
    WHERE r.id = ANY(_request_ids) AND r.prime_login_id IS NOT NULL
$function$;

REVOKE ALL ON FUNCTION public.prime_link_request_holders(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_request_holders(uuid[]) TO service_role;

-- For the staff queue: the stores that typed the wrong codes counted now on
-- each request's Prime account (prime_link_code_wrong_tries), and whether
-- those lock its codes.
CREATE OR REPLACE FUNCTION public.prime_link_request_wrong_tries(_request_ids uuid[])
RETURNS TABLE(request_id uuid, tenant_id uuid, business_name text, slug text, wrong integer, account_locked boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT r.id, w.tenant_id, t.business_name, t.slug, w.wrong, public.prime_link_code_locked(r.prime_login_id)
    FROM public.prime_link_requests r
    CROSS JOIN LATERAL public.prime_link_code_wrong_tries(r.prime_login_id) w
    LEFT JOIN public.tenants t ON t.id = w.tenant_id
    WHERE r.id = ANY(_request_ids) AND r.prime_login_id IS NOT NULL
$function$;

REVOKE ALL ON FUNCTION public.prime_link_request_wrong_tries(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prime_link_request_wrong_tries(uuid[]) TO service_role;

-- 6. The link itself (live body of 20261116034713 plus the new-account guard).
CREATE OR REPLACE FUNCTION public.link_prime_request(_request_id uuid, _shop_id integer DEFAULT NULL::integer, _approved_by uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _req public.prime_link_requests%ROWTYPE;
    _key text;
    _shop integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'link_prime_request is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO _req FROM public.prime_link_requests WHERE id = _request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _req.linked_at IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_linked');
    END IF;
    IF _req.prime_login_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_resolved');
    END IF;
    -- A new account is the store's only once our create call went out (C-03),
    -- and only the account under the very login we created: a login Prime
    -- listed before that, or an account found by its phone, is someone else's.
    IF _approved_by IS NULL AND _req.kind = 'new' AND (
        _req.create_sent_at IS NULL
        OR _req.new_login_id IS NULL
        OR public.prime_merchant_key(_req.prime_login_id) <> public.prime_merchant_key(_req.new_login_id)
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_created');
    END IF;

    _shop := coalesce(_shop_id, _req.prime_shop_id);
    IF _shop IS NULL OR _shop <= 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_shop');
    END IF;
    -- A shop the store picks must be one Prime listed for this account.
    IF _shop_id IS NOT NULL AND _shop_id IS DISTINCT FROM _req.prime_shop_id AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(coalesce(_req.prime_shops, '[]'::jsonb)) AS s(shop)
        WHERE s.shop ->> 'id' = _shop_id::text
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'unknown_shop');
    END IF;

    _key := public.prime_merchant_key(_req.prime_login_id);
    PERFORM pg_advisory_xact_lock(hashtextextended('prime_link:' || _key, 0));

    -- The store itself cannot take a Prime account another store uses or has
    -- asked for: that is our team's call.
    IF _approved_by IS NULL AND public.prime_account_taken(_req.tenant_id, _req.prime_login_id) THEN
        UPDATE public.prime_link_requests
        SET outcome = 'shared_account', checked_at = now()
        WHERE id = _req.id;
        RETURN jsonb_build_object('success', false, 'error', 'shared_account');
    END IF;

    INSERT INTO public.prime_connections (tenant_id, merchant_login_id, shop_id, is_active)
    VALUES (_req.tenant_id, _req.prime_login_id, _shop, true)
    ON CONFLICT (tenant_id) DO UPDATE SET
        merchant_login_id = EXCLUDED.merchant_login_id,
        shop_id = EXCLUDED.shop_id,
        is_active = true,
        last_error = NULL,
        -- Another Prime account starts its own payment history.
        last_payment_id = CASE
            WHEN public.prime_connections.merchant_key = _key
                THEN public.prime_connections.last_payment_id
        END,
        updated_at = now();

    UPDATE public.prime_link_requests
    SET linked_at = now(), linked_by = _approved_by, prime_shop_id = _shop, outcome = NULL, checked_at = now()
    WHERE id = _req.id;

    INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
    VALUES (_req.tenant_id, 'prime.link_done', 'delivery', 'tenant', NULL, '{}'::jsonb, 'high', 'prime.link_done:' || _req.id);

    RETURN jsonb_build_object('success', true, 'tenant_id', _req.tenant_id, 'shop_id', _shop);
END
$function$;

REVOKE ALL ON FUNCTION public.link_prime_request(uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_prime_request(uuid, integer, uuid) TO service_role;

-- 5. Staff approve an existing-account link from the console. The holder
-- check, the reason and the link happen under one lock on the account, so a
-- store that takes the account meanwhile is seen. _may_override is the
-- console's super admin right: sharing an account another store holds,
-- linking without the code an account the store can still prove, and
-- linking one whose codes are locked (someone typed wrong codes ten times:
-- the super admin phones the number on the account first). Only an account
-- no code can reach, needs_review and not locked, is any staff member's call.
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

    _shared := public.prime_account_taken(_req.tenant_id, _req.prime_login_id);
    IF _shared AND NOT coalesce(_may_override, false) THEN
        RETURN jsonb_build_object('success', false, 'error', 'shared_account');
    END IF;
    _proven := _req.code_verified_login IS NOT NULL
        AND public.prime_merchant_key(_req.code_verified_login) = public.prime_merchant_key(_req.prime_login_id);
    _wrong := public.prime_link_code_failures(_req.prime_login_id);
    _locked := _req.outcome IS NOT DISTINCT FROM 'code_locked' OR public.prime_link_code_locked(_req.prime_login_id);
    IF NOT _proven AND NOT coalesce(_may_override, false) THEN
        -- Wrong codes typed ten times, whatever the outcome says: a super admin phones the owner.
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
