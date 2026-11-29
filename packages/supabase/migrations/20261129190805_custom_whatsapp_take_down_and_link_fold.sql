-- Security week (29 Nov), custom WhatsApp messages: B-07, B-01, B-02, B-03
-- and E-05.
--
-- B-07 custom_whatsapp_template_problem: a link written with fullwidth
-- letters, an invisible character inside it, an Arabic or other look-alike
-- dot, "(.)" or " dot ", or Cyrillic look-alike letters passed the link
-- check. The check now runs on a folded copy of the text (see the comment in
-- the function); a spoken or spaced dot counts only before a domain ending
-- or a path, so plain words around " dot " or a spaced full stop are not
-- refused. The shared TypeScript check folds the same way. Texts already
-- requested are not checked again.
--
-- B-01 custom_whatsapp_template_price, refund_custom_whatsapp_template:
-- SECURITY DEFINER with no caller check. The price answers our server or
-- someone in the shop; the refund our server (the staff step) or the shop's
-- own admin (withdraw_custom_whatsapp_template, which checks that first).
--
-- B-02 and B-03 admin_custom_whatsapp_template_step: the staff id must be an
-- active super admin or support staff (staff_actor_email), and the service
-- role check is the strict form.
--
-- E-05, a live message taken down: staff can now move a live message to
-- withdrawn with a reason and a decision on the money (p_refund: true pays
-- the shop back, false keeps it). It stops being sent at once (in_use off)
-- and the shop is told (whatsapp.custom_withdrawn). A withdrawn row with a
-- category went live before; one with none was taken back by the shop
-- before staff sent it. The step gains p_refund (default null, so the
-- console's current calls still work), so it is dropped and created again
-- with its grants.
--
-- E-05, the category from the receipt: Meta can move an approved template
-- to another category. Each delivered message's receipt
-- (whatsapp_message_charges, written by charge_whatsapp_delivered from
-- Meta's raw_template) already prices the message by what Meta says; a
-- trigger now also sets the live custom message's category to it, so the
-- console and the shop see what Meta charges, and the send check uses it.
--
-- Each body is the newest in the migrations (checked equal to live by md5 on
-- 29 Nov) with those lines changed. Grants are stated again.

COMMENT ON COLUMN public.whatsapp_custom_templates.status IS
    'review, at_meta, live, rejected (Meta), declined (staff), withdrawn (the shop took it back before Meta, or staff took a live one down: category is set then), replaced.';
COMMENT ON COLUMN public.whatsapp_custom_templates.category IS
    'The category Meta approved it under, then the one on its latest delivery receipt.';

CREATE OR REPLACE FUNCTION public.custom_whatsapp_template_problem(_purpose text, _body text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _text text := btrim(coalesce(_body, ''), E' \t\r\n');
    _allowed text[] := ARRAY['customer_name', 'store_name', 'order_number', 'products',
                             'address', 'phone', 'total', 'store_whatsapp'];
    _key text;
    _folded text;
    -- Domain endings a spoken or spaced dot joins before (see below).
    _endings text := 'com|net|org|info|biz|io|co|me|ai|xyz|ly|gl|gg|cc|ws|tk|ml|ga|cf|gq|tv|ee|gy|gd|iq|sa|ae|kw|qa|bh|om|jo|lb|sy|eg|tr|ir|uk|de|fr|ru|su';
    -- Endings that are everyday words: joined only before "/" or the end.
    _word_endings text := 'app|site|link|page|dev|live|store|shop|online|be|at|to';
    _known text;
BEGIN
    IF _purpose = 'discount' THEN
        _allowed := _allowed || ARRAY['discount', 'discounted_price'];
    ELSIF _purpose NOT IN ('confirmation', 'reminder') THEN
        RETURN 'unknown_field';
    END IF;
    IF _text = '' THEN
        RETURN 'empty';
    END IF;
    IF char_length(_text) > 1024 THEN
        RETURN 'too_long';
    END IF;
    FOR _key IN SELECT m[1] FROM regexp_matches(_text, '\{([a-z_]+)\}', 'g') AS m LOOP
        IF NOT _key = ANY (_allowed) THEN
            RETURN 'unknown_field';
        END IF;
    END LOOP;
    IF regexp_replace(_text, '\{[a-z_]+\}', '', 'g') ~ '[{}]' THEN
        RETURN 'unknown_field';
    END IF;
    IF position('{store_name}' IN _text) = 0 THEN
        RETURN 'no_store_name';
    END IF;
    -- A link dressed up to slip past the check is still a link (B-07). The
    -- check reads a folded copy; the body is kept as written.
    -- packages/shared/src/whatsapp-custom-templates.ts folds the same way.
    --   1. NFKC: fullwidth letters and dots become plain.
    --   2. Invisible characters go (soft hyphen, joiners, direction marks,
    --      variation selector, next line).
    --   3. Look-alike dots (Arabic full stop and zero, middle dots, bullet and
    --      dot operators, ideographic dots) become ".".
    --   4. Cyrillic and Greek look-alike letters become Latin.
    --   5. The Arabic words for dot (نقطة, دوت) become "dot" and كوم "com".
    --   6. A bracketed dot ("(.)", "[dot]") closes up with the spaces round it.
    --   7. A spoken dot (" dot ", "-dot-") or a spaced dot (" .com", " . com")
    --      closes up before a domain ending, or before any word of two or more
    --      letters followed by "/" (a path makes it a link). Endings that are
    --      everyday words (shop, store, online, be, to ...) count only before
    --      "/" or the end of the text, and an ending followed by a letter, a
    --      digit or "-" is a word ("company", "co-ord"); so "polka dot dress",
    --      "IQD . Thanks", "S . M . L" and "IQD . To order" stay text.
    --   8. A dot then a space ("wa. me/", "example. com") closes up before an
    --      ending followed by "/" or the end of the text.
    -- Then a link start, a domain, or a field written as a domain
    -- ("{store_name}.com") is a link. Greek and Cyrillic letters count as
    -- letters, so a look-alike domain is caught too. A link written some
    -- other way still reaches staff review.
    _known := '((' || _endings || ')([^a-z0-9_-]|$)|(' || _word_endings || ')(/|$))';
    _folded := normalize(_text, NFKC);
    _folded := regexp_replace(_folded, '[\u0085\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE0F\uFEFF]', '', 'g');
    _folded := translate(_folded, U&'\00B7\0660\06D4\06F0\2027\2219\22C5\3002\30FB', '.........');
    _folded := translate(_folded,
        U&'\0430\0435\043E\0440\0441\0443\0445\0456\0458\0455\04BB\051B\051D\043A\0410\0412\0415\041A\041C\041D\041E\0420\0421\0422\0425\0423\0406\0408\0405\03B1\03BF\03BD\03C1\03C5\03B9\03BA\0391\0392\0395\0396\0397\0399\039A\039C\039D\039F\03A1\03A4\03A5\03A7',
        'aeopcyxijshqwkABEKMHOPCTXYIJSaovpuikABEZHIKMNOPTYX');
    _folded := regexp_replace(_folded, '(?<![\u0600-\u06FF])(نقطة|دوت)(?![\u0600-\u06FF])', 'dot', 'g');
    _folded := regexp_replace(_folded, '(?<![\u0600-\u06FF])كوم(?![\u0600-\u06FF])', 'com', 'g');
    _folded := regexp_replace(_folded, '\s*[(\[]\s*(\.|dot)\s*[)\]]\s*', '.', 'gi');
    _folded := regexp_replace(_folded, '([\s-]+dot[\s-]+|\s+\.\s*)(?=' || _known || '|[a-z]{2,}/)', '.', 'gi');
    _folded := regexp_replace(_folded, '\.\s+(?=(' || _endings || '|' || _word_endings || ')(/|$))', '.', 'gi');
    IF _folded ~* '(https?://|www\.)'
       OR _folded ~* '[a-z0-9_\u0370-\u03ff\u0400-\u04ff-]+\.[a-z\u0370-\u03ff\u0400-\u04ff]{2,}'
       OR _folded ~* ('\}\.' || _known) THEN
        RETURN 'link';
    END IF;
    IF _text ~ '^\{[a-z_]+\}' OR _text ~ '\{[a-z_]+\}$' THEN
        RETURN 'field_at_edge';
    END IF;
    RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.custom_whatsapp_template_price(_tenant_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    -- Our server, or someone in this shop (its list and its request, B-01).
    IF NOT public.is_internal_caller() THEN
        IF NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids() AS m(id) WHERE m.id = _tenant_id) THEN
            RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN (SELECT CASE WHEN t.plan::text = 'internal' THEN 0 ELSE 15000 END
              FROM public.tenants t
             WHERE t.id = _tenant_id);
END;
$function$;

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
    -- Our server (the staff step), or the shop's own admin taking back its
    -- request (withdraw_custom_whatsapp_template). Never anyone else (B-01).
    IF NOT public.is_internal_caller() THEN
        IF NOT coalesce(public.is_tenant_admin(_row.tenant_id), false) THEN
            RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
        END IF;
    END IF;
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

DROP FUNCTION public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text);

-- Staff record a step (staff console, service role):
--   at_meta    review  -> at_meta    staff put it into Interakt
--   live       at_meta -> live       Meta approved it, under p_category; it is
--                                    switched on, and an older approved text
--                                    for the same message is replaced
--   rejected   at_meta -> rejected   Meta said no, p_reason; money back
--   declined   review  -> declined   staff turned it down, p_reason; money back
--   withdrawn  live    -> withdrawn  staff took it down, p_reason; money back
--                                    when p_refund
-- The shop is told of each ending.
CREATE FUNCTION public.admin_custom_whatsapp_template_step(
    p_id uuid, p_step text, p_admin_id uuid, p_category text DEFAULT NULL, p_reason text DEFAULT NULL,
    p_refund boolean DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.whatsapp_custom_templates;
    _reason text := nullif(btrim(coalesce(p_reason, '')), '');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_custom_whatsapp_template_step is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_admin_id IS NULL THEN
        RAISE EXCEPTION 'a staff member is required' USING ERRCODE = '22023';
    END IF;
    -- An active staff member who may review these (B-02).
    PERFORM public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);

    SELECT * INTO _row FROM public.whatsapp_custom_templates WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'no such custom message' USING ERRCODE = 'P0002';
    END IF;

    IF p_step = 'at_meta' AND _row.status = 'review' THEN
        UPDATE public.whatsapp_custom_templates
           SET status = 'at_meta', sent_to_meta_at = now(), sent_to_meta_by = p_admin_id
         WHERE id = p_id;

    ELSIF p_step = 'live' AND _row.status = 'at_meta' THEN
        IF p_category IS NULL OR p_category NOT IN ('utility', 'marketing') THEN
            RAISE EXCEPTION 'the category Meta approved it under is required' USING ERRCODE = '22023';
        END IF;
        UPDATE public.whatsapp_custom_templates
           SET status = 'replaced', in_use = false
         WHERE tenant_id = _row.tenant_id AND purpose = _row.purpose AND status = 'live';
        UPDATE public.whatsapp_custom_templates
           SET status = 'live', category = p_category, in_use = true,
               decided_at = now(), decided_by = p_admin_id
         WHERE id = p_id;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'whatsapp.custom_live', 'finance', 'tenant', NULL,
                jsonb_build_object('purpose', _row.purpose, 'category', p_category),
                'normal', 'whatsapp.custom:' || _row.id::text);

    ELSIF (p_step = 'rejected' AND _row.status = 'at_meta')
       OR (p_step = 'declined' AND _row.status = 'review') THEN
        IF _reason IS NULL THEN
            RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
        END IF;
        UPDATE public.whatsapp_custom_templates
           SET status = p_step, reason = left(_reason, 500), decided_at = now(), decided_by = p_admin_id
         WHERE id = p_id;
        PERFORM public.refund_custom_whatsapp_template(p_id);
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'whatsapp.custom_rejected', 'finance', 'tenant', NULL,
                jsonb_build_object('purpose', _row.purpose, 'reason', left(_reason, 500),
                                   'amount', _row.price_iqd, 'by', CASE p_step WHEN 'rejected' THEN 'meta' ELSE 'fermi' END),
                'high', 'whatsapp.custom:' || _row.id::text);

    ELSIF p_step = 'withdrawn' AND _row.status = 'live' THEN
        -- Staff take a live message down (Meta paused or disabled it, or it
        -- broke a rule after approval): Fermi's message goes from now on.
        -- Staff decide whether the shop gets its money back.
        IF _reason IS NULL THEN
            RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
        END IF;
        IF p_refund IS NULL THEN
            RAISE EXCEPTION 'say whether the shop gets its money back' USING ERRCODE = '22023';
        END IF;
        UPDATE public.whatsapp_custom_templates
           SET status = 'withdrawn', in_use = false, reason = left(_reason, 500),
               decided_at = now(), decided_by = p_admin_id
         WHERE id = p_id;
        IF p_refund THEN
            PERFORM public.refund_custom_whatsapp_template(p_id);
        END IF;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'whatsapp.custom_withdrawn', 'finance', 'tenant', NULL,
                jsonb_build_object('purpose', _row.purpose, 'reason', left(_reason, 500),
                                   'amount', CASE WHEN p_refund THEN _row.price_iqd ELSE 0 END,
                                   'refunded', p_refund AND _row.price_iqd > 0),
                'high', 'whatsapp.custom:' || _row.id::text);

    ELSE
        RAISE EXCEPTION 'custom message is %, cannot be marked %', _row.status, p_step USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _row FROM public.whatsapp_custom_templates WHERE id = p_id;
    RETURN public.custom_whatsapp_template_json(_row);
END;
$function$;

-- The live custom message follows the category on its delivery receipts.
CREATE OR REPLACE FUNCTION public.custom_whatsapp_template_category_from_receipt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    UPDATE public.whatsapp_custom_templates c
       SET category = NEW.category
     WHERE c.tenant_id = NEW.tenant_id
       AND c.template_name = NEW.template_name
       AND c.status = 'live'
       AND c.category IS DISTINCT FROM NEW.category;
    RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS trg_whatsapp_charge_custom_category ON public.whatsapp_message_charges;
CREATE TRIGGER trg_whatsapp_charge_custom_category
    AFTER INSERT ON public.whatsapp_message_charges
    FOR EACH ROW WHEN (NEW.template_name LIKE 'custom\_%')
    EXECUTE FUNCTION public.custom_whatsapp_template_category_from_receipt();

REVOKE ALL ON FUNCTION public.custom_whatsapp_template_problem(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.custom_whatsapp_template_problem(text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.custom_whatsapp_template_price(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.custom_whatsapp_template_price(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.refund_custom_whatsapp_template(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_custom_whatsapp_template(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.custom_whatsapp_template_category_from_receipt() FROM PUBLIC, anon, authenticated, service_role;
