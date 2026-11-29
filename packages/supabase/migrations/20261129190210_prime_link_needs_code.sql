-- Security audit 29 Nov 2026, D-01 (P1), part 2 of 2: the database itself
-- refuses a store's own link to an EXISTING Prime account until a WhatsApp
-- code to the phone on that account proved it (code_verified_login, kept by
-- prime_link_code_check in 20261129190200). Staff approvals
-- (approve_prime_link_request, which passes _approved_by) are not affected.
--
-- NOT backward compatible with the code on main: that code links an existing
-- account straight after Prime lists it, with no code, so from this migration
-- until the code of sec/prime is deployed a store's own link of an existing
-- account is refused (the Prime page answers "could not reach us", the cron
-- reports each refused request). Nothing is linked wrongly in that window.
-- Apply it right after the deploy, or accept that window.
--
-- Rollback: link_prime_request as in 20261129190200_prime_link_code_proof.sql.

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
    IF coalesce(auth.role(), 'service_role') <> 'service_role' THEN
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
    -- A new account is the store's only once our create call went out (C-03):
    -- a login Prime listed before that belongs to someone else.
    IF _approved_by IS NULL AND _req.kind = 'new' AND _req.create_sent_at IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_created');
    END IF;
    -- An existing account is the store's only once a code sent to the phone
    -- on that account came back right (D-01). Knowing its phone is not enough.
    IF _approved_by IS NULL AND _req.kind = 'existing' AND (
        _req.code_verified_login IS NULL
        OR public.prime_merchant_key(_req.code_verified_login) <> public.prime_merchant_key(_req.prime_login_id)
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'needs_code');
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
    -- proved: that is our team's call.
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
