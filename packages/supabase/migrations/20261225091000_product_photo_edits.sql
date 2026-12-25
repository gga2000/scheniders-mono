-- Professional photos: the AI makes a clean shop photo out of a photo the
-- merchant already put on a product (Ali, 25 Dec 2026).
--
-- product_photo_edits   one row per try.
--   source_url     the original the AI reads. Its file is never changed and
--                  never deleted, so it can always come back.
--   replaces_url   the photo it takes the place of: the original, or an
--                  earlier AI photo made from the same original.
--   status         working    the AI is on it; after 10 minutes with no
--                             answer it counts as failed everywhere.
--                  ready      waits for the merchant's yes or no.
--                  failed     no photo came back: not a try, never charged.
--                  kept       put on the product.
--                  restored   was on the product and left it again, because the
--                             original came back or a newer AI photo took its
--                             place. Using it again is free.
--                  dismissed  not wanted, or another try was kept. Its file may
--                             be deleted.
--
-- A shop keeps 5 photos free, once, then pays 250 IQD from its wallet for
-- each one it keeps, once, the first time it is used. All numbers are in
-- photo_edit_rules. Months and days are Baghdad's.
--
-- start, finish, keep, dismiss, restore and the allowance are for our server
-- only. Members read their shop's rows and write none.

CREATE TABLE IF NOT EXISTS public.product_photo_edits (
    -- Made on the phone: a tap sent twice on a weak line lands once.
    id           uuid PRIMARY KEY,
    tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- Empty once the product is deleted. The row stays, because what it used
    -- still counts in the shop's month and day.
    product_id   uuid REFERENCES public.products(id) ON DELETE SET NULL,
    source_url   text NOT NULL CHECK (length(source_url) BETWEEN 1 AND 2048),
    replaces_url text NOT NULL CHECK (length(replaces_url) BETWEEN 1 AND 2048),
    background   text NOT NULL CHECK (background IN ('white', 'studio', 'sand')),
    status       text NOT NULL DEFAULT 'working'
                 CHECK (status IN ('working', 'ready', 'failed', 'kept', 'dismissed', 'restored')),
    -- One file per try: deleting one that was dismissed never takes a photo
    -- another try still uses.
    result_url   text UNIQUE CHECK (length(result_url) BETWEEN 1 AND 2048),
    failure      text CHECK (failure IN ('refused', 'error')),
    fee_iqd      integer NOT NULL DEFAULT 0 CHECK (fee_iqd >= 0),
    created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    finished_at  timestamptz,
    -- The first time it was put on the product, when it was counted and paid
    -- for. Never cleared.
    kept_at      timestamptz,
    decided_at   timestamptz,
    -- An original can never come back in a list of files to delete.
    CONSTRAINT product_photo_edits_own_file CHECK (result_url NOT IN (source_url, replaces_url)),
    CONSTRAINT product_photo_edits_outcome CHECK (
        (result_url IS NULL OR failure IS NULL)
        AND (result_url IS NOT NULL OR status NOT IN ('ready', 'kept', 'restored'))
    )
);

COMMENT ON TABLE public.product_photo_edits IS 'Professional photos made by the AI from a product''s own photo: one row per try. Members read their shop''s; only the photo_edit functions write.';

CREATE INDEX IF NOT EXISTS idx_product_photo_edits_shop ON public.product_photo_edits (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_photo_edits_day ON public.product_photo_edits (created_at);
CREATE INDEX IF NOT EXISTS idx_product_photo_edits_product ON public.product_photo_edits (product_id);
CREATE INDEX IF NOT EXISTS idx_product_photo_edits_created_by ON public.product_photo_edits (created_by)
    WHERE created_by IS NOT NULL;

CREATE OR REPLACE TRIGGER same_tenant_product_photo_edits_product
    BEFORE INSERT OR UPDATE OF product_id, tenant_id ON public.product_photo_edits
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('product_id', 'products', 'id', 'uuid');

ALTER TABLE public.product_photo_edits ENABLE ROW LEVEL SECURITY;

-- A row whose product was deleted is only our own count: no screen lists it.
DROP POLICY IF EXISTS product_photo_edits_select ON public.product_photo_edits;
CREATE POLICY product_photo_edits_select ON public.product_photo_edits
    FOR SELECT TO authenticated
    USING (product_id IS NOT NULL AND tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.product_photo_edits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.product_photo_edits TO authenticated;
GRANT ALL ON public.product_photo_edits TO service_role;

-- A photo is paid for once, whatever the functions below do.
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_photo_edit ON public.wallet_transactions (reference_id)
    WHERE type = 'charge' AND reference_id LIKE 'photo_edit:%';

-- 1. The rules ----------------------------------------------------------------
-- Every number in one place. Our own house shops (plan internal) pay no fee,
-- as with every other fee.
CREATE OR REPLACE FUNCTION public.photo_edit_rules(p_tenant uuid)
RETURNS TABLE (
    free_photos    integer,  -- photos a shop keeps free, once, not every month
    fee_iqd        integer,  -- for each one it keeps after those
    tries_each     integer,  -- photos made from one original, until one is kept or the month ends
    shop_tries     integer,  -- photos made for one shop besides those its fees cover (start_photo_edit)
    shop_day       integer,  -- runs a day for one shop, failed ones too: each asks the AI
    platform_day   integer,  -- runs a day for all shops together
    never_paid_day integer,  -- the part of platform_day that shops which never paid a month share
    stuck_after    interval  -- a run with no answer by then counts as failed
)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT 5,
           CASE WHEN EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant AND t.plan = 'internal')
                THEN 0 ELSE 250 END,
           3,
           CASE WHEN EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant AND t.plan = 'internal')
                THEN 90 ELSE 15 END,
           60, 500, 250, interval '10 minutes';
$function$;
REVOKE ALL ON FUNCTION public.photo_edit_rules(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Whether a shop ever paid for a month: the test consume_ai_budget uses, where
-- our own house shops count as paying.
CREATE OR REPLACE FUNCTION public.photo_edit_shop_paid(p_tenant uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (SELECT 1 FROM public.wallet_transactions w
                    WHERE w.tenant_id = p_tenant AND w.type = 'charge'
                      AND w.reference_id LIKE 'subscription:%' AND w.amount_iqd < 0)
        OR EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant AND t.plan = 'internal');
$function$;
REVOKE ALL ON FUNCTION public.photo_edit_shop_paid(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- What the shop may still do, as the phone shows it and as keeping
-- a photo charges it.
CREATE OR REPLACE FUNCTION public.photo_edit_allowance(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_rules record;
    v_used integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'photo_edit_allowance is for the server only' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_rules FROM public.photo_edit_rules(p_tenant);
    SELECT count(*) INTO v_used
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND e.kept_at IS NOT NULL;

    RETURN jsonb_build_object(
        'free_left', greatest(v_rules.free_photos - v_used, 0),
        'fee_iqd', v_rules.fee_iqd,
        'tries_each', v_rules.tries_each);
END;
$function$;
REVOKE ALL ON FUNCTION public.photo_edit_allowance(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.photo_edit_allowance(uuid) TO service_role;

-- 2. The photos on a product --------------------------------------------------
-- A product's photos are its main one (products.image_url) and the strip
-- beside it (product_images).
CREATE OR REPLACE FUNCTION public.product_has_photo(p_product uuid, p_photo text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (SELECT 1 FROM public.products p WHERE p.id = p_product AND p.image_url = p_photo)
        OR EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = p_product AND i.image_url = p_photo);
$function$;
REVOKE ALL ON FUNCTION public.product_has_photo(uuid, text) FROM PUBLIC, anon, authenticated, service_role;

-- Puts p_to in the place of the first of p_from that is on the product, and
-- says which one left. Null when none of them is there.
CREATE OR REPLACE FUNCTION public.replace_product_photo(p_product uuid, p_from text[], p_to text)
RETURNS text
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_from text;
BEGIN
    FOREACH v_from IN ARRAY p_from LOOP
        UPDATE public.products p SET image_url = p_to
         WHERE p.id = p_product AND p.image_url = v_from;
        IF FOUND THEN
            RETURN v_from;
        END IF;

        UPDATE public.product_images i SET image_url = p_to
         WHERE i.image_url = v_from
           AND i.id = (SELECT x.id FROM public.product_images x
                        WHERE x.product_id = p_product AND x.image_url = v_from
                        ORDER BY x.display_order, x.id LIMIT 1);
        IF FOUND THEN
            RETURN v_from;
        END IF;
    END LOOP;
    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.replace_product_photo(uuid, text[], text) FROM PUBLIC, anon, authenticated, service_role;

-- 3. One try, from the tap to the photo ---------------------------------------
CREATE OR REPLACE FUNCTION public.start_photo_edit(
    p_tenant uuid,
    p_user uuid,
    p_id uuid,
    p_product uuid,
    p_photo text,
    p_background text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_rules record;
    v_month timestamptz := public.plan_month_start();
    v_today timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
    v_same public.product_photo_edits;
    v_source text;
    v_last_kept timestamptz;
    v_tries integer;
    v_made integer;
    v_paid_for integer;
    v_kept integer;
    v_by_month boolean;
    v_runs integer;
    v_runs_shop integer;
    v_runs_never_paid integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'start_photo_edit is for the server only' USING ERRCODE = '42501';
    END IF;
    IF public.tenant_is_demo(p_tenant) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'demo');
    END IF;
    SELECT * INTO v_rules FROM public.photo_edit_rules(p_tenant);

    -- One tap at a time in a shop, so two never pass a limit together.
    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));

    -- The same tap again: say how it stands and run nothing.
    SELECT * INTO v_same FROM public.product_photo_edits e WHERE e.id = p_id;
    IF FOUND THEN
        IF v_same.tenant_id <> p_tenant THEN
            RETURN jsonb_build_object('ok', false, 'why', 'gone');
        END IF;
        RETURN jsonb_build_object('ok', true, 'run', false, 'status',
            CASE WHEN v_same.status = 'working' AND v_same.created_at <= now() - v_rules.stuck_after
                 THEN 'failed' ELSE v_same.status END);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = p_product AND p.tenant_id = p_tenant)
       OR NOT public.product_has_photo(p_product, p_photo) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    -- An AI photo is made again from its original, never from itself.
    SELECT e.source_url INTO v_source
      FROM public.product_photo_edits e
     WHERE e.product_id = p_product AND e.result_url = p_photo;
    v_source := coalesce(v_source, p_photo);

    -- This month's photos of this original, the ones still being made too. A run that failed
    -- gave none, so it is not a try; a kept photo opens its original again.
    SELECT max(e.kept_at) INTO v_last_kept
      FROM public.product_photo_edits e
     WHERE e.product_id = p_product AND e.source_url = v_source;
    SELECT count(*) INTO v_tries
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND e.created_at >= v_month
       AND e.product_id = p_product AND e.source_url = v_source
       AND e.created_at > coalesce(v_last_kept, '-infinity')
       AND (e.result_url IS NOT NULL OR (e.status = 'working' AND e.created_at > now() - v_rules.stuck_after));
    IF v_tries >= v_rules.tries_each THEN
        RETURN jsonb_build_object('ok', false, 'why', 'tries');
    END IF;

    -- Every photo made costs us, used or not. A shop that never paid for one
    -- has shop_tries in all; one that did (and our own) has them every month.
    -- Each photo paid for opens tries_each more, and so does the last free one:
    -- the next photo is the first that can be paid for.
    SELECT count(*),
           count(*) FILTER (WHERE e.fee_iqd > 0 AND e.kept_at >= v_month),
           coalesce(bool_or(e.fee_iqd > 0), false) OR v_rules.fee_iqd = 0
      INTO v_kept, v_paid_for, v_by_month
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND e.kept_at IS NOT NULL;
    SELECT count(*) INTO v_made
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND (NOT v_by_month OR e.created_at >= v_month)
       AND (e.result_url IS NOT NULL OR (e.status = 'working' AND e.created_at > now() - v_rules.stuck_after));
    IF v_made >= v_rules.shop_tries + v_rules.tries_each * (v_paid_for + (v_kept >= v_rules.free_photos)::integer) THEN
        RETURN jsonb_build_object('ok', false, 'why', CASE WHEN v_by_month THEN 'month' ELSE 'free' END);
    END IF;

    -- What we spend in a day, exact across shops. Always taken after the
    -- shop's own lock, and by nothing else, so two shops never lock each other.
    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:every shop'));
    SELECT coalesce(sum(d.runs), 0),
           coalesce(sum(d.runs) FILTER (WHERE d.tenant_id = p_tenant), 0),
           coalesce(sum(d.runs) FILTER (WHERE NOT public.photo_edit_shop_paid(d.tenant_id)), 0)
      INTO v_runs, v_runs_shop, v_runs_never_paid
      FROM (SELECT e.tenant_id, count(*) AS runs
              FROM public.product_photo_edits e
             WHERE e.created_at >= v_today
             GROUP BY e.tenant_id) d;
    IF v_runs_shop >= v_rules.shop_day
       OR v_runs >= v_rules.platform_day
       OR (v_runs_never_paid >= v_rules.never_paid_day AND NOT public.photo_edit_shop_paid(p_tenant)) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'busy');
    END IF;

    INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, created_by)
    VALUES (p_id, p_tenant, p_product, v_source, p_photo, p_background, p_user);
    RETURN jsonb_build_object('ok', true, 'run', true, 'source_url', v_source);
END;
$function$;
REVOKE ALL ON FUNCTION public.start_photo_edit(uuid, uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_photo_edit(uuid, uuid, uuid, uuid, text, text) TO service_role;

-- The photo the AI made, or why it made none. ok is false when the run is not
-- waiting any more (answered already, or older than the 10 minutes): the
-- server then deletes the file it just saved.
CREATE OR REPLACE FUNCTION public.finish_photo_edit(p_id uuid, p_result text, p_failure text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'finish_photo_edit is for the server only' USING ERRCODE = '42501';
    END IF;
    IF (p_result IS NULL) = (p_failure IS NULL) THEN
        RAISE EXCEPTION 'finish_photo_edit needs a photo or a failure, not both' USING ERRCODE = '22023';
    END IF;

    UPDATE public.product_photo_edits e
       SET status = CASE WHEN p_result IS NULL THEN 'failed' ELSE 'ready' END,
           result_url = p_result,
           failure = p_failure,
           finished_at = now()
     WHERE e.id = p_id AND e.status = 'working'
       AND e.created_at > now() - (SELECT r.stuck_after FROM public.photo_edit_rules(e.tenant_id) r);
    RETURN jsonb_build_object('ok', FOUND);
END;
$function$;
REVOKE ALL ON FUNCTION public.finish_photo_edit(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_photo_edit(uuid, text, text) TO service_role;

-- 4. The merchant's answer ----------------------------------------------------
-- Dismisses every open try of one original and lists the files that may be
-- deleted. A run still going is left alone, and so is a photo that was used.
CREATE OR REPLACE FUNCTION public.clear_photo_edits(p_tenant uuid, p_product uuid, p_source text)
RETURNS jsonb
LANGUAGE sql
SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH cleared AS (
        UPDATE public.product_photo_edits e
           SET status = 'dismissed', decided_at = now()
         WHERE e.tenant_id = p_tenant AND e.product_id = p_product AND e.source_url = p_source
           AND (e.status IN ('ready', 'failed')
                OR (e.status = 'working'
                    AND e.created_at <= now() - (SELECT r.stuck_after FROM public.photo_edit_rules(p_tenant) r)))
        RETURNING e.result_url
    )
    SELECT coalesce(jsonb_agg(c.result_url) FILTER (WHERE c.result_url IS NOT NULL), '[]'::jsonb) FROM cleared c;
$function$;
REVOKE ALL ON FUNCTION public.clear_photo_edits(uuid, uuid, text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.keep_photo_edit(p_tenant uuid, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_edit public.product_photo_edits;
    v_allowance jsonb;
    v_charge jsonb;
    v_fee integer := 0;
    v_left text;
    v_drop jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'keep_photo_edit is for the server only' USING ERRCODE = '42501';
    END IF;

    -- One tap at a time in a shop: a double tap pays once, and two photos
    -- never share the last free place.
    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    SELECT * INTO v_edit FROM public.product_photo_edits e WHERE e.id = p_id AND e.tenant_id = p_tenant;
    IF v_edit.product_id IS NULL OR v_edit.status = 'dismissed' THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;
    IF v_edit.status IN ('working', 'failed') THEN
        RETURN jsonb_build_object('ok', false, 'why', 'not_ready');
    END IF;

    -- The product's photos stay as they are from here to the end. The strip
    -- before the product, as swap_product_main_photo locks them.
    PERFORM 1 FROM public.product_images i WHERE i.product_id = v_edit.product_id ORDER BY i.id FOR UPDATE;
    PERFORM 1 FROM public.products p WHERE p.id = v_edit.product_id FOR UPDATE;
    -- Taken off the product by hand since: its file may be deleted too.
    IF v_edit.status = 'kept' AND NOT public.product_has_photo(v_edit.product_id, v_edit.result_url) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    -- Counted and paid for the first time it is used, never again.
    IF v_edit.kept_at IS NULL THEN
        v_allowance := public.photo_edit_allowance(p_tenant);
        IF (v_allowance ->> 'free_left')::integer = 0 AND (v_allowance ->> 'fee_iqd')::integer > 0 THEN
            v_charge := public.charge_wallet_core(p_tenant, (v_allowance ->> 'fee_iqd')::integer,
                                                  'AI product photo', 'photo_edit:' || p_id::text);
            IF (v_charge ->> 'success')::boolean IS NOT TRUE THEN
                RETURN jsonb_build_object('ok', false, 'why', 'wallet');
            END IF;
            v_fee := (v_charge ->> 'charged')::integer;
        END IF;
    END IF;

    -- It goes where this photo is now: the one it was made for, else the
    -- original, else the other AI photo made from the same original.
    v_left := public.replace_product_photo(
        v_edit.product_id,
        ARRAY[v_edit.result_url, v_edit.replaces_url, v_edit.source_url]
            || ARRAY(SELECT e.result_url FROM public.product_photo_edits e
                      WHERE e.product_id = v_edit.product_id AND e.source_url = v_edit.source_url
                        AND e.status = 'kept'),
        v_edit.result_url);
    IF v_left IS NULL THEN
        -- None of them is there: the main photo when it is empty, else the last of the strip.
        UPDATE public.products p SET image_url = v_edit.result_url
         WHERE p.id = v_edit.product_id AND coalesce(btrim(p.image_url), '') = '';
        IF NOT FOUND THEN
            INSERT INTO public.product_images (tenant_id, product_id, image_url, alt_text, display_order)
            SELECT p_tenant, v_edit.product_id, v_edit.result_url, '', coalesce(max(i.display_order), -1) + 1
              FROM public.product_images i
             WHERE i.product_id = v_edit.product_id;
        END IF;
    END IF;

    -- The AI photo it took the place of may come back, free.
    UPDATE public.product_photo_edits e
       SET status = 'restored', decided_at = now()
     WHERE e.product_id = v_edit.product_id AND e.result_url = v_left AND e.id <> p_id;
    UPDATE public.product_photo_edits e
       SET status = 'kept', fee_iqd = e.fee_iqd + v_fee, kept_at = coalesce(e.kept_at, now()), decided_at = now()
     WHERE e.id = p_id;
    v_drop := public.clear_photo_edits(p_tenant, v_edit.product_id, v_edit.source_url);

    RETURN jsonb_build_object(
        'ok', true,
        'fee_iqd', v_fee,
        'free_left', public.photo_edit_allowance(p_tenant) -> 'free_left',
        'drop', v_drop);
END;
$function$;
REVOKE ALL ON FUNCTION public.keep_photo_edit(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.keep_photo_edit(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.dismiss_photo_edit(p_tenant uuid, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_edit public.product_photo_edits;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'dismiss_photo_edit is for the server only' USING ERRCODE = '42501';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    -- A try that is not there needs no dismissing: nothing to drop.
    SELECT * INTO v_edit FROM public.product_photo_edits e WHERE e.id = p_id AND e.tenant_id = p_tenant;
    RETURN jsonb_build_object('ok', true,
        'drop', public.clear_photo_edits(p_tenant, v_edit.product_id, v_edit.source_url));
END;
$function$;
REVOKE ALL ON FUNCTION public.dismiss_photo_edit(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dismiss_photo_edit(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.restore_photo_edit(p_tenant uuid, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_edit public.product_photo_edits;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'restore_photo_edit is for the server only' USING ERRCODE = '42501';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    SELECT * INTO v_edit FROM public.product_photo_edits e WHERE e.id = p_id AND e.tenant_id = p_tenant;
    IF v_edit.product_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    -- The original is on the product already when only the answer to the first
    -- tap was lost: that is a yes too.
    IF public.replace_product_photo(v_edit.product_id, ARRAY[v_edit.result_url, v_edit.source_url], v_edit.source_url) IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'why', 'changed');
    END IF;
    UPDATE public.product_photo_edits e
       SET status = 'restored', decided_at = now()
     WHERE e.id = p_id AND e.status = 'kept';
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.restore_photo_edit(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_photo_edit(uuid, uuid) TO service_role;
