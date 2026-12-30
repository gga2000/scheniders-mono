-- Professional photos, round 3 (Ali's votes of 25 Dec 2026, his picks of 30 Dec):
--
--   One picture for an offer. Two or three products that are sold together
--   (commerce.bundles of the store's config) stand together in one photo. It is
--   a row of product_photo_edits with the look `together`: made of the first
--   product's photo (source_url) and the others' (with_photos), 250 IQD as any
--   other look, paid when it goes on the offer. It goes on no product.
--
--   Did the new photo sell more? Every professional photo that takes the main
--   photo's place opens a row of product_photo_changes by itself. Its numbers
--   are what the store counts already (storefront_events): of the visitors who
--   saw the product, how many ordered it.
--     before and after  the weeks before the change beside the time since.
--     fair test         half the visitors see the old photo and half the new
--                       one, at the same time, until one of them wins.
--
-- Rollback: SELECT cron.unschedule('photo-tests-finish'); drop the trigger
-- trg_products_photo_change, then the functions and the table below.

SET LOCAL lock_timeout = '3s';

-- 1. The picture of an offer ----------------------------------------------------
ALTER TABLE public.product_photo_edits
    -- The other products in an offer's picture, and their photos: [{product, photo}].
    ADD COLUMN IF NOT EXISTS with_photos jsonb,
    DROP CONSTRAINT IF EXISTS product_photo_edits_look,
    ADD CONSTRAINT product_photo_edits_look CHECK (
        look ~ '^[a-z]{2,20}$'
        -- For an offer's picture the words are the ids of its products: tries are counted for each group of them.
        AND (look IN ('words', 'together')) = (words IS NOT NULL)
        AND (words IS NULL OR length(words) BETWEEN 2 AND 200)
        AND (side_url IS NULL OR length(side_url) BETWEEN 1 AND 2048)
        AND (look <> 'back' OR side_url IS NOT NULL)
        AND (set_id IS NOT NULL OR (look = 'clean' AND NOT in_set))
        AND (look NOT IN ('words', 'together') OR NOT in_set)
        AND (look = 'together' OR with_photos IS NULL)
    );

-- Opens a try for the picture of an offer: p_photos is [{product, photo}], two
-- or three products of this shop. Answers as start_photo_edit does, with the
-- photos to draw from (originals, never one the AI made) in the same order.
CREATE OR REPLACE FUNCTION public.start_offer_photo(p_tenant uuid, p_user uuid, p_id uuid, p_set uuid, p_photos jsonb, p_background text, p_fix text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_all jsonb;
    v_words text;
    v_said jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'start_offer_photo is for the server only' USING ERRCODE = '42501';
    END IF;
    -- The same products in any order are the same picture.
    SELECT jsonb_agg(jsonb_build_object('product', x.product, 'photo', x.photo) ORDER BY x.product),
           string_agg(x.product::text, ' ' ORDER BY x.product)
      INTO v_all, v_words
      FROM (SELECT DISTINCT ON (j.product) j.product, j.photo
              FROM jsonb_to_recordset(p_photos) AS j(product uuid, photo text) ORDER BY j.product) x;
    IF coalesce(jsonb_array_length(v_all), 0) NOT IN (2, 3) OR jsonb_array_length(v_all) <> jsonb_array_length(p_photos) THEN
        RAISE EXCEPTION 'an offer picture shows two or three products' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_all) AS j(product uuid, photo text)
                WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = j.product AND p.tenant_id = p_tenant)
                   OR NOT public.product_has_photo(j.product, j.photo)) THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;

    v_said := public.start_photo_edit(p_tenant, p_user, p_id, (v_all -> 0 ->> 'product')::uuid, v_all -> 0 ->> 'photo', p_background,
                                      p_look => 'together', p_words => v_words, p_set => p_set, p_fix => p_fix);
    IF (v_said ->> 'run')::boolean IS NOT TRUE THEN
        RETURN v_said;
    END IF;
    UPDATE public.product_photo_edits e SET with_photos = v_all - 0 WHERE e.id = p_id;
    RETURN v_said || jsonb_build_object('product', v_all -> 0 -> 'product', 'photos', (
        SELECT jsonb_agg(coalesce((SELECT e.source_url FROM public.product_photo_edits e
                                    WHERE e.product_id = j.product AND e.result_url = j.photo), j.photo) ORDER BY j.product)
          FROM jsonb_to_recordset(v_all) AS j(product uuid, photo text)));
END;
$function$;
REVOKE ALL ON FUNCTION public.start_offer_photo(uuid, uuid, uuid, uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_offer_photo(uuid, uuid, uuid, uuid, jsonb, text, text) TO service_role;

-- As before (20261225144457), and with p_on_offer the picture of an offer, which goes on no product.
DROP FUNCTION IF EXISTS public.keep_photo_edits(uuid, uuid[]);
DROP FUNCTION IF EXISTS public.keep_photo_edits(uuid, uuid[], boolean);
CREATE FUNCTION public.keep_photo_edits(p_tenant uuid, p_ids uuid[], p_on_offer boolean DEFAULT false)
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
     WHERE e.id = ANY (p_ids) AND e.tenant_id = p_tenant AND e.product_id IS NOT NULL AND e.status <> 'dismissed'
       AND (e.look = 'together') = p_on_offer;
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
                WHERE e.id = ANY (p_ids) AND e.status = 'kept' AND NOT p_on_offer AND NOT public.product_has_photo(e.product_id, e.result_url)) THEN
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
        -- An offer's picture goes on no product.
        IF p_on_offer THEN
            UPDATE public.product_photo_edits e
               SET status = 'kept', kept_at = coalesce(e.kept_at, now()), decided_at = now()
             WHERE e.id = v_edit.id;
            CONTINUE;
        END IF;
        v_left := CASE
            -- A season's photo stands in for the one it was made for, until the season is over.
            WHEN v_edit.season_ends IS NOT NULL THEN
                public.replace_product_photo(v_edit.product_id, ARRAY[v_edit.result_url, v_edit.replaces_url], v_edit.result_url)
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
REVOKE ALL ON FUNCTION public.keep_photo_edits(uuid, uuid[], boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.keep_photo_edits(uuid, uuid[], boolean) TO service_role;

-- One of the store's configs with this picture on this offer. p_add: the offer
-- is new, so it is added where it is not there; one that the merchant took out
-- of the draft stays out. A null picture takes it off.
CREATE OR REPLACE FUNCTION public.offer_photo_in_config(p_config jsonb, p_offer jsonb, p_photo text, p_add boolean)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE
        WHEN jsonb_typeof(p_config) IS DISTINCT FROM 'object' OR p_config ->> 'schema_version' IS DISTINCT FROM '2' THEN p_config
        ELSE jsonb_set(
            jsonb_set(p_config, '{commerce}', coalesce(nullif(p_config -> 'commerce', 'null'::jsonb), '{}'::jsonb)),
            '{commerce,bundles}',
            coalesce((SELECT jsonb_agg(CASE WHEN b.one ->> 'id' = p_offer ->> 'id'
                                            THEN (b.one - 'image_url') || CASE WHEN p_photo IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('image_url', p_photo) END
                                            ELSE b.one END ORDER BY b.n)
                        FROM jsonb_array_elements(nullif(p_config #> '{commerce,bundles}', 'null'::jsonb)) WITH ORDINALITY AS b(one, n)), '[]'::jsonb)
            || CASE WHEN p_add AND NOT coalesce(p_config #> '{commerce,bundles}', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('id', p_offer ->> 'id'))
                    THEN jsonb_build_array(p_offer || jsonb_build_object('image_url', p_photo)) ELSE '[]'::jsonb END)
    END;
$function$;
REVOKE ALL ON FUNCTION public.offer_photo_in_config(jsonb, jsonb, text, boolean) FROM PUBLIC, anon, authenticated, service_role;

-- Puts a finished picture on its offer in the live store and in the draft,
-- and pays for it, both or neither. p_offer is the offer it was made for;
-- without one the products become an offer that costs p_price together.
CREATE OR REPLACE FUNCTION public.keep_offer_photo(p_tenant uuid, p_id uuid, p_offer text, p_price integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_edit public.product_photo_edits;
    v_config jsonb;
    v_products uuid[];
    v_offer jsonb;
    v_new boolean := false;
    v_regular numeric;
    v_said jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'keep_offer_photo is for the server only' USING ERRCODE = '42501';
    END IF;
    -- The shop's photo lock, then the store's: the lock every writer of the store takes.
    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant::text));
    SELECT * INTO v_edit FROM public.product_photo_edits e WHERE e.id = p_id AND e.tenant_id = p_tenant AND e.look = 'together';
    IF v_edit.product_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;
    v_products := string_to_array(v_edit.words, ' ')::uuid[];

    SELECT t.store_config_v2 INTO v_config FROM public.tenants t WHERE t.id = p_tenant FOR UPDATE;
    IF v_config ->> 'schema_version' IS DISTINCT FROM '2' THEN
        RETURN jsonb_build_object('ok', false, 'why', 'no_store');
    END IF;
    -- An offer of just these products, the one named first. The same tap again finds the one it made.
    SELECT b.one INTO v_offer
      FROM jsonb_array_elements(nullif(v_config #> '{commerce,bundles}', 'null'::jsonb)) WITH ORDINALITY AS b(one, n)
     WHERE b.one -> 'enabled' IS DISTINCT FROM 'false'::jsonb
       AND b.one -> 'product_ids' @> to_jsonb(v_products) AND to_jsonb(v_products) @> (b.one -> 'product_ids')
     ORDER BY b.one ->> 'id' IS DISTINCT FROM p_offer, b.n
     LIMIT 1;
    IF v_offer IS NULL THEN
        IF p_offer IS NOT NULL THEN
            RETURN jsonb_build_object('ok', false, 'why', 'offer_gone');
        END IF;
        SELECT sum(p.price) INTO v_regular FROM public.products p WHERE p.id = ANY (v_products) AND p.tenant_id = p_tenant;
        IF p_price IS NULL OR p_price <= 0 OR p_price > v_regular THEN
            RETURN jsonb_build_object('ok', false, 'why', 'offer_price');
        END IF;
        v_new := true;
        v_offer := jsonb_build_object('id', gen_random_uuid(), 'product_ids', to_jsonb(v_products), 'kind', 'fixed',
                                      'value', round(v_regular - p_price)::integer, 'enabled', true);
    END IF;

    v_said := public.keep_photo_edits(p_tenant, ARRAY[p_id], true);
    IF (v_said ->> 'ok')::boolean IS NOT TRUE THEN
        RETURN v_said;
    END IF;
    UPDATE public.tenants t
       SET store_config_v2 = public.offer_photo_in_config(t.store_config_v2, v_offer, v_edit.result_url, v_new),
           store_config_v2_draft = public.offer_photo_in_config(t.store_config_v2_draft, v_offer, v_edit.result_url, v_new),
           updated_at = now()
     WHERE t.id = p_tenant
    RETURNING t.store_config_v2 INTO v_config;
    RETURN v_said || jsonb_build_object('bundles', v_config #> '{commerce,bundles}');
END;
$function$;
REVOKE ALL ON FUNCTION public.keep_offer_photo(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.keep_offer_photo(uuid, uuid, text, integer) TO service_role;

-- Takes the picture off an offer again. The offer stays as it is.
CREATE OR REPLACE FUNCTION public.clear_offer_photo(p_tenant uuid, p_offer text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_config jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'clear_offer_photo is for the server only' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant::text));
    UPDATE public.tenants t
       SET store_config_v2 = public.offer_photo_in_config(t.store_config_v2, jsonb_build_object('id', p_offer), NULL, false),
           store_config_v2_draft = public.offer_photo_in_config(t.store_config_v2_draft, jsonb_build_object('id', p_offer), NULL, false),
           updated_at = now()
     WHERE t.id = p_tenant AND t.store_config_v2 ->> 'schema_version' = '2'
    RETURNING t.store_config_v2 INTO v_config;
    RETURN jsonb_build_object('ok', true, 'bundles', coalesce(v_config #> '{commerce,bundles}', '[]'::jsonb));
END;
$function$;
REVOKE ALL ON FUNCTION public.clear_offer_photo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_offer_photo(uuid, text) TO service_role;

-- 2. Every change of a main photo ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_photo_changes (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    product_id      uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    edit_id         uuid NOT NULL REFERENCES public.product_photo_edits(id) ON DELETE CASCADE,
    old_url         text NOT NULL,
    new_url         text NOT NULL,
    -- The old photo's time ends here: earlier than started_at when another new photo was tried for a day or two in between.
    before_ends_at  timestamptz NOT NULL,
    started_at      timestamptz NOT NULL DEFAULT now(),
    -- The product has another main photo since.
    ended_at        timestamptz,
    test_started_at timestamptz,
    test_ended_at   timestamptz,
    -- What the fair test said. Empty while it runs, and when the merchant stopped it.
    winner          text CHECK (winner IN ('old', 'new', 'same')),
    CHECK (old_url <> new_url),
    CHECK (test_ended_at IS NULL OR test_started_at IS NOT NULL),
    CHECK (winner IS NULL OR test_ended_at IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_photo_changes_open ON public.product_photo_changes (product_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_product_photo_changes_product ON public.product_photo_changes (product_id);
CREATE INDEX IF NOT EXISTS idx_product_photo_changes_tenant ON public.product_photo_changes (tenant_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_photo_changes_edit ON public.product_photo_changes (edit_id);
CREATE INDEX IF NOT EXISTS idx_product_photo_changes_testing ON public.product_photo_changes (tenant_id) WHERE test_started_at IS NOT NULL AND test_ended_at IS NULL;
-- Read and written by our servers only.
ALTER TABLE public.product_photo_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_photo_changes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.product_photo_changes TO service_role;

CREATE OR REPLACE FUNCTION public.note_photo_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_was public.product_photo_changes;
    v_edit uuid;
    v_old text := OLD.image_url;
    v_before timestamptz := now();
BEGIN
    UPDATE public.product_photo_changes c
       SET ended_at = now(),
           test_ended_at = CASE WHEN c.test_started_at IS NOT NULL THEN coalesce(c.test_ended_at, now()) END
     WHERE c.product_id = NEW.id AND c.ended_at IS NULL
    RETURNING * INTO v_was;

    -- A season's photo goes by itself: it is compared with nothing, and nothing with it.
    SELECT e.id INTO v_edit FROM public.product_photo_edits e
     WHERE e.product_id = NEW.id AND e.result_url = NEW.image_url AND e.season_ends IS NULL;
    IF v_edit IS NULL OR coalesce(btrim(v_old), '') = ''
       -- Back to the photo from before: that comparison is over, and no new one begins.
       OR v_was.old_url = NEW.image_url
       OR EXISTS (SELECT 1 FROM public.product_photo_edits e WHERE e.product_id = NEW.id AND e.result_url = v_old AND e.season_ends IS NOT NULL) THEN
        RETURN NULL;
    END IF;
    -- A second new photo soon after the first: both are compared with the one before them.
    IF v_was.started_at > now() - interval '3 days' AND v_was.new_url = v_old THEN
        v_old := v_was.old_url;
        v_before := v_was.before_ends_at;
    END IF;
    INSERT INTO public.product_photo_changes (tenant_id, product_id, edit_id, old_url, new_url, before_ends_at)
    VALUES (NEW.tenant_id, NEW.id, v_edit, v_old, NEW.image_url, v_before);
    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.note_photo_change() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_products_photo_change ON public.products;
CREATE TRIGGER trg_products_photo_change
    AFTER UPDATE OF image_url ON public.products
    FOR EACH ROW WHEN (OLD.image_url IS DISTINCT FROM NEW.image_url)
    EXECUTE FUNCTION public.note_photo_change();

-- 3. What they sold ----------------------------------------------------------------
-- Whether a visitor sees the old photo in a fair test. The store works it out
-- in the same way (apps/storefront/lib/photo-tests.ts).
CREATE OR REPLACE FUNCTION public.photo_test_shows_old(p_change uuid, p_visitor text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT get_byte(decode(md5(p_change::text || ':' || p_visitor), 'hex'), 0) < 128;
$function$;
REVOKE ALL ON FUNCTION public.photo_test_shows_old(uuid, text) FROM PUBLIC, anon, authenticated, service_role;

-- Visitors who saw the product, and those of them who ordered it: in the 28
-- days before the change, in up to 60 days since (a fair test's days left
-- out), and in the test with each photo.
CREATE OR REPLACE FUNCTION public.photo_change_numbers(p_changes uuid[])
RETURNS TABLE (change_id uuid, before_seen integer, before_bought integer, after_seen integer, after_bought integer,
               old_seen integer, old_bought integer, new_seen integer, new_bought integer)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH visits AS (
        SELECT c.id, e.visitor_key, e.event_type = 'purchase' AS buys, public.photo_test_shows_old(c.id, e.visitor_key) AS sees_old,
               CASE WHEN e.created_at < c.before_ends_at THEN 'before'
                    WHEN e.created_at >= c.test_started_at AND (c.test_ended_at IS NULL OR e.created_at < c.test_ended_at) THEN 'test'
                    WHEN e.created_at >= c.started_at AND e.created_at < least(coalesce(c.ended_at, 'infinity'), c.started_at + interval '60 days') THEN 'after' END AS part
          FROM public.product_photo_changes c
          JOIN public.storefront_events e
            ON e.tenant_id = c.tenant_id AND e.product_id = c.product_id
           AND e.event_type IN ('view_product', 'purchase')
           AND e.created_at >= c.before_ends_at - interval '28 days'
         WHERE c.id = ANY (p_changes)
    ), visitors AS (
        SELECT v.id, v.part, v.sees_old, bool_or(v.buys) AS bought
          FROM visits v WHERE v.part IS NOT NULL
         GROUP BY v.id, v.part, v.sees_old, v.visitor_key
        HAVING bool_or(NOT v.buys)
    )
    SELECT c.id,
           count(v.id) FILTER (WHERE v.part = 'before')::integer, count(v.id) FILTER (WHERE v.part = 'before' AND v.bought)::integer,
           count(v.id) FILTER (WHERE v.part = 'after')::integer, count(v.id) FILTER (WHERE v.part = 'after' AND v.bought)::integer,
           count(v.id) FILTER (WHERE v.part = 'test' AND v.sees_old)::integer, count(v.id) FILTER (WHERE v.part = 'test' AND v.sees_old AND v.bought)::integer,
           count(v.id) FILTER (WHERE v.part = 'test' AND NOT v.sees_old)::integer, count(v.id) FILTER (WHERE v.part = 'test' AND NOT v.sees_old AND v.bought)::integer
      FROM unnest(p_changes) AS c(id) LEFT JOIN visitors v ON v.id = c.id
     GROUP BY c.id;
$function$;
REVOKE ALL ON FUNCTION public.photo_change_numbers(uuid[]) FROM PUBLIC, anon, authenticated, service_role;

-- When a fair test is over: three days and 20 orders at least, and a lead that
-- chance gives once in twenty at most. After three weeks without one, both sell the same.
CREATE OR REPLACE FUNCTION public.photo_test_winner(p_started timestamptz, p_old integer, p_new integer)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE
        WHEN now() < p_started + interval '3 days' THEN NULL
        WHEN p_old + p_new >= 20 AND abs(p_new - p_old) >= 1.96 * sqrt(p_old + p_new) THEN CASE WHEN p_new > p_old THEN 'new' ELSE 'old' END
        WHEN now() >= p_started + interval '21 days' THEN 'same' END;
$function$;
REVOKE ALL ON FUNCTION public.photo_test_winner(timestamptz, integer, integer) FROM PUBLIC, anon, authenticated, service_role;

-- What the merchant sees: the photos in use now, and the tests that brought the old one back in the last two weeks.
CREATE OR REPLACE FUNCTION public.photo_results(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'photo_results is for the server only' USING ERRCODE = '42501';
    END IF;
    RETURN (
        WITH shown AS (
            SELECT c.* FROM public.product_photo_changes c
             WHERE c.tenant_id = p_tenant AND (c.ended_at IS NULL OR (c.winner = 'old' AND c.ended_at > now() - interval '14 days'))
             ORDER BY c.started_at DESC LIMIT 500
        )
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', s.id, 'product_id', s.product_id, 'old_url', s.old_url, 'new_url', s.new_url,
                   'started_at', s.started_at, 'in_use', s.ended_at IS NULL,
                   'test_started_at', s.test_started_at, 'test_ended_at', s.test_ended_at, 'winner', s.winner,
                   'before', jsonb_build_object('seen', n.before_seen, 'bought', n.before_bought),
                   'after', jsonb_build_object('seen', n.after_seen, 'bought', n.after_bought),
                   'test_old', jsonb_build_object('seen', n.old_seen, 'bought', n.old_bought),
                   'test_new', jsonb_build_object('seen', n.new_seen, 'bought', n.new_bought)) ORDER BY s.started_at DESC), '[]'::jsonb)
          FROM shown s JOIN public.photo_change_numbers(ARRAY(SELECT x.id FROM shown x)) n ON n.change_id = s.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.photo_results(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.photo_results(uuid) TO service_role;

-- Brings the photo from before the change back to the product. False when the new one is its main photo no more.
CREATE OR REPLACE FUNCTION public.undo_photo_change(p_change public.product_photo_changes)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    -- The strip before the product, as keep_photo_edits locks them.
    PERFORM 1 FROM public.product_images i WHERE i.product_id = p_change.product_id ORDER BY i.id FOR UPDATE;
    UPDATE public.products p SET image_url = p_change.old_url WHERE p.id = p_change.product_id AND p.image_url = p_change.new_url;
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    UPDATE public.product_photo_edits e
       SET status = CASE WHEN e.result_url = p_change.new_url THEN 'restored' ELSE 'kept' END, decided_at = now()
     WHERE e.product_id = p_change.product_id
       AND ((e.result_url = p_change.new_url AND e.status = 'kept') OR (e.result_url = p_change.old_url AND e.status = 'restored'));
    RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.undo_photo_change(public.product_photo_changes) FROM PUBLIC, anon, authenticated, service_role;

-- What the merchant chose for a changed photo. Sent twice, it counts once.
--   test  half the visitors see the old photo from now on
--   stop  ends the test: everyone sees the new one
--   back  the old photo comes back, free
CREATE OR REPLACE FUNCTION public.decide_photo_change(p_tenant uuid, p_id uuid, p_action text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_change public.product_photo_changes;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'decide_photo_change is for the server only' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || p_tenant::text));
    SELECT * INTO v_change FROM public.product_photo_changes c WHERE c.id = p_id AND c.tenant_id = p_tenant;
    IF v_change.id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'why', 'gone');
    END IF;
    IF p_action = 'back' THEN
        -- The first tap may have done it already, and that is a yes too.
        IF v_change.ended_at IS NULL THEN
            PERFORM public.undo_photo_change(v_change);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_change.product_id AND p.image_url = v_change.old_url) THEN
            RETURN jsonb_build_object('ok', false, 'why', 'changed');
        END IF;
    ELSIF v_change.ended_at IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'why', 'changed');
    ELSIF p_action = 'test' THEN
        UPDATE public.product_photo_changes c SET test_started_at = now(), test_ended_at = NULL, winner = NULL
         WHERE c.id = p_id AND (c.test_started_at IS NULL OR c.test_ended_at IS NOT NULL);
    ELSIF p_action = 'stop' THEN
        UPDATE public.product_photo_changes c SET test_ended_at = now()
         WHERE c.id = p_id AND c.test_started_at IS NOT NULL AND c.test_ended_at IS NULL;
    ELSE
        RAISE EXCEPTION 'no such choice for a photo' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.decide_photo_change(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_photo_change(uuid, uuid, text) TO service_role;

-- Ends the tests that are over: the photo that sold more stays alone.
CREATE OR REPLACE FUNCTION public.finish_photo_tests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_one record;
    v_change public.product_photo_changes;
    v_done integer := 0;
BEGIN
    FOR v_one IN
        SELECT c.id, c.tenant_id, public.photo_test_winner(c.test_started_at, n.old_bought, n.new_bought) AS winner
          FROM public.photo_change_numbers(ARRAY(SELECT x.id FROM public.product_photo_changes x
                                                  WHERE x.test_started_at < now() - interval '3 days' AND x.test_ended_at IS NULL)) n
          JOIN public.product_photo_changes c ON c.id = n.change_id
         ORDER BY c.tenant_id, c.id
    LOOP
        CONTINUE WHEN v_one.winner IS NULL;
        PERFORM pg_advisory_xact_lock(hashtext('photo_edit:' || v_one.tenant_id::text));
        -- The merchant may have ended it since.
        UPDATE public.product_photo_changes c SET winner = v_one.winner, test_ended_at = now()
         WHERE c.id = v_one.id AND c.test_ended_at IS NULL
        RETURNING * INTO v_change;
        CONTINUE WHEN NOT FOUND;
        IF v_one.winner = 'old' THEN
            PERFORM public.undo_photo_change(v_change);
        END IF;
        v_done := v_done + 1;
    END LOOP;
    RETURN v_done;
END;
$function$;
REVOKE ALL ON FUNCTION public.finish_photo_tests() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_photo_tests() TO service_role;
-- Twenty past midnight in Baghdad, after the seasons.
SELECT cron.schedule('photo-tests-finish', '20 21 * * *', 'SELECT public.finish_photo_tests()');
