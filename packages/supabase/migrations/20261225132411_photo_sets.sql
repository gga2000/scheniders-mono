-- Photo sets: more photos of a product out of one (Ali, 25 Dec 2026). A tap
-- makes four (clean, in a scene, from the side, close up); the merchant may add
-- scenes, angles or a place in their own words, uses the ones they like and
-- lets the rest go.
--
-- Each photo is a row of product_photo_edits, as before, with
--   look      clean: the merchant's photo on a plain background; it takes the
--             place of that photo, as it always did.
--             Any other look is a photo beside it: it is added to the strip
--             and never takes the place of anything.
--             The names are the app's (lib/product-photos/looks.ts); here only
--             clean, back and words have rules of their own.
--   words     the merchant's own words for the place, with look words only.
--   side_url  a second photo of the merchant's, of another side.
--   set_id    the sitting it was made in. Empty for a clean photo made alone:
--             those are decided one photo at a time, a sitting all together.
--   in_set    one of the four of the set, which share one price.
--
-- What a photo costs, when it is used and only then: clean 100 IQD, any other
-- 250, the four of a set never more than 500 together. What pays for it, in
-- this order (Ali, 25 Dec 2026: "a b and c can't we impliment all"):
--   plan    photos that come with the plan each month (Team 20, Business 60).
--           A trial has none: its shop has the five free ones to try with.
--   free    the five every shop has, once.
--   pack    photos bought before, cheaper by the dozen; they never run out.
--           For scenes and angles: a clean photo costs less than one of a pack,
--           so it is never taken from there.
--   wallet  its price.
-- One of the plan, the free ones or a pack pays for one photo with a price, the
-- dearest first. The four of a set cost 500, two photos' worth, so they take
-- two and not four.

ALTER TABLE public.product_photo_edits
    ADD COLUMN IF NOT EXISTS look text NOT NULL DEFAULT 'clean',
    ADD COLUMN IF NOT EXISTS words text,
    ADD COLUMN IF NOT EXISTS side_url text,
    ADD COLUMN IF NOT EXISTS set_id uuid,
    ADD COLUMN IF NOT EXISTS in_set boolean NOT NULL DEFAULT false,
    -- What it was worth when it was first used, whoever paid; fee_iqd is what the wallet paid.
    ADD COLUMN IF NOT EXISTS price_iqd integer NOT NULL DEFAULT 0 CHECK (price_iqd >= 0),
    -- What paid for it. Empty until it is used, and when it cost nothing.
    ADD COLUMN IF NOT EXISTS paid_with text CHECK (paid_with IN ('plan', 'free', 'pack', 'wallet'));

-- The photos used before this file: the wallet paid, or a free place did.
UPDATE public.product_photo_edits
   SET price_iqd = fee_iqd,
       paid_with = CASE WHEN fee_iqd > 0 THEN 'wallet' ELSE 'free' END
 WHERE kept_at IS NOT NULL AND paid_with IS NULL;

ALTER TABLE public.product_photo_edits
    DROP CONSTRAINT IF EXISTS product_photo_edits_look,
    ADD CONSTRAINT product_photo_edits_look CHECK (
        look ~ '^[a-z]{2,20}$'
        AND (look = 'words') = (words IS NOT NULL)
        AND (words IS NULL OR length(words) BETWEEN 2 AND 200)
        AND (side_url IS NULL OR length(side_url) BETWEEN 1 AND 2048)
        AND (look <> 'back' OR side_url IS NOT NULL)
        AND (set_id IS NOT NULL OR (look = 'clean' AND NOT in_set))
        AND (look <> 'words' OR NOT in_set)
    );

CREATE INDEX IF NOT EXISTS idx_product_photo_edits_set ON public.product_photo_edits (set_id) WHERE set_id IS NOT NULL;

-- The packs a shop bought. For our server only: the phone hears what is left of them.
CREATE TABLE IF NOT EXISTS public.photo_packs (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    photos     integer NOT NULL CHECK (photos > 0),
    price_iqd  integer NOT NULL CHECK (price_iqd > 0),
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_photo_packs_tenant ON public.photo_packs (tenant_id);
CREATE INDEX IF NOT EXISTS idx_photo_packs_created_by ON public.photo_packs (created_by) WHERE created_by IS NOT NULL;
ALTER TABLE public.photo_packs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.photo_packs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.photo_packs TO service_role;

-- 1. The rules ----------------------------------------------------------------
-- Every number in one place, the prices of a set now too.
DROP FUNCTION IF EXISTS public.photo_edit_rules(uuid);
CREATE FUNCTION public.photo_edit_rules(p_tenant uuid)
RETURNS TABLE (
    free_photos    integer,  -- photos a shop keeps free, once, not every month
    fee_iqd        integer,  -- for each clean one it keeps after those
    look_fee_iqd   integer,  -- for each one of another look
    set_fee_iqd    integer,  -- the most the four of a set cost together
    plan_photos    integer,  -- photos that come with the plan, every month
    packs          jsonb,    -- what can be bought: [{photos, price_iqd}]
    tries_each     integer,  -- photos made of one look of one original, until one is kept or the month ends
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
           CASE WHEN h.house THEN 0 ELSE 100 END,
           CASE WHEN h.house THEN 0 ELSE 250 END,
           CASE WHEN h.house THEN 0 ELSE 500 END,
           h.plan_photos,
           CASE WHEN h.house THEN '[]'::jsonb
                ELSE '[{"photos": 10, "price_iqd": 2000}, {"photos": 30, "price_iqd": 5000}, {"photos": 100, "price_iqd": 12500}]'::jsonb END,
           3,
           CASE WHEN h.house THEN 200 ELSE 15 END,
           60, 500, 250, interval '10 minutes'
      FROM (SELECT coalesce(bool_or(t.plan = 'internal'), false) AS house,
                   coalesce(max(CASE WHEN t.status <> 'active' THEN 0
                                     WHEN t.plan = 'growth' THEN 20
                                     WHEN t.plan IN ('professional', 'enterprise') THEN 60
                                     ELSE 0 END), 0) AS plan_photos
              FROM public.tenants t WHERE t.id = p_tenant) h;
$function$;
REVOKE ALL ON FUNCTION public.photo_edit_rules(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- What is left of each of the ways to pay.
CREATE OR REPLACE FUNCTION public.photo_edit_left(p_tenant uuid)
RETURNS TABLE (plan_left integer, once_left integer, pack_left integer)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT greatest(r.plan_photos - u.plan_used, 0),
           greatest(r.free_photos - u.once_used, 0),
           greatest(b.photos - u.pack_used, 0)
      FROM public.photo_edit_rules(p_tenant) r,
           (SELECT count(*) FILTER (WHERE e.paid_with = 'plan' AND e.kept_at >= public.plan_month_start())::integer AS plan_used,
                   count(*) FILTER (WHERE e.paid_with = 'free')::integer AS once_used,
                   count(*) FILTER (WHERE e.paid_with = 'pack')::integer AS pack_used
              FROM public.product_photo_edits e
             WHERE e.tenant_id = p_tenant AND e.kept_at IS NOT NULL) u,
           (SELECT coalesce(sum(k.photos), 0)::integer AS photos FROM public.photo_packs k WHERE k.tenant_id = p_tenant) b;
$function$;
REVOKE ALL ON FUNCTION public.photo_edit_left(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- What the phone shows. free_left is what costs nothing now: the plan's of this month and the five.
CREATE OR REPLACE FUNCTION public.photo_edit_allowance(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_rules record;
    v_left record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'photo_edit_allowance is for the server only' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_rules FROM public.photo_edit_rules(p_tenant);
    SELECT * INTO v_left FROM public.photo_edit_left(p_tenant);

    RETURN jsonb_build_object(
        'free_left', v_left.plan_left + v_left.once_left,
        'plan_photos', v_rules.plan_photos,
        'pack_left', v_left.pack_left,
        'packs', v_rules.packs,
        'fee_iqd', v_rules.fee_iqd,
        'look_fee_iqd', v_rules.look_fee_iqd,
        'set_fee_iqd', v_rules.set_fee_iqd,
        'tries_each', v_rules.tries_each);
END;
$function$;
REVOKE ALL ON FUNCTION public.photo_edit_allowance(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.photo_edit_allowance(uuid) TO service_role;

-- 2. One try, from the tap to the photo ---------------------------------------
-- The app of before this file calls it with the first six: a clean photo made alone.
DROP FUNCTION IF EXISTS public.start_photo_edit(uuid, uuid, uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.start_photo_edit(uuid, uuid, uuid, uuid, text, text, text, text, text, uuid, boolean);
CREATE FUNCTION public.start_photo_edit(
    p_tenant uuid,
    p_user uuid,
    p_id uuid,
    p_product uuid,
    p_photo text,
    p_background text,
    p_look text DEFAULT 'clean',
    p_words text DEFAULT NULL,
    p_side text DEFAULT NULL,
    p_set uuid DEFAULT NULL,
    p_in_set boolean DEFAULT false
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
    v_side text;
    v_last_kept timestamptz;
    v_tries integer;
    v_made integer;
    v_left record;
    v_paid integer;
    v_pack_used integer;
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
       OR NOT public.product_has_photo(p_product, p_photo)
       OR (p_side IS NOT NULL AND NOT public.product_has_photo(p_product, p_side)) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    -- An AI photo is made again from its original, never from itself.
    SELECT e.source_url INTO v_source
      FROM public.product_photo_edits e
     WHERE e.product_id = p_product AND e.result_url = p_photo;
    v_source := coalesce(v_source, p_photo);
    -- The other side too, and only when it is another photo.
    SELECT e.source_url INTO v_side
      FROM public.product_photo_edits e
     WHERE e.product_id = p_product AND e.result_url = p_side;
    v_side := nullif(coalesce(v_side, p_side), v_source);
    IF p_look = 'back' AND v_side IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    -- A sitting is of one photo, and a set is of four looks at most: they share one price.
    IF EXISTS (SELECT 1 FROM public.product_photo_edits e
                WHERE e.set_id = p_set AND (e.tenant_id, e.source_url) IS DISTINCT FROM (p_tenant, v_source))
       OR (p_in_set AND (SELECT count(DISTINCT e.look) FROM public.product_photo_edits e
                          WHERE e.set_id = p_set AND e.in_set AND e.look <> p_look) >= 4) THEN
        RAISE EXCEPTION 'this photo does not belong to that set' USING ERRCODE = '22023';
    END IF;

    -- This month's photos of this look of this original, the ones still being made too. A run that failed
    -- gave none, so it is not a try; a kept photo opens its original again.
    SELECT max(e.kept_at) INTO v_last_kept
      FROM public.product_photo_edits e
     WHERE e.product_id = p_product AND e.source_url = v_source
       AND e.look = p_look AND e.words IS NOT DISTINCT FROM p_words;
    SELECT count(*) INTO v_tries
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND e.created_at >= v_month
       AND e.product_id = p_product AND e.source_url = v_source
       AND e.look = p_look AND e.words IS NOT DISTINCT FROM p_words
       AND e.created_at > coalesce(v_last_kept, '-infinity')
       AND (e.result_url IS NOT NULL OR (e.status = 'working' AND e.created_at > now() - v_rules.stuck_after));
    IF v_tries >= v_rules.tries_each THEN
        RETURN jsonb_build_object('ok', false, 'why', 'tries');
    END IF;

    -- Every photo made costs us, used or not. A shop that never paid for one
    -- has shop_tries in all; one that did, by the photo, in a pack or with its
    -- plan (and our own), has them every month. Every price of a clean photo
    -- paid opens tries_each more, so does each photo of the plan and of a pack,
    -- and so does the last free one: the next photo is the first to be paid for.
    SELECT * INTO v_left FROM public.photo_edit_left(p_tenant);
    SELECT coalesce(sum(e.fee_iqd) FILTER (WHERE e.kept_at >= v_month), 0),
           count(*) FILTER (WHERE e.paid_with = 'pack' AND e.kept_at >= v_month),
           coalesce(bool_or(e.fee_iqd > 0), false) OR v_rules.fee_iqd = 0 OR v_rules.plan_photos > 0
               OR EXISTS (SELECT 1 FROM public.photo_packs k WHERE k.tenant_id = p_tenant)
      INTO v_paid, v_pack_used, v_by_month
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND e.kept_at IS NOT NULL;
    SELECT count(*) INTO v_made
      FROM public.product_photo_edits e
     WHERE e.tenant_id = p_tenant AND (NOT v_by_month OR e.created_at >= v_month)
       AND (e.result_url IS NOT NULL OR (e.status = 'working' AND e.created_at > now() - v_rules.stuck_after));
    IF v_made >= v_rules.shop_tries + v_rules.tries_each * (
            v_paid / greatest(v_rules.fee_iqd, 1) + (v_left.once_left = 0)::integer
            + v_rules.plan_photos + v_left.pack_left + v_pack_used) THEN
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

    INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, created_by,
                                            look, words, side_url, set_id, in_set)
    VALUES (p_id, p_tenant, p_product, v_source, p_photo, p_background, p_user,
            p_look, p_words, v_side, p_set, p_in_set);
    RETURN jsonb_build_object('ok', true, 'run', true, 'source_url', v_source)
        || CASE WHEN v_side IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('side_url', v_side) END;
END;
$function$;
REVOKE ALL ON FUNCTION public.start_photo_edit(uuid, uuid, uuid, uuid, text, text, text, text, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_photo_edit(uuid, uuid, uuid, uuid, text, text, text, text, text, uuid, boolean) TO service_role;

-- 3. The merchant's answer ----------------------------------------------------
-- Dismisses every open try of one original (made alone, or in this sitting) and
-- lists the files that may be deleted. A run still going is left alone, and so
-- is a photo that was used.
DROP FUNCTION IF EXISTS public.clear_photo_edits(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.clear_photo_edits(uuid, uuid, text, uuid);
CREATE FUNCTION public.clear_photo_edits(p_tenant uuid, p_product uuid, p_source text, p_set uuid)
RETURNS jsonb
LANGUAGE sql
SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH cleared AS (
        UPDATE public.product_photo_edits e
           SET status = 'dismissed', decided_at = now()
         WHERE e.tenant_id = p_tenant AND e.product_id = p_product AND e.source_url = p_source
           AND e.set_id IS NOT DISTINCT FROM p_set
           AND (e.status IN ('ready', 'failed')
                OR (e.status = 'working'
                    AND e.created_at <= now() - (SELECT r.stuck_after FROM public.photo_edit_rules(p_tenant) r)))
        RETURNING e.result_url
    )
    SELECT coalesce(jsonb_agg(c.result_url) FILTER (WHERE c.result_url IS NOT NULL), '[]'::jsonb) FROM cleared c;
$function$;
REVOKE ALL ON FUNCTION public.clear_photo_edits(uuid, uuid, text, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Uses one photo, or several of one sitting together: all of them are paid for
-- and on the product, or none is.
CREATE OR REPLACE FUNCTION public.keep_photo_edits(p_tenant uuid, p_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_rules record;
    v_edit public.product_photo_edits;
    v_first public.product_photo_edits;
    v_count integer;
    v_left_of record;
    v_price integer;
    v_set_price integer;
    v_with text;
    v_first_paid uuid;
    v_total integer := 0;
    v_charge jsonb;
    v_left text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'keep_photo_edits is for the server only' USING ERRCODE = '42501';
    END IF;

    -- One tap at a time in a shop: a double tap pays once, and two photos
    -- never share the last free place.
    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    SELECT count(*) INTO v_count FROM public.product_photo_edits e
     WHERE e.id = ANY (p_ids) AND e.tenant_id = p_tenant AND e.product_id IS NOT NULL AND e.status <> 'dismissed';
    IF v_count = 0 OR v_count <> (SELECT count(DISTINCT i) FROM unnest(p_ids) i) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;
    IF EXISTS (SELECT 1 FROM public.product_photo_edits e WHERE e.id = ANY (p_ids) AND e.status IN ('working', 'failed')) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'not_ready');
    END IF;
    SELECT * INTO v_first FROM public.product_photo_edits e WHERE e.id = ANY (p_ids) ORDER BY e.id LIMIT 1;
    IF v_count > 1 AND EXISTS (SELECT 1 FROM public.product_photo_edits e
                                WHERE e.id = ANY (p_ids)
                                  AND (e.set_id IS NULL OR e.set_id <> v_first.set_id OR e.product_id <> v_first.product_id)) THEN
        RAISE EXCEPTION 'photos used together are of one set' USING ERRCODE = '22023';
    END IF;

    -- The product's photos stay as they are from here to the end. The strip
    -- before the product, as swap_product_main_photo locks them.
    PERFORM 1 FROM public.product_images i WHERE i.product_id = v_first.product_id ORDER BY i.id FOR UPDATE;
    PERFORM 1 FROM public.products p WHERE p.id = v_first.product_id FOR UPDATE;
    -- Taken off the product by hand since: its file may be deleted too.
    IF EXISTS (SELECT 1 FROM public.product_photo_edits e
                WHERE e.id = ANY (p_ids) AND e.status = 'kept' AND NOT public.product_has_photo(e.product_id, e.result_url)) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    -- Counted and paid for the first time it is used, never again. The dearest
    -- first, so what is free or bought before is spent where it saves most.
    SELECT * INTO v_rules FROM public.photo_edit_rules(p_tenant);
    SELECT * INTO v_left_of FROM public.photo_edit_left(p_tenant);
    SELECT coalesce(sum(e.price_iqd), 0) INTO v_set_price
      FROM public.product_photo_edits e WHERE e.set_id = v_first.set_id AND e.in_set AND e.kept_at IS NOT NULL;
    FOR v_edit IN SELECT * FROM public.product_photo_edits e
                   WHERE e.id = ANY (p_ids) AND e.kept_at IS NULL
                   ORDER BY e.look = 'clean', e.created_at, e.id LOOP
        v_price := CASE WHEN v_edit.look = 'clean' THEN v_rules.fee_iqd ELSE v_rules.look_fee_iqd END;
        -- A second photo of the same look is not one of the four.
        IF v_edit.in_set AND NOT EXISTS (SELECT 1 FROM public.product_photo_edits e
                                          WHERE e.set_id = v_edit.set_id AND e.in_set AND e.look = v_edit.look AND e.id <> v_edit.id
                                            AND (e.kept_at IS NOT NULL
                                                 OR (e.id = ANY (p_ids) AND (e.created_at, e.id) < (v_edit.created_at, v_edit.id)))) THEN
            v_price := least(v_price, greatest(v_rules.set_fee_iqd - v_set_price, 0));
            v_set_price := v_set_price + v_price;
        END IF;
        CONTINUE WHEN v_price = 0;

        IF v_left_of.plan_left > 0 THEN
            v_with := 'plan';
            v_left_of.plan_left := v_left_of.plan_left - 1;
        ELSIF v_left_of.once_left > 0 THEN
            v_with := 'free';
            v_left_of.once_left := v_left_of.once_left - 1;
        ELSIF v_left_of.pack_left > 0 AND v_edit.look <> 'clean' THEN
            v_with := 'pack';
            v_left_of.pack_left := v_left_of.pack_left - 1;
        ELSE
            v_with := 'wallet';
            v_total := v_total + v_price;
            v_first_paid := coalesce(v_first_paid, v_edit.id);
        END IF;
        UPDATE public.product_photo_edits e
           SET price_iqd = v_price, paid_with = v_with, fee_iqd = CASE WHEN v_with = 'wallet' THEN v_price ELSE 0 END
         WHERE e.id = v_edit.id;
    END LOOP;
    IF v_total > 0 THEN
        v_charge := public.charge_wallet_core(p_tenant, v_total, 'AI product photo', 'photo_edit:' || v_first_paid::text);
        IF (v_charge ->> 'success')::boolean IS NOT TRUE THEN
            -- Nothing was paid, so nothing is written down as paid.
            UPDATE public.product_photo_edits e
               SET price_iqd = 0, paid_with = NULL, fee_iqd = 0
             WHERE e.id = ANY (p_ids) AND e.kept_at IS NULL;
            RETURN jsonb_build_object('ok', false, 'why', 'wallet');
        END IF;
    END IF;

    FOR v_edit IN SELECT * FROM public.product_photo_edits e
                   WHERE e.id = ANY (p_ids) ORDER BY e.look <> 'clean', e.created_at, e.id LOOP
        v_left := CASE
            -- A photo beside the others takes no place: it is there already, or added below.
            WHEN v_edit.look <> 'clean' THEN
                CASE WHEN public.product_has_photo(v_edit.product_id, v_edit.result_url) THEN v_edit.result_url END
            -- It goes where this photo is now: the one it was made for, else the
            -- original, else the other clean photo made from the same original.
            ELSE public.replace_product_photo(
                v_edit.product_id,
                ARRAY[v_edit.result_url, v_edit.replaces_url, v_edit.source_url]
                    || ARRAY(SELECT e.result_url FROM public.product_photo_edits e
                              WHERE e.product_id = v_edit.product_id AND e.source_url = v_edit.source_url
                                AND e.look = 'clean' AND e.status = 'kept'),
                v_edit.result_url)
        END;
        IF v_left IS NULL THEN
            -- Not there: the main photo when it is empty, else the last of the strip.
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
         WHERE e.product_id = v_edit.product_id AND e.result_url = v_left AND e.id <> v_edit.id;
        UPDATE public.product_photo_edits e
           SET status = 'kept',
               kept_at = coalesce(e.kept_at, now()),
               decided_at = now()
         WHERE e.id = v_edit.id;
    END LOOP;

    RETURN jsonb_build_object(
        'ok', true,
        'fee_iqd', v_total,
        'free_left', v_left_of.plan_left + v_left_of.once_left,
        'pack_left', v_left_of.pack_left,
        'drop', public.clear_photo_edits(p_tenant, v_first.product_id, v_first.source_url, v_first.set_id));
END;
$function$;
REVOKE ALL ON FUNCTION public.keep_photo_edits(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.keep_photo_edits(uuid, uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.keep_photo_edit(p_tenant uuid, p_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT public.keep_photo_edits(p_tenant, ARRAY[p_id]);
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
        'drop', public.clear_photo_edits(p_tenant, v_edit.product_id, v_edit.source_url, v_edit.set_id));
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

    -- A photo beside the others only leaves the strip. The same tap again finds it gone, and that is a yes too.
    IF v_edit.look <> 'clean' AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_edit.product_id AND p.image_url IS DISTINCT FROM v_edit.result_url) THEN
        DELETE FROM public.product_images i WHERE i.product_id = v_edit.product_id AND i.image_url = v_edit.result_url;
        UPDATE public.product_photo_edits e
           SET status = 'restored', decided_at = now()
         WHERE e.id = p_id AND e.status = 'kept';
        RETURN jsonb_build_object('ok', true);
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

-- 4. Packs --------------------------------------------------------------------
-- Buys a pack from the wallet. The same tap again buys nothing more.
CREATE OR REPLACE FUNCTION public.buy_photo_pack(p_tenant uuid, p_user uuid, p_id uuid, p_photos integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_price integer;
    v_same public.photo_packs;
    v_charge jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'buy_photo_pack is for the server only' USING ERRCODE = '42501';
    END IF;
    IF public.tenant_is_demo(p_tenant) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'demo');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    SELECT * INTO v_same FROM public.photo_packs k WHERE k.id = p_id;
    IF FOUND THEN
        IF v_same.tenant_id <> p_tenant THEN
            RETURN jsonb_build_object('ok', false, 'why', 'gone');
        END IF;
    ELSE
        SELECT (k ->> 'price_iqd')::integer INTO v_price
          FROM public.photo_edit_rules(p_tenant) r, jsonb_array_elements(r.packs) k
         WHERE (k ->> 'photos')::integer = p_photos;
        IF v_price IS NULL THEN
            RETURN jsonb_build_object('ok', false, 'why', 'gone');
        END IF;
        v_charge := public.charge_wallet_core(p_tenant, v_price, 'AI photo pack', 'photo_pack:' || p_id::text);
        IF (v_charge ->> 'success')::boolean IS NOT TRUE THEN
            RETURN jsonb_build_object('ok', false, 'why', 'wallet');
        END IF;
        INSERT INTO public.photo_packs (id, tenant_id, photos, price_iqd, created_by)
        VALUES (p_id, p_tenant, p_photos, v_price, p_user);
    END IF;
    RETURN jsonb_build_object('ok', true, 'pack_left', (SELECT l.pack_left FROM public.photo_edit_left(p_tenant) l));
END;
$function$;
REVOKE ALL ON FUNCTION public.buy_photo_pack(uuid, uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.buy_photo_pack(uuid, uuid, uuid, integer) TO service_role;
