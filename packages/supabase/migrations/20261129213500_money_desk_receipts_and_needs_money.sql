-- Staff money desk, part 2 (fee audit thread, Ali's yes 29 Nov: q1-q6, n1,
-- n2, r1). Part 1 (20261129213400) put free days in the ledger as gift
-- rows. The console's Payments page becomes the money desk: Receipts, Needs
-- money, Give and Today.
--
-- APPLY ONLY AFTER, and together with 20261129213400 (see its list too):
--   the send-staff-push edge function is deployed with the 'receipt' kind.
--   The trigger and the sweep mark a receipt alerted as soon as the push is
--   queued, and an older function drops a 'receipt' push (it has no case_id),
--   so receipts that came before the deploy would never reach a phone.
--
-- Receipts (q1, q3, q5): who is checking a receipt, the team's notes on it and
-- the transfer number staff read off it. wallet_topup_requests has a
-- table-level SELECT grant to the shop's admins, so none of this may be a
-- column there: it lives in two service-role-only tables.
--
-- Phone alerts (q6): a new receipt pushes to staff phones through the
-- send-staff-push edge function (kind 'receipt'), inside support hours only
-- (9 AM to 12 AM Baghdad, as support_alert_late). Receipts that arrive at
-- night, or while no phone had alerts on, are sent once by the 5-minute
-- sweep when the hours open.
--
-- Needs money (n1): shops that are locked, in debt, renewing short, or about
-- two days from an empty wallet, most urgent first, with the owner's phone
-- for the WhatsApp reminder (n2) and the last reminder staff sent.
--
-- Today (r1): money in for one Baghdad day by how it came and by staff
-- person, receipts refused, credit above the shop's figure, and free days
-- given (part 1's gift rows).
--
-- Every function is SECURITY DEFINER and service-role only: the staff
-- console's routes call them with the service key after checking the staff
-- member's permission.

-- ---------------------------------------------------------------------------
-- Staff-only tables
-- ---------------------------------------------------------------------------

CREATE TABLE public.wallet_topup_checks (
    request_id      uuid PRIMARY KEY REFERENCES public.wallet_topup_requests(id) ON DELETE CASCADE,
    claimed_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    claimed_name    text CHECK (claimed_name IS NULL OR char_length(claimed_name) BETWEEN 1 AND 120),
    claimed_at      timestamptz,
    transfer_no     text CHECK (transfer_no IS NULL OR transfer_no ~ '^[0-9A-Z]{4,40}$'),
    transfer_no_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    transfer_no_at  timestamptz,
    alerted_at      timestamptz
);

COMMENT ON TABLE public.wallet_topup_checks IS
    'Staff-only state of a top-up receipt: who is checking it, the transfer number staff typed, when staff phones were alerted. Service role only.';

CREATE INDEX idx_wallet_topup_checks_transfer_no
    ON public.wallet_topup_checks (transfer_no) WHERE transfer_no IS NOT NULL;

ALTER TABLE public.wallet_topup_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_topup_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_topup_checks TO service_role;

CREATE TABLE public.wallet_topup_notes (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id         uuid NOT NULL REFERENCES public.wallet_topup_requests(id) ON DELETE CASCADE,
    admin_user_id      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    admin_name         text NOT NULL CHECK (char_length(admin_name) BETWEEN 1 AND 120),
    body               text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
    created_at         timestamptz NOT NULL DEFAULT now(),
    -- The browser's id for one press of Add note: a retry after a lost answer
    -- or a double click sends it again and finds this note.
    client_request_id  uuid NOT NULL UNIQUE
);

COMMENT ON TABLE public.wallet_topup_notes IS
    'The team''s notes on a top-up receipt. Never shown to the shop. Service role only.';

CREATE INDEX idx_wallet_topup_notes_request ON public.wallet_topup_notes (request_id, created_at);

ALTER TABLE public.wallet_topup_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_topup_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_topup_notes TO service_role;

-- ---------------------------------------------------------------------------
-- q1: claim a receipt ("I'll check it"), or take it over from someone else
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.admin_topup_claim(
    _request_id uuid,
    _admin_id uuid,
    _admin_name text,
    _take_over boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _name text := btrim(coalesce(_admin_name, ''));
    _decided timestamptz;
    _check public.wallet_topup_checks%ROWTYPE;
    _now timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_claim is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL THEN
        RAISE EXCEPTION 'request and staff member required' USING ERRCODE = '22023';
    END IF;
    IF char_length(_name) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'staff name must be 1 to 120 characters' USING ERRCODE = '22023';
    END IF;

    -- The receipt row first, as decide_wallet_topup_request locks it (FOR
    -- UPDATE), so a claim and a decision never cross, nor two claims. NO KEY
    -- UPDATE, not UPDATE: a new checks or notes row for this receipt takes
    -- KEY SHARE on it for its foreign key, and FOR UPDATE would block that.
    -- The 5-minute sweep would then wait on this claim while this claim's
    -- upsert waits on the sweep's new checks row: a deadlock.
    SELECT r.decided_at INTO _decided
      FROM public.wallet_topup_requests r
     WHERE r.id = _request_id
       FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _decided IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided');
    END IF;

    SELECT * INTO _check FROM public.wallet_topup_checks c WHERE c.request_id = _request_id FOR UPDATE;

    IF _check.claimed_by = _admin_id THEN
        RETURN jsonb_build_object('success', true, 'repeat', true,
                                  'claimed_name', _check.claimed_name, 'claimed_at', _check.claimed_at);
    END IF;
    IF _check.claimed_by IS NOT NULL AND NOT coalesce(_take_over, false) THEN
        RETURN jsonb_build_object('success', false, 'error', 'claimed',
                                  'claimed_name', _check.claimed_name, 'claimed_at', _check.claimed_at);
    END IF;

    INSERT INTO public.wallet_topup_checks (request_id, claimed_by, claimed_name, claimed_at)
    VALUES (_request_id, _admin_id, _name, _now)
    ON CONFLICT (request_id) DO UPDATE
       SET claimed_by = EXCLUDED.claimed_by,
           claimed_name = EXCLUDED.claimed_name,
           claimed_at = EXCLUDED.claimed_at;

    RETURN jsonb_build_object(
        'success', true,
        'claimed_name', _name,
        'claimed_at', _now,
        'previous_name', CASE WHEN _check.claimed_by IS NOT NULL THEN _check.claimed_name END);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_claim(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_claim(uuid, uuid, text, boolean) TO service_role;

-- ---------------------------------------------------------------------------
-- q3: a team note on a receipt. The browser sends one id per press
-- (_client_request_id): a retry of that press returns the note it wrote,
-- with repeat true, and writes nothing.
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.admin_topup_add_note(
    _request_id uuid,
    _admin_id uuid,
    _admin_name text,
    _body text,
    _client_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _name text := btrim(coalesce(_admin_name, ''));
    _text text := btrim(coalesce(_body, ''));
    _note public.wallet_topup_notes%ROWTYPE;
    _repeat boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_add_note is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL OR _client_request_id IS NULL THEN
        RAISE EXCEPTION 'request, staff member and browser request id required' USING ERRCODE = '22023';
    END IF;
    IF char_length(_name) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'staff name must be 1 to 120 characters' USING ERRCODE = '22023';
    END IF;
    IF char_length(_text) NOT BETWEEN 1 AND 500 THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_note');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.wallet_topup_requests r WHERE r.id = _request_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    INSERT INTO public.wallet_topup_notes (request_id, admin_user_id, admin_name, body, client_request_id)
    VALUES (_request_id, _admin_id, _name, _text, _client_request_id)
    ON CONFLICT (client_request_id) DO NOTHING
    RETURNING * INTO _note;
    _repeat := NOT FOUND;

    IF _repeat THEN
        -- This press was written before (or by its twin a moment ago).
        SELECT * INTO _note FROM public.wallet_topup_notes n WHERE n.client_request_id = _client_request_id;
        IF _note.request_id <> _request_id OR _note.admin_user_id IS DISTINCT FROM _admin_id THEN
            RETURN jsonb_build_object('success', false, 'error', 'request_reused');
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'repeat', _repeat,
        'note', jsonb_build_object('id', _note.id, 'admin_name', _note.admin_name,
                                   'body', _note.body, 'created_at', _note.created_at));
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_add_note(uuid, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_add_note(uuid, uuid, text, text, uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- q5: the transfer number, typed once, checked against every shop's receipts
-- ---------------------------------------------------------------------------

-- Arabic-Indic and Persian digits become Latin; spaces, dashes and dots go;
-- letters are upper-cased. '' means no number. A number copied from a phone
-- app often carries spaces \s does not cover (no-break U+00A0, narrow U+202F,
-- the U+2000 widths, ideographic U+3000) and hidden marks (direction U+200E,
-- U+200F, U+061C, U+2066-U+2069; zero-width U+200B-U+200D, U+FEFF): they go
-- too, or a right number would be refused as bad_number.
CREATE FUNCTION public.topup_transfer_no_clean(_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT upper(regexp_replace(
               translate(coalesce(_raw, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
               '[\s\u00a0\u061c\u2000-\u200f\u2028-\u202f\u205f\u2066-\u2069\u3000\ufeff.\-/_#]', '', 'g'));
$function$;

REVOKE ALL ON FUNCTION public.topup_transfer_no_clean(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_transfer_no_clean(text) TO service_role;

-- Other receipts that carry the same transfer number, any shop, newest first.
CREATE FUNCTION public.topup_transfer_no_repeats(_request_id uuid, _transfer_no text)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', o.id,
               'tenant_id', o.tenant_id,
               'display_id', t.display_id,
               'business_name', t.business_name,
               'amount_iqd', o.amount_iqd,
               'outcome', o.outcome,
               'created_at', o.created_at,
               'same_shop', o.tenant_id = r.tenant_id)
             ORDER BY o.created_at DESC), '[]'::jsonb)
      FROM public.wallet_topup_requests r
      JOIN public.wallet_topup_checks c ON c.transfer_no = _transfer_no AND c.request_id <> r.id
      JOIN public.wallet_topup_requests o ON o.id = c.request_id
      JOIN public.tenants t ON t.id = o.tenant_id
     WHERE r.id = _request_id
       AND _transfer_no IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.topup_transfer_no_repeats(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_transfer_no_repeats(uuid, text) TO service_role;

CREATE FUNCTION public.admin_topup_set_transfer_no(
    _request_id uuid,
    _admin_id uuid,
    _transfer_no text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _no text := nullif(public.topup_transfer_no_clean(_transfer_no), '');
    _decided timestamptz;
    _now timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_set_transfer_no is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL THEN
        RAISE EXCEPTION 'request and staff member required' USING ERRCODE = '22023';
    END IF;
    IF _no IS NOT NULL AND _no !~ '^[0-9A-Z]{4,40}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_number');
    END IF;

    -- As admin_topup_claim: NO KEY UPDATE, so the sweep's new checks rows
    -- are never blocked by it.
    SELECT r.decided_at INTO _decided
      FROM public.wallet_topup_requests r
     WHERE r.id = _request_id
       FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _decided IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided');
    END IF;

    INSERT INTO public.wallet_topup_checks (request_id, transfer_no, transfer_no_by, transfer_no_at)
    VALUES (_request_id, _no, CASE WHEN _no IS NOT NULL THEN _admin_id END, CASE WHEN _no IS NOT NULL THEN _now END)
    ON CONFLICT (request_id) DO UPDATE
       SET transfer_no = EXCLUDED.transfer_no,
           transfer_no_by = EXCLUDED.transfer_no_by,
           transfer_no_at = EXCLUDED.transfer_no_at;

    RETURN jsonb_build_object(
        'success', true,
        'transfer_no', _no,
        'repeats', public.topup_transfer_no_repeats(_request_id, _no));
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_set_transfer_no(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_set_transfer_no(uuid, uuid, text) TO service_role;

-- ---------------------------------------------------------------------------
-- The receipt queue now carries the claim, the notes, the transfer number and
-- its repeats, and the owner's phone for "Ask the shop" (q4). Everything it
-- returned before is unchanged.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_topup_queue()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _rows jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_queue is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id,
               'tenant_id', r.tenant_id,
               'display_id', t.display_id,
               'business_name', t.business_name,
               'contact_phone', t.contact_phone,
               'tenant_status', t.status::text,
               'amount_iqd', r.amount_iqd,
               'method', r.method,
               'receipt_path', r.receipt_path,
               'created_at', r.created_at,
               'balance_iqd', coalesce(w.balance_iqd, 0),
               'billing', public.billing_lock_snapshot(r.tenant_id),
               'same_file', coalesce((
                    SELECT jsonb_agg(jsonb_build_object(
                               'id', o.id,
                               'display_id', ot.display_id,
                               'business_name', ot.business_name,
                               'outcome', o.outcome,
                               'created_at', o.created_at)
                             ORDER BY o.created_at)
                      FROM public.wallet_topup_requests o
                      JOIN public.tenants ot ON ot.id = o.tenant_id
                     WHERE o.receipt_sha256 = r.receipt_sha256
                       AND o.id <> r.id), '[]'::jsonb),
               'same_amount_recent', (
                    SELECT count(*)::integer
                      FROM public.wallet_topup_requests o
                     WHERE o.tenant_id = r.tenant_id
                       AND o.amount_iqd = r.amount_iqd
                       AND o.id <> r.id
                       AND o.created_at >= r.created_at - interval '7 days'
                       AND o.created_at <= r.created_at + interval '7 days'),
               'claimed_by', c.claimed_by,
               'claimed_name', c.claimed_name,
               'claimed_at', c.claimed_at,
               'transfer_no', c.transfer_no,
               'transfer_no_repeats', public.topup_transfer_no_repeats(r.id, c.transfer_no),
               'notes', coalesce((
                    SELECT jsonb_agg(jsonb_build_object(
                               'id', n.id,
                               'admin_name', n.admin_name,
                               'body', n.body,
                               'created_at', n.created_at)
                             ORDER BY n.created_at)
                      FROM public.wallet_topup_notes n
                     WHERE n.request_id = r.id), '[]'::jsonb))
             ORDER BY r.created_at), '[]'::jsonb)
      INTO _rows
      FROM (SELECT * FROM public.wallet_topup_requests
             WHERE decided_at IS NULL
             ORDER BY created_at
             LIMIT 100) r
      JOIN public.tenants t ON t.id = r.tenant_id
      LEFT JOIN public.wallet w ON w.tenant_id = r.tenant_id
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id;

    RETURN jsonb_build_object('requests', _rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_queue() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_queue() TO service_role;

-- ---------------------------------------------------------------------------
-- q6: phone alerts for new receipts, support hours only
-- ---------------------------------------------------------------------------

-- Staff who can check receipts and have a phone with alerts on.
CREATE FUNCTION public.topup_alert_recipients()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT array_agg(DISTINCT a.user_id)
      FROM public.admin_users a
     WHERE a.is_active
       AND a.admin_role IN ('super_admin', 'support_staff')
       AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id);
$function$;

REVOKE ALL ON FUNCTION public.topup_alert_recipients() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_alert_recipients() TO service_role;

-- Runs inside the shop's own insert (the merchant app writes the receipt row
-- from the browser), so nothing here may fail that insert: the queue on the
-- Payments page is the durable channel and the push is only a nudge.
CREATE FUNCTION public.topup_notify_staff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url        text;
    v_secret     text;
    v_recipients uuid[];
    v_shop       text;
BEGIN
    -- Outside support hours nobody is woken; the sweep sends it at 9 AM.
    -- The receipt's own time: the shop cannot set created_at (its insert
    -- grant leaves it to the default now()), so this is the moment it came.
    IF extract(hour FROM NEW.created_at AT TIME ZONE 'Asia/Baghdad') < 9 THEN
        RETURN NEW;
    END IF;

    BEGIN
        SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
          FROM public.chat_push_config c WHERE c.id = 1;
        IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

        v_recipients := public.topup_alert_recipients();
        -- Nobody can be pinged: leave it unmarked, so the sweep still sends it
        -- once a phone turns alerts on.
        IF v_recipients IS NULL THEN RETURN NEW; END IF;

        SELECT t.business_name INTO v_shop FROM public.tenants t WHERE t.id = NEW.tenant_id;

        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'kind',       'receipt',
                'request_id', NEW.id,
                'count',      1,
                'shop',       coalesce(v_shop, ''),
                'amount_iqd', NEW.amount_iqd,
                'method',     NEW.method,
                'recipients', to_jsonb(v_recipients)));

        INSERT INTO public.wallet_topup_checks (request_id, alerted_at)
        VALUES (NEW.id, now())
        ON CONFLICT (request_id) DO UPDATE SET alerted_at = EXCLUDED.alerted_at;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'topup_notify_staff: push not queued for receipt %: %', NEW.id, SQLERRM;
    END;

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.topup_notify_staff() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_topup_notify_staff
    AFTER INSERT ON public.wallet_topup_requests
    FOR EACH ROW EXECUTE FUNCTION public.topup_notify_staff();

-- Every 5 minutes: inside support hours, one push for the receipts still
-- waiting that no phone has heard about (sent at night, or before anyone
-- turned alerts on), then marks them.
CREATE FUNCTION public.topup_alert_waiting(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url        text;
    v_secret     text;
    v_recipients uuid[];
    v_count      integer;
    v_oldest     record;
BEGIN
    IF extract(hour FROM p_now AT TIME ZONE 'Asia/Baghdad') < 9 THEN
        RETURN 0;
    END IF;

    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
      FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;

    v_recipients := public.topup_alert_recipients();
    IF v_recipients IS NULL THEN RETURN 0; END IF;

    SELECT count(*)::integer INTO v_count
      FROM public.wallet_topup_requests r
      JOIN public.tenants t ON t.id = r.tenant_id AND t.is_demo IS NOT TRUE
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id
     WHERE r.decided_at IS NULL
       AND c.alerted_at IS NULL;
    IF v_count = 0 THEN RETURN 0; END IF;

    SELECT r.id, r.amount_iqd, r.method, t.business_name INTO v_oldest
      FROM public.wallet_topup_requests r
      JOIN public.tenants t ON t.id = r.tenant_id AND t.is_demo IS NOT TRUE
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id
     WHERE r.decided_at IS NULL
       AND c.alerted_at IS NULL
     ORDER BY r.created_at
     LIMIT 1;

    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'kind',       'receipt',
                'request_id', v_oldest.id,
                'count',      v_count,
                'shop',       coalesce(v_oldest.business_name, ''),
                'amount_iqd', v_oldest.amount_iqd,
                'method',     v_oldest.method,
                'recipients', to_jsonb(v_recipients)));
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'topup_alert_waiting: push not queued: %', SQLERRM;
        RETURN 0;
    END;

    INSERT INTO public.wallet_topup_checks (request_id, alerted_at)
    SELECT r.id, p_now
      FROM public.wallet_topup_requests r
      JOIN public.tenants t ON t.id = r.tenant_id AND t.is_demo IS NOT TRUE
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id
     WHERE r.decided_at IS NULL
       AND c.alerted_at IS NULL
    ON CONFLICT (request_id) DO UPDATE SET alerted_at = EXCLUDED.alerted_at;

    RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.topup_alert_waiting(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_alert_waiting(timestamptz) TO service_role;

SELECT cron.schedule('topup-alert-waiting', '*/5 * * * *', 'SELECT public.topup_alert_waiting()');

-- ---------------------------------------------------------------------------
-- n1: shops that need money, most urgent first
-- ---------------------------------------------------------------------------
-- reasons:
--   locked          the billing lock is on (trial ended unpaid, or month unpaid)
--   debt            the wallet is below zero (usage fees are recorded past zero)
--   renewing_short  the month or trial ends within 3 days and the wallet holds
--                   less than the plan's price (send_renewal_reminders' rule,
--                   trials included: their first month is charged at the end)
--   running_low     about two days of spending left (wallet_daily_spend_iqd)
-- A trial ends on tenants.trial_ends_at, where its lock starts
-- (tenant_billing_lock), with or without a subscription row; a paid month
-- ends on its subscription's current_period_end. renews_at is that end.
-- renewal_off: renewal is switched off, so money alone does not open a locked
-- shop (settle_billing_lock answers not_renewed): the shop must press Pay on
-- its lock screen, which turns renewal back on, or staff turn it on.
-- Customer shops only: not the demo store, not a lead's store, not the
-- internal plan, and not on hold, paused or cancelled (renewal skips those).

CREATE FUNCTION public.admin_shops_needing_money(_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _rows jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shops_needing_money is service-role only' USING ERRCODE = '42501';
    END IF;

    -- The shop's own status, not tenant_effective_status: that one sees
    -- through a pause ('limited' reads as trial or active), and a paused shop
    -- is not asked for money, as renewal skips it.
    WITH shops AS (
        SELECT t.id, t.display_id, t.business_name, t.contact_phone, t.plan, t.trial_ends_at,
               t.status
          FROM public.tenants t
         WHERE NOT t.is_demo
           AND NOT coalesce(t.is_prospect, false)
           AND t.plan IS DISTINCT FROM 'internal'
    ),
    base AS (
        SELECT s.*,
               coalesce(w.balance_iqd, 0) AS balance,
               coalesce(public.wallet_daily_spend_iqd(s.id), 0) AS daily,
               l.reason AS lock_reason, l.since AS lock_since,
               sub.status AS sub_status, sub.current_period_end, sub.auto_renew,
               coalesce(public.subscription_price_iqd(s.id, coalesce(sub.pending_plan, sub.plan, s.plan)), 0) AS price,
               CASE WHEN s.status = 'trial' THEN coalesce(s.trial_ends_at, sub.current_period_end)
                    ELSE sub.current_period_end END AS due_at
          FROM shops s
          LEFT JOIN public.wallet w ON w.tenant_id = s.id
          LEFT JOIN LATERAL (SELECT bl.reason, bl.since FROM public.tenant_billing_lock(s.id) bl LIMIT 1) l ON true
          LEFT JOIN LATERAL (SELECT x.status, x.current_period_end, x.auto_renew, x.plan, x.pending_plan
                               FROM public.subscriptions x
                              WHERE x.tenant_id = s.id
                              ORDER BY x.created_at DESC
                              LIMIT 1) sub ON true
         WHERE s.status IN ('trial', 'active')
    ),
    judged AS (
        SELECT b.*,
               b.lock_reason IS NOT NULL AS is_locked,
               b.balance < 0 AS in_debt,
               (    b.lock_reason IS NULL
                AND coalesce(b.auto_renew, true)
                AND (b.status = 'trial' OR b.sub_status IN ('active', 'trialing'))
                AND b.due_at <= _now + interval '3 days'
                AND b.price > 0
                AND b.balance < b.price) AS renewing_short,
               (    b.lock_reason IS NULL
                AND b.status = 'active'
                AND b.daily > 0
                AND b.balance >= 0
                AND b.balance < 2 * b.daily) AS running_low
          FROM base b
    ),
    picked AS (
        SELECT j.*,
               CASE WHEN j.is_locked THEN 0 WHEN j.in_debt THEN 1 WHEN j.renewing_short THEN 2 ELSE 3 END AS rank
          FROM judged j
         WHERE j.is_locked OR j.in_debt OR j.renewing_short OR j.running_low
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', p.id,
               'display_id', p.display_id,
               'business_name', p.business_name,
               'contact_phone', p.contact_phone,
               'status', p.status::text,
               'plan', p.plan::text,
               'price_iqd', p.price,
               'balance_iqd', p.balance,
               'owed_iqd', greatest(-p.balance, 0),
               'short_iqd', CASE WHEN p.is_locked OR p.renewing_short THEN greatest(p.price - p.balance, 0)
                                 WHEN p.in_debt THEN -p.balance END,
               'daily_spend_iqd', p.daily,
               'renews_at', p.due_at,
               'renewal_off', coalesce(NOT p.auto_renew, false),
               'on_trial', p.status = 'trial',
               'lock_reason', p.lock_reason,
               'lock_since', p.lock_since,
               'reasons', to_jsonb(array_remove(ARRAY[
                    CASE WHEN p.is_locked THEN 'locked' END,
                    CASE WHEN p.in_debt THEN 'debt' END,
                    CASE WHEN p.renewing_short THEN 'renewing_short' END,
                    CASE WHEN p.running_low THEN 'running_low' END], NULL)),
               -- The first row that left the wallet below zero after the last
               -- one that left it at zero or above. A gift row moves no money
               -- (amount 0), so its balance_after says nothing of the wallet.
               'debt_since', CASE WHEN p.in_debt THEN (
                    SELECT min(x.created_at) FROM public.wallet_transactions x
                     WHERE x.tenant_id = p.id
                       AND x.type <> 'gift'
                       AND x.balance_after_iqd < 0
                       AND x.created_at > coalesce((
                            SELECT max(y.created_at) FROM public.wallet_transactions y
                             WHERE y.tenant_id = p.id AND y.type <> 'gift' AND y.balance_after_iqd >= 0), '-infinity')) END,
               'pending_receipt_iqd', (
                    SELECT sum(r.amount_iqd) FROM public.wallet_topup_requests r
                     WHERE r.tenant_id = p.id AND r.decided_at IS NULL),
               'last_topup', (
                    SELECT jsonb_build_object('at', x.created_at, 'amount_iqd', x.amount_iqd)
                      FROM public.wallet_transactions x
                     WHERE x.tenant_id = p.id AND x.type = 'topup' AND x.amount_iqd > 0
                     ORDER BY x.created_at DESC LIMIT 1),
               'last_reminder', (
                    SELECT jsonb_build_object('at', a.created_at, 'admin_user_id', a.admin_user_id,
                                              'actor_email', a.actor_email)
                      FROM public.admin_activity_logs a
                     WHERE a.tenant_id = p.id AND a.action = 'money_reminder'
                     ORDER BY a.created_at DESC LIMIT 1))
             ORDER BY p.rank,
                      CASE WHEN p.rank = 0 THEN p.lock_since END NULLS LAST,
                      CASE WHEN p.rank = 1 THEN p.balance END,
                      CASE WHEN p.rank = 2 THEN p.due_at END,
                      CASE WHEN p.rank = 3 THEN p.balance - 2 * p.daily END,
                      p.display_id), '[]'::jsonb)
      INTO _rows
      FROM picked p;

    RETURN jsonb_build_object('checked_at', _now, 'shops', _rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_shops_needing_money(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shops_needing_money(timestamptz) TO service_role;

-- ---------------------------------------------------------------------------
-- r1: money in for one Baghdad day, to close the day against the Qi and Zain
-- apps. Customer shops only (no demo store, no lead's store).
--   source: qi_card / zain_cash   a transfer receipt staff approved
--           qi_online             a Qi card payment in the app (no staff)
--           by_hand               Quick Top-Up, Add money or bulk top-up
--           other                 anything else written as a top-up
-- Qi card payments made against Qi's sandbox were credited and then taken
-- back by a charge whose reference starts qi_sandbox_reverse (14 and 16 Nov
-- 2026 in Baghdad): that was never money in. qi_online and the total are net
-- of it, and qi_test_reversed_iqd says how much was taken back that day.
-- Staff rows use created_by, which is the staff member for receipts and hand
-- top-ups (a card payment's created_by is the merchant, so it has no staff).
-- A receipt credited above the shop's own figure counts as money in only up
-- to that figure: the rest was given away and is said once, in
-- above_receipt_iqd (and beside revenue in admin_given_away_months).
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.admin_money_in_day(_day date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    _d date := coalesce(_day, (now() AT TIME ZONE 'Asia/Baghdad')::date);
    _from timestamptz;
    _to timestamptz;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_in_day is service-role only' USING ERRCODE = '42501';
    END IF;
    _from := _d::timestamp AT TIME ZONE 'Asia/Baghdad';
    _to := (_d + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';

    WITH shops AS (
        SELECT t.id FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    ),
    money_in AS (
        SELECT CASE WHEN r.id IS NULL THEN w.amount_iqd ELSE least(w.amount_iqd, r.amount_iqd) END AS amount_iqd,
               w.created_by, false AS taken_back,
               CASE
                   WHEN w.reference_id LIKE 'topup_request:%' AND w.payment_method IN ('qi_card', 'zain_cash')
                        THEN w.payment_method
                   WHEN w.reference_id LIKE 'qi_payment:%' THEN 'qi_online'
                   WHEN w.reference_id LIKE 'admin_topup:%' THEN 'by_hand'
                   ELSE 'other'
               END AS source
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
          LEFT JOIN public.wallet_topup_requests r
                 ON w.reference_id = 'topup_request:' || r.id::text
                AND r.tenant_id = w.tenant_id
         WHERE w.type = 'topup'
           AND w.amount_iqd > 0
           AND w.created_at >= _from AND w.created_at < _to
        UNION ALL
        SELECT w.amount_iqd, w.created_by, true, 'qi_online'
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
         WHERE w.type = 'charge'
           AND w.reference_id LIKE 'qi_sandbox_reverse%'
           AND w.created_at >= _from AND w.created_at < _to
    ),
    gifts AS (
        SELECT g.created_by, g.gift_days, g.gift_worth_iqd
          FROM public.wallet_transactions g
          JOIN shops s ON s.id = g.tenant_id
         WHERE g.type = 'gift'
           AND g.created_at >= _from AND g.created_at < _to
    ),
    decided AS (
        SELECT r.decided_by, r.outcome, r.amount_iqd, r.credited_iqd
          FROM public.wallet_topup_requests r
          JOIN shops s ON s.id = r.tenant_id
         WHERE r.decided_at >= _from AND r.decided_at < _to
    ),
    staff AS (
        SELECT created_by AS admin_user_id FROM money_in WHERE source IN ('qi_card', 'zain_cash', 'by_hand') AND created_by IS NOT NULL
        UNION SELECT created_by FROM gifts WHERE created_by IS NOT NULL
        UNION SELECT decided_by FROM decided WHERE decided_by IS NOT NULL
    )
    SELECT jsonb_build_object(
        'day', _d,
        'today', _today,
        'total_iqd', (SELECT coalesce(sum(amount_iqd), 0) FROM money_in),
        'by_source', (
            SELECT coalesce(jsonb_agg(jsonb_build_object('source', x.source, 'count', x.n, 'iqd', x.iqd)
                                      ORDER BY x.iqd DESC, x.source), '[]'::jsonb)
              FROM (SELECT source, (count(*) FILTER (WHERE NOT taken_back))::integer AS n, sum(amount_iqd) AS iqd
                      FROM money_in GROUP BY source) x),
        'qi_test_reversed_iqd', (SELECT coalesce(sum(-amount_iqd), 0) FROM money_in WHERE taken_back),
        'by_staff', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'admin_user_id', st.admin_user_id,
                       'receipts_count', (SELECT count(*) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source IN ('qi_card', 'zain_cash')),
                       'receipts_iqd', (SELECT coalesce(sum(m.amount_iqd), 0) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source IN ('qi_card', 'zain_cash')),
                       'by_hand_count', (SELECT count(*) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source = 'by_hand'),
                       'by_hand_iqd', (SELECT coalesce(sum(m.amount_iqd), 0) FROM money_in m WHERE m.created_by = st.admin_user_id AND m.source = 'by_hand'),
                       'refused_count', (SELECT count(*) FROM decided d WHERE d.decided_by = st.admin_user_id AND d.outcome = 'rejected'),
                       'gifts_count', (SELECT count(*) FROM gifts g WHERE g.created_by = st.admin_user_id),
                       'gift_days', (SELECT coalesce(sum(g.gift_days), 0) FROM gifts g WHERE g.created_by = st.admin_user_id),
                       'gift_worth_iqd', (SELECT coalesce(sum(g.gift_worth_iqd), 0) FROM gifts g WHERE g.created_by = st.admin_user_id))
                     ORDER BY st.admin_user_id), '[]'::jsonb)
              FROM staff st),
        'gifts', (SELECT jsonb_build_object('count', count(*), 'days', coalesce(sum(gift_days), 0),
                                            'worth_iqd', coalesce(sum(gift_worth_iqd), 0)) FROM gifts),
        'refused_count', (SELECT count(*) FROM decided WHERE outcome = 'rejected'),
        'above_receipt_iqd', (SELECT coalesce(sum(credited_iqd - amount_iqd), 0) FROM decided
                               WHERE outcome = 'approved' AND credited_iqd > amount_iqd),
        'waiting_now', (SELECT count(*) FROM public.wallet_topup_requests r JOIN shops s ON s.id = r.tenant_id
                         WHERE r.decided_at IS NULL))
      INTO _result;

    RETURN _result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_money_in_day(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_in_day(date) TO service_role;
