-- Security audit of the week's changes (29 Nov 2026).
--
-- 1. refund_custom_whatsapp_template paid the 15,000 IQD back for any row
--    not refunded yet, whatever its status; only its revoke kept it from a
--    shop. It now refunds only a message that never went live (withdrawn,
--    declined, rejected), so a later grant slip cannot refund a live one.
-- 2. next_order_number dated numbers by the UTC day; it now uses the Baghdad
--    day. Numbers stay unique: a new day prefix gets its own counter row.
--    Body otherwise as 20261122184156_order_number_past_999.sql.

CREATE OR REPLACE FUNCTION public.refund_custom_whatsapp_template(_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.whatsapp_custom_templates;
    _res jsonb;
BEGIN
    SELECT * INTO _row FROM public.whatsapp_custom_templates WHERE id = _id FOR UPDATE;
    IF NOT FOUND OR _row.refunded_at IS NOT NULL THEN
        RETURN;
    END IF;
    -- Money back only for a message that never went live: the shop took it
    -- back, or staff or Meta turned it down. Both callers set that status
    -- first; any other caller is refused rather than trusted.
    IF _row.status NOT IN ('withdrawn', 'declined', 'rejected') THEN
        RAISE EXCEPTION 'custom WhatsApp message % is %, not refundable', _id, _row.status USING ERRCODE = '22023';
    END IF;
    IF _row.price_iqd > 0 THEN
        _res := public.refund_wallet_charge_core(_row.tenant_id, _row.price_iqd,
                                                 'Custom WhatsApp message ' || _row.purpose || ' refunded',
                                                 'custom_wa_refund:' || _row.id::text);
        IF NOT coalesce((_res ->> 'success')::boolean, false) THEN
            RAISE EXCEPTION 'refund of custom WhatsApp message % failed: %', _id, _res ->> 'error';
        END IF;
    END IF;
    UPDATE public.whatsapp_custom_templates SET refunded_at = now() WHERE id = _id;
END;
$function$;
REVOKE ALL ON FUNCTION public.refund_custom_whatsapp_template(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.next_order_number(_source_code text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    _prefix text;
    _seq regclass;
    _v bigint;
    _base bigint;
    _n text;
    _candidate text;
BEGIN
    IF _source_code IS NULL OR _source_code !~ '^[1-4]$' THEN
        RAISE EXCEPTION 'next_order_number: invalid source code %', _source_code USING ERRCODE = '22023';
    END IF;
    -- The shop's day, Baghdad time: the database runs in UTC, so current_date
    -- gave orders placed 00:00-03:00 Baghdad the day before's date.
    _prefix := _source_code || to_char((now() AT TIME ZONE 'Asia/Baghdad')::date, 'YYMMDD');
    _seq := format('public.order_number_seq_%s', _source_code)::regclass;

    LOOP
        _v := nextval(_seq);
        SELECT base INTO _base FROM public.order_number_days WHERE prefix = _prefix;
        IF NOT FOUND THEN
            INSERT INTO public.order_number_days (prefix, base) VALUES (_prefix, _v - 1)
            ON CONFLICT (prefix) DO NOTHING;
            SELECT base INTO STRICT _base FROM public.order_number_days WHERE prefix = _prefix;
        END IF;
        -- A concurrent first caller of the day set a base above this value:
        -- draw again (the next value is above every value already drawn).
        CONTINUE WHEN _v - _base < 1;
        -- At least three digits, never fewer, never cut (lpad cuts a longer string).
        _n := (_v - _base)::text;
        _candidate := _prefix || lpad(_n, greatest(3, length(_n)), '0');
        -- Skip a number already held (a passthrough order_id, or a row the
        -- seed did not count). Equality probe on orders_order_id_key.
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE order_id = _candidate);
    END LOOP;

    RETURN _candidate;
END;
$function$;

REVOKE ALL ON FUNCTION public.next_order_number(text) FROM PUBLIC, anon, authenticated, service_role;
