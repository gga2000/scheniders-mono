-- Behaviour test for the professional photos
-- (20261225092858_product_photo_edits.sql) and the photo sets
-- (20261225132411_photo_sets.sql), run against the newest function
-- definitions in packages/supabase/migrations (see run.sh). Every check raises
-- on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   the same tap sent twice runs once;
--   three photos for one original, until one is kept or the month ends; a run
--   that failed, or gave no answer in 10 minutes, is not one of them;
--   the first 5 kept photos of a shop are free, then 100 IQD each, once, when first used;
--   a refused charge changes nothing; the demo store is never served;
--   a kept photo goes where the original is, and the original comes back;
--   another shop's product, photo or try is never touched;
--   members read their own shop's rows and write none; only our server calls
--   the functions;
--   the ceilings: 15 photos made for a shop that never paid for one, then 15
--   a month (three more for each it paid for, and once the free ones are
--   used), 120 runs a day for a shop, 500 for all, 250 of them for the shops
--   that never paid;
--   money in the wallet opens one more photo for each product it can pay for;
--   a season's photo stands in for the product's photo and goes by itself on
--   its day, when the photo behind it comes back; many photos start in one go;
--   two taps at once never pass a limit or pay twice;
--   a set: a clean photo takes the original's place, every other look is added
--   beside it; 100 and 250 IQD, the four never more than 500 together, all paid
--   and used or none; the plan's photos (Team 20 a month, Business 60) pay
--   before the free ones, then a pack bought before, then the wallet; a set
--   takes two, a clean photo none of a pack; a sitting is let go together and touches no other try;
--   (20261230102239) the picture of an offer goes on the offer in the live
--   store and the draft, and on no product, is paid once, and makes the offer
--   where there is none; every professional main photo is compared with the one
--   before it; a fair test ends by itself and the photo that sold more stays.

\set ON_ERROR_STOP 1
-- Months and days are Baghdad's whatever clock the caller is on.
SET TimeZone = 'America/Los_Angeles';

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- The error code a statement raises; null when it went through.
CREATE FUNCTION pg_temp.error_of(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLSTATE;
END $$;

CREATE FUNCTION pg_temp.shop(p_balance numeric DEFAULT 0, p_plan public.plan_tier DEFAULT 'growth') RETURNS uuid LANGUAGE sql AS $$
    WITH t AS (INSERT INTO public.tenants (plan) VALUES (p_plan) RETURNING id)
    INSERT INTO public.wallet (tenant_id, balance_iqd) SELECT id, p_balance FROM t RETURNING tenant_id;
$$;

CREATE FUNCTION pg_temp.product(p_shop uuid, p_main text, p_strip text[] DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
    INSERT INTO public.products (tenant_id, image_url) VALUES (p_shop, p_main) RETURNING id INTO v_id;
    INSERT INTO public.product_images (tenant_id, product_id, image_url, display_order)
    SELECT p_shop, v_id, s.url, s.n - 1 FROM unnest(p_strip) WITH ORDINALITY AS s(url, n);
    RETURN v_id;
END $$;

-- A product's photos in one line: the main one ("-" when it has none), then the strip.
CREATE FUNCTION pg_temp.photos(p_product uuid) RETURNS text LANGUAGE sql AS $$
    SELECT concat_ws(' ', coalesce(nullif(p.image_url, ''), '-'),
                     (SELECT string_agg(i.image_url, ' ' ORDER BY i.display_order, i.id)
                        FROM public.product_images i WHERE i.product_id = p.id))
      FROM public.products p WHERE p.id = p_product
$$;

CREATE FUNCTION pg_temp.start(p_shop uuid, p_product uuid, p_photo text, p_id uuid DEFAULT gen_random_uuid()) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.start_photo_edit(p_shop, NULL, p_id, p_product, p_photo, 'studio')
$$;

-- One try from the tap to the finished photo, saved at p_result.
CREATE FUNCTION pg_temp.made(p_shop uuid, p_product uuid, p_photo text, p_result text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
    v_id constant uuid := gen_random_uuid();
    v_said jsonb;
BEGIN
    v_said := pg_temp.start(p_shop, p_product, p_photo, v_id);
    PERFORM pg_temp.check(coalesce((v_said ->> 'run')::boolean, false), 'setup: ' || p_result || ' runs, said ' || v_said::text);
    PERFORM pg_temp.check(public.finish_photo_edit(v_id, p_result, NULL) = '{"ok": true}', 'setup: ' || p_result || ' arrives');
    RETURN v_id;
END $$;

-- Rows of earlier, on products deleted since: they count all the same.
CREATE FUNCTION pg_temp.earlier(p_shop uuid, p_count integer, p_status text, p_at timestamptz, p_fee integer DEFAULT 0) RETURNS void LANGUAGE sql AS $$
    INSERT INTO public.product_photo_edits (id, tenant_id, source_url, replaces_url, background, status, result_url, failure,
                                            fee_iqd, created_at, finished_at, kept_at, price_iqd, paid_with)
    SELECT gen_random_uuid(), p_shop, 'old', 'old', 'white', p_status,
           CASE WHEN p_status <> 'failed' THEN gen_random_uuid()::text END,
           CASE WHEN p_status = 'failed' THEN 'error' END,
           p_fee, p_at, p_at, CASE WHEN p_status = 'kept' THEN p_at END,
           p_fee, CASE WHEN p_status = 'kept' THEN CASE WHEN p_fee > 0 THEN 'wallet' ELSE 'free' END END
      FROM generate_series(1, p_count)
$$;

CREATE FUNCTION pg_temp.edit(p_id uuid) RETURNS public.product_photo_edits LANGUAGE sql AS $$
    SELECT * FROM public.product_photo_edits WHERE id = p_id
$$;
CREATE FUNCTION pg_temp.balance(p_shop uuid) RETURNS numeric LANGUAGE sql AS $$
    SELECT balance_iqd FROM public.wallet WHERE tenant_id = p_shop
$$;
CREATE FUNCTION pg_temp.no(p_why text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT jsonb_build_object('ok', false, 'why', p_why)
$$;

-- -----------------------------------------------------------------------------
-- 1. Who may do what.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_ours constant text[] := ARRAY[
        'photo_edit_allowance(uuid)', 'start_photo_edit(uuid,uuid,uuid,uuid,text,text,text,text,text,uuid,boolean,text,date)', 'finish_photo_edit(uuid,text,text)',
        'keep_photo_edits(uuid,uuid[],boolean)', 'keep_photo_edit(uuid,uuid)', 'dismiss_photo_edit(uuid,uuid)', 'restore_photo_edit(uuid,uuid)',
        'buy_photo_pack(uuid,uuid,uuid,integer)', 'start_offer_photo(uuid,uuid,uuid,uuid,jsonb,text,text)', 'keep_offer_photo(uuid,uuid,text,integer)',
        'clear_offer_photo(uuid,text)', 'photo_results(uuid)', 'decide_photo_change(uuid,uuid,text)', 'finish_photo_tests()'];
    v_inner constant text[] := ARRAY[
        'photo_edit_rules(uuid)', 'photo_edit_shop_paid(uuid)', 'photo_edit_left(uuid)', 'product_has_photo(uuid,text)',
        'replace_product_photo(uuid,text[],text)', 'clear_photo_edits(uuid,uuid,text,uuid)',
        'offer_photo_in_config(jsonb,jsonb,text,boolean)', 'photo_test_shows_old(uuid,text)', 'photo_change_numbers(uuid[])',
        'photo_test_winner(timestamptz,integer,integer)', 'undo_photo_change(public.product_photo_changes)'];
    v_fn text;
    v_role text;
BEGIN
    FOREACH v_fn IN ARRAY v_ours || v_inner LOOP
        FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            PERFORM pg_temp.check(NOT has_function_privilege(v_role, 'public.' || v_fn, 'EXECUTE'), v_role || ' cannot call ' || v_fn);
        END LOOP;
        PERFORM pg_temp.check(has_function_privilege('service_role', 'public.' || v_fn, 'EXECUTE') = (v_fn = ANY (v_ours)),
            'our server calls these functions and none of their parts: ' || v_fn);
        PERFORM pg_temp.check((SELECT p.proconfig IS NOT NULL FROM pg_proc p WHERE p.oid = ('public.' || v_fn)::regprocedure),
            v_fn || ' has a fixed search_path');
    END LOOP;

    PERFORM pg_temp.check((SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.product_photo_edits'::regclass), 'row security is on');
    PERFORM pg_temp.check((SELECT array_agg(DISTINCT g.grantee || ' ' || g.privilege_type)
                             FROM information_schema.role_table_grants g
                            WHERE g.table_name = 'product_photo_edits' AND g.grantee IN ('anon', 'authenticated', 'PUBLIC'))
                          = ARRAY['authenticated SELECT'], 'a member may only read, a visitor nothing');

    -- A caller that is not our server is stopped inside too.
    PERFORM set_config('test.role', 'authenticated', true);
    PERFORM pg_temp.check(pg_temp.error_of('SELECT public.photo_edit_allowance(gen_random_uuid())') = '42501', 'allowance: server only');
    PERFORM pg_temp.check(pg_temp.error_of('SELECT public.start_photo_edit(gen_random_uuid(), NULL, gen_random_uuid(), gen_random_uuid(), ''x'', ''white'')') = '42501', 'start: server only');
    PERFORM pg_temp.check(pg_temp.error_of('SELECT public.finish_photo_edit(gen_random_uuid(), ''x'', NULL)') = '42501', 'finish: server only');
    PERFORM pg_temp.check(pg_temp.error_of('SELECT public.keep_photo_edit(gen_random_uuid(), gen_random_uuid())') = '42501', 'keep: server only');
    PERFORM pg_temp.check(pg_temp.error_of('SELECT public.dismiss_photo_edit(gen_random_uuid(), gen_random_uuid())') = '42501', 'dismiss: server only');
    PERFORM pg_temp.check(pg_temp.error_of('SELECT public.restore_photo_edit(gen_random_uuid(), gen_random_uuid())') = '42501', 'restore: server only');
END $$;

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_b constant uuid := pg_temp.shop();
    v_gone constant uuid := pg_temp.product(v_a, 'r-gone');
    v_id uuid;
    v_seen integer;
    v_others integer;
    v_codes text[] := '{}';
    v_sql text;
BEGIN
    v_id := pg_temp.made(v_a, pg_temp.product(v_a, 'r-main'), 'r-main', 'r-ai');
    PERFORM pg_temp.made(v_b, pg_temp.product(v_b, 'r-main'), 'r-main', 'r-other');
    PERFORM pg_temp.made(v_a, v_gone, 'r-gone', 'r-gone-ai');
    DELETE FROM public.products WHERE id = v_gone;

    PERFORM set_config('test.member_of', v_a::text, true);
    SET LOCAL ROLE authenticated;
    SELECT count(*), count(*) FILTER (WHERE tenant_id <> v_a) INTO v_seen, v_others FROM public.product_photo_edits;
    FOREACH v_sql IN ARRAY ARRAY[
        format('INSERT INTO public.product_photo_edits (id, tenant_id, source_url, replaces_url, background) VALUES (gen_random_uuid(), %L, ''x'', ''x'', ''white'')', v_a),
        format('UPDATE public.product_photo_edits SET fee_iqd = 0 WHERE id = %L', v_id),
        format('DELETE FROM public.product_photo_edits WHERE id = %L', v_id)] LOOP
        BEGIN
            EXECUTE v_sql;
            v_codes := v_codes || 'went through'::text;
        EXCEPTION WHEN insufficient_privilege THEN
            v_codes := v_codes || SQLSTATE::text;
        END;
    END LOOP;
    RESET ROLE;

    PERFORM pg_temp.check(pg_temp.error_of(format(
        'INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background) VALUES (gen_random_uuid(), %L, %L, ''x'', ''x'', ''white'')',
        v_b, (SELECT product_id FROM public.product_photo_edits WHERE id = v_id))) = '42501', 'a row never names another shop''s product');
    PERFORM pg_temp.check(v_others = 0, 'a member reads no other shop''s rows');
    PERFORM pg_temp.check(v_seen = 1, 'a member reads their shop''s row, not the one whose product is deleted');
    PERFORM pg_temp.check(v_codes = ARRAY['42501', '42501', '42501'], 'a member cannot add, change or delete a row');
END $$;

-- The app calls as the service role: those it uses work with that role's own
-- rights, and the parts that only those call are refused to it.
DO $$
DECLARE
    v_shop constant uuid := pg_temp.shop(2000);
    v_product constant uuid := pg_temp.product(v_shop, 's-main', ARRAY['s-side']);
    v_kept constant uuid := gen_random_uuid();
    v_left constant uuid := gen_random_uuid();
    v_free integer;
    v_said jsonb[] := '{}';
    v_codes text[] := '{}';
    v_sql text;
BEGIN
    SET LOCAL ROLE service_role;
    v_free := (public.photo_edit_allowance(v_shop) ->> 'free_left')::integer;
    v_said := v_said || public.start_photo_edit(v_shop, NULL, v_kept, v_product, 's-main', 'studio');
    v_said := v_said || public.finish_photo_edit(v_kept, 'server-ai', NULL);
    v_said := v_said || public.keep_photo_edit(v_shop, v_kept);
    v_said := v_said || public.restore_photo_edit(v_shop, v_kept);
    v_said := v_said || public.start_photo_edit(v_shop, NULL, v_left, v_product, 's-side', 'white');
    v_said := v_said || public.finish_photo_edit(v_left, 'server-ai-2', NULL);
    v_said := v_said || public.dismiss_photo_edit(v_shop, v_left);
    v_said := v_said || public.buy_photo_pack(v_shop, NULL, gen_random_uuid(), 10);
    FOREACH v_sql IN ARRAY ARRAY[
        format('SELECT public.photo_edit_rules(%L)', v_shop),
        format('SELECT public.photo_edit_shop_paid(%L)', v_shop),
        format('SELECT public.photo_edit_left(%L)', v_shop),
        format('SELECT public.product_has_photo(%L, ''s-main'')', v_product),
        format('SELECT public.replace_product_photo(%L, ARRAY[''s-main''], ''x'')', v_product),
        format('SELECT public.clear_photo_edits(%L, %L, ''s-main'', NULL)', v_shop, v_product)] LOOP
        BEGIN
            EXECUTE v_sql;
            v_codes := v_codes || 'went through'::text;
        EXCEPTION WHEN insufficient_privilege THEN
            v_codes := v_codes || SQLSTATE::text;
        END;
    END LOOP;
    RESET ROLE;

    PERFORM pg_temp.check(v_free = 5, 'the service role reads what a new shop has left');
    PERFORM pg_temp.check((SELECT count(*) FROM unnest(v_said) AS a(answer) WHERE (a.answer ->> 'ok')::boolean) = 8,
        'the service role starts, finishes, uses, puts back and drops a photo and buys a pack, said ' || v_said::text);
    PERFORM pg_temp.check(pg_temp.photos(v_product) = 's-main s-side', 'the photos are back as they were, found ' || pg_temp.photos(v_product));
    PERFORM pg_temp.check(v_codes = array_fill('42501'::text, ARRAY[6]), 'the inner functions are refused to the service role, said ' || v_codes::text);
END $$;

-- -----------------------------------------------------------------------------
-- 2. A tap: what runs, and the same tap again.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_b constant uuid := pg_temp.shop();
    v_demo constant uuid := pg_temp.shop();
    v_user constant uuid := gen_random_uuid();
    v_p constant uuid := pg_temp.product(v_a, 'main', ARRAY['side', 'back']);
    v_p2 constant uuid := pg_temp.product(v_a, 'main2');
    v_theirs constant uuid := pg_temp.product(v_b, 'main');
    v_id constant uuid := gen_random_uuid();
    v_side constant uuid := gen_random_uuid();
    v_row public.product_photo_edits;
BEGIN
    INSERT INTO auth.users (id) VALUES (v_user);
    PERFORM pg_temp.check(public.start_photo_edit(v_a, v_user, v_id, v_p, 'main', 'sand') = '{"ok": true, "run": true, "source_url": "main"}',
        'start: the main photo runs, and the AI reads it');
    v_row := pg_temp.edit(v_id);
    PERFORM pg_temp.check((v_row.tenant_id, v_row.product_id, v_row.source_url, v_row.replaces_url, v_row.background, v_row.status, v_row.created_by, v_row.fee_iqd)
                          = (v_a, v_p, 'main', 'main', 'sand', 'working', v_user, 0), 'start: the row says what runs, for whom');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'back', v_side) ->> 'source_url' = 'back', 'start: a photo of the strip runs too');

    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'main', v_id) = '{"ok": true, "run": false, "status": "working"}', 'same tap: runs nothing more');
    PERFORM pg_temp.check(public.finish_photo_edit(v_id, 's-ai', NULL) = '{"ok": true}', 'finish: the photo arrives');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'main', v_id) = '{"ok": true, "run": false, "status": "ready"}', 'same tap: says the photo is ready');
    UPDATE public.product_photo_edits SET created_at = now() - interval '10 minutes' WHERE id = v_side;
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'back', v_side) = '{"ok": true, "run": false, "status": "failed"}', 'same tap: 10 minutes with no answer reads as failed');
    PERFORM pg_temp.check(pg_temp.start(v_b, v_theirs, 'main', v_id) = pg_temp.no('gone'), 'start: another shop''s id tells nothing');

    PERFORM pg_temp.check(pg_temp.start(v_a, v_theirs, 'main') = pg_temp.no('gone'), 'start: another shop''s product');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p2, 'main') = pg_temp.no('gone'), 'start: a photo of another product');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'never there') = pg_temp.no('gone'), 'start: a photo no longer on the product');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, NULL) = pg_temp.no('gone'), 'start: no photo');
    PERFORM pg_temp.check(pg_temp.start(v_a, gen_random_uuid(), 'main') = pg_temp.no('gone'), 'start: a product that is not there');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_photo_edit(%L, NULL, gen_random_uuid(), %L, ''main'', ''blue'')', v_a, v_p)) = '23514',
        'start: only our three backgrounds');

    UPDATE public.tenants SET is_demo = true WHERE id = v_demo;
    PERFORM pg_temp.check(pg_temp.start(v_demo, pg_temp.product(v_demo, 'main'), 'main') = pg_temp.no('demo'), 'the demo store is never served');
    PERFORM pg_temp.check((SELECT count(*) FROM public.product_photo_edits WHERE tenant_id IN (v_a, v_b, v_demo)) = 2, 'a refused tap writes no row');
END $$;

-- -----------------------------------------------------------------------------
-- 3. The AI's answer.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'f-main', ARRAY['f-side']);
    v_id constant uuid := gen_random_uuid();
    v_bad constant uuid := gen_random_uuid();
    v_late constant uuid := gen_random_uuid();
    v_row public.product_photo_edits;
BEGIN
    PERFORM pg_temp.start(v_a, v_p, 'f-main', v_id);
    PERFORM pg_temp.start(v_a, v_p, 'f-main', v_bad);
    PERFORM pg_temp.start(v_a, v_p, 'f-main', v_late);

    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.finish_photo_edit(%L, NULL, NULL)', v_id)) = '22023', 'finish: needs an answer');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.finish_photo_edit(%L, ''f-ai'', ''error'')', v_id)) = '22023', 'finish: not two answers');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.finish_photo_edit(%L, ''f-main'', NULL)', v_id)) = '23514', 'finish: never the original''s own file');

    PERFORM pg_temp.check(public.finish_photo_edit(v_id, 'f-ai', NULL) = '{"ok": true}', 'finish: a photo');
    v_row := pg_temp.edit(v_id);
    PERFORM pg_temp.check((v_row.status, v_row.result_url, v_row.failure IS NULL, v_row.finished_at = now()) = ('ready', 'f-ai', true, true), 'finish: it waits for the merchant');
    PERFORM pg_temp.check(public.finish_photo_edit(v_id, 'f-ai-again', NULL) = '{"ok": false}', 'finish: one answer only');
    PERFORM pg_temp.check(public.finish_photo_edit(v_id, NULL, 'error') = '{"ok": false}', 'finish: a ready photo cannot fail');
    PERFORM pg_temp.check((pg_temp.edit(v_id)).result_url = 'f-ai', 'finish: the first photo stays');

    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.finish_photo_edit(%L, ''f-ai'', NULL)', v_bad)) = '23505', 'finish: two tries never share a file');
    PERFORM pg_temp.check(public.finish_photo_edit(v_bad, NULL, 'refused') = '{"ok": true}', 'finish: a refusal');
    v_row := pg_temp.edit(v_bad);
    PERFORM pg_temp.check((v_row.status, v_row.failure, v_row.result_url IS NULL) = ('failed', 'refused', true), 'finish: the row says why');

    UPDATE public.product_photo_edits SET created_at = now() - interval '10 minutes' WHERE id = v_late;
    PERFORM pg_temp.check(public.finish_photo_edit(v_late, 'f-late', NULL) = '{"ok": false}', 'finish: after 10 minutes it counts as failed');
    PERFORM pg_temp.check((pg_temp.edit(v_late)).result_url IS NULL, 'finish: a late photo is not saved');
    PERFORM pg_temp.check(public.finish_photo_edit(gen_random_uuid(), 'f-nobody', NULL) = '{"ok": false}', 'finish: a try that is not there');
END $$;

-- -----------------------------------------------------------------------------
-- 4. Three tries for one original.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 't-main', ARRAY['t-side']);
    v_running constant uuid := gen_random_uuid();
    v_first uuid;
BEGIN
    v_first := pg_temp.made(v_a, v_p, 't-main', 't-ai1');
    PERFORM pg_temp.made(v_a, v_p, 't-main', 't-ai2');
    PERFORM pg_temp.start(v_a, v_p, 't-main', v_running);
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 't-main') = pg_temp.no('tries'), 'tries: the fourth is refused, the one still running counts');
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 't-side') ->> 'run')::boolean, 'tries: another photo has its own three');

    -- A run that failed gives its place back, and so does one with no answer.
    PERFORM public.finish_photo_edit(v_running, NULL, 'error');
    PERFORM pg_temp.start(v_a, v_p, 't-main', v_p);
    PERFORM pg_temp.check((pg_temp.edit(v_p)).status = 'working', 'tries: a failed run is not a try');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 't-main') = pg_temp.no('tries'), 'tries: full again');
    UPDATE public.product_photo_edits SET created_at = now() - interval '10 minutes' WHERE id = v_p;
    PERFORM pg_temp.made(v_a, v_p, 't-main', 't-ai3');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 't-main') = pg_temp.no('tries'), 'tries: a run with no answer was not one, the photo after it is');

    -- Dismissing does not give a try back: the photo was made.
    PERFORM public.dismiss_photo_edit(v_a, v_first);
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 't-main') = pg_temp.no('tries'), 'tries: a dismissed photo is still a try');

    -- A new month opens the original again: a photo of its first second is
    -- this month's, one of the second before is last month's.
    UPDATE public.product_photo_edits SET created_at = public.plan_month_start() WHERE id = v_first;
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 't-main') = pg_temp.no('tries'), 'tries: this month''s first second counts');
    UPDATE public.product_photo_edits SET created_at = public.plan_month_start() - interval '1 second' WHERE id = v_first;
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 't-main') ->> 'run')::boolean, 'tries: last month''s last second does not');
END $$;

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'k-main');
    v_id uuid;
BEGIN
    -- A kept photo opens its original again, asked for by the AI photo now there.
    PERFORM pg_temp.made(v_a, v_p, 'k-main', 'k-ai1');
    PERFORM pg_temp.made(v_a, v_p, 'k-main', 'k-ai2');
    v_id := pg_temp.made(v_a, v_p, 'k-main', 'k-ai3');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'k-main') = pg_temp.no('tries'), 'tries: three made');
    UPDATE public.product_photo_edits SET created_at = created_at - interval '1 minute' WHERE tenant_id = v_a;
    PERFORM public.keep_photo_edit(v_a, v_id);
    UPDATE public.product_photo_edits SET kept_at = now() - interval '30 seconds' WHERE id = v_id;
    PERFORM pg_temp.made(v_a, v_p, 'k-ai3', 'k-ai4');
    PERFORM pg_temp.made(v_a, v_p, 'k-ai3', 'k-ai5');
    PERFORM pg_temp.made(v_a, v_p, 'k-ai3', 'k-ai6');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'k-ai3') = pg_temp.no('tries'), 'tries: three more after one was kept, no fourth');

    -- Going back and using the same photo again is free, so it opens nothing.
    PERFORM public.restore_photo_edit(v_a, v_id);
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'k-ai3') = pg_temp.no('tries'), 'tries: using it again opens no new ones');
END $$;

-- -----------------------------------------------------------------------------
-- 5. Keeping a photo: where it goes and what becomes of the others.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_b constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'p-main', ARRAY['p-side', 'p-back']);
    -- Another shop's product with photos at the same addresses, as a copied catalog has.
    v_theirs constant uuid := pg_temp.product(v_b, 'p-main', ARRAY['p-side', 'p-back']);
    v_side uuid;
    v_failed constant uuid := gen_random_uuid();
    v_running constant uuid := gen_random_uuid();
    v_one uuid;
    v_two uuid;
    v_said jsonb;
    v_row public.product_photo_edits;
BEGIN
    UPDATE public.product_images SET display_order = display_order - 5 WHERE product_id = v_theirs;
    PERFORM pg_temp.start(v_a, v_p, 'p-main', v_failed);
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_failed) = pg_temp.no('not_ready'), 'keep: still running');
    PERFORM public.finish_photo_edit(v_failed, NULL, 'error');
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_failed) = pg_temp.no('not_ready'), 'keep: failed');
    v_one := pg_temp.made(v_a, v_p, 'p-main', 'p-ai1');
    v_two := pg_temp.made(v_a, v_p, 'p-main', 'p-ai2');
    v_side := pg_temp.made(v_a, v_p, 'p-side', 'p-ai-side');
    PERFORM pg_temp.start(v_a, v_p, 'p-main', v_running);

    PERFORM pg_temp.check(public.keep_photo_edit(v_b, v_two) = pg_temp.no('gone'), 'keep: another shop''s try');
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, gen_random_uuid()) = pg_temp.no('gone'), 'keep: a try that is not there');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'p-main p-side p-back', 'keep: a refusal leaves the photos');

    v_said := public.keep_photo_edit(v_a, v_two);
    PERFORM pg_temp.check(v_said = '{"ok": true, "fee_iqd": 0, "free_left": 4, "pack_left": 0, "drop": ["p-ai1"]}', 'keep: free, 4 left, the other photo may go: ' || v_said::text);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'p-ai2 p-side p-back', 'keep: the main photo is the new one');
    v_row := pg_temp.edit(v_two);
    PERFORM pg_temp.check((v_row.status, v_row.fee_iqd, v_row.kept_at = now(), v_row.decided_at = now()) = ('kept', 0, true, true), 'keep: the row says so');
    PERFORM pg_temp.check((SELECT string_agg(e.status, ' ' ORDER BY array_position(ARRAY[v_one, v_failed, v_running, v_side], e.id))
                             FROM public.product_photo_edits e WHERE e.id IN (v_one, v_failed, v_running, v_side))
                          = 'dismissed dismissed working ready', 'keep: this original''s other tries are over, a running one and another photo''s are not');
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_one) = pg_temp.no('gone'), 'keep: a dismissed photo has no file any more');

    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_two) = '{"ok": true, "fee_iqd": 0, "free_left": 4, "pack_left": 0, "drop": []}', 'keep: the same tap again changes nothing');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'p-ai2 p-side p-back', 'keep: the same tap again adds no photo');

    PERFORM public.keep_photo_edit(v_a, v_side);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'p-ai2 p-ai-side p-back', 'keep: a strip photo changes in its own place');
    PERFORM pg_temp.check(pg_temp.photos(v_theirs) = 'p-main p-side p-back', 'keep: another shop''s product with the same photos is untouched');

    -- The merchant took the kept photo off by hand: its file may be deleted, so it does not come back.
    DELETE FROM public.product_images WHERE product_id = v_p AND image_url = 'p-ai-side';
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_side) = pg_temp.no('gone'), 'keep: taken off by hand since');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'p-ai2 p-back', 'keep: nothing is put back');

    DELETE FROM public.products WHERE id = v_p;
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_two) = pg_temp.no('gone'), 'keep: its product was deleted');
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'free_left')::integer = 3, 'allowance: photos of a deleted product stay counted');
END $$;

-- The same photo twice on one product: only one of them changes, whatever is tapped again.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'e-main', ARRAY['e-side', 'e-main']);
    v_id constant uuid := pg_temp.made(v_a, v_p, 'e-main', 'e-ai');
BEGIN
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'e-ai e-side e-main', 'twice there: the main one changes, and only it');
    PERFORM public.restore_photo_edit(v_a, v_id);
    PERFORM public.restore_photo_edit(v_a, v_id);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'e-main e-side e-main', 'twice there: and back');
END $$;

-- The photo it was made for left the product before the merchant answered.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'g-main', ARRAY['g-side']);
    v_empty constant uuid := pg_temp.product(v_a, 'g-only');
    v_id uuid;
BEGIN
    v_id := pg_temp.made(v_a, v_p, 'g-main', 'g-ai');
    UPDATE public.products SET image_url = 'g-new' WHERE id = v_p;
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'g-new g-side g-ai', 'gone since: last of the strip');
    PERFORM pg_temp.check((SELECT i.tenant_id = v_a AND i.display_order = 1 AND i.alt_text = '' FROM public.product_images i WHERE i.image_url = 'g-ai'),
        'gone since: a strip row like the phone''s own');

    v_id := pg_temp.made(v_a, v_empty, 'g-only', 'g-ai-only');
    UPDATE public.products SET image_url = '' WHERE id = v_empty;
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM pg_temp.check(pg_temp.photos(v_empty) = 'g-ai-only', 'gone since: the main photo when it is empty');

    v_id := pg_temp.made(v_a, v_empty, 'g-ai-only', 'g-ai-only2');
    UPDATE public.products SET image_url = NULL WHERE id = v_empty;
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM pg_temp.check(pg_temp.photos(v_empty) = 'g-ai-only2', 'gone since: the main photo when there is none');
END $$;

-- -----------------------------------------------------------------------------
-- 6. Made again from an AI photo.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'm-main', ARRAY['m-side']);
    v_first uuid;
    v_second uuid;
    v_third uuid;
    v_row public.product_photo_edits;
BEGIN
    v_first := pg_temp.made(v_a, v_p, 'm-main', 'm-ai1');
    PERFORM public.keep_photo_edit(v_a, v_first);

    v_second := gen_random_uuid();
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'm-ai1', v_second) = '{"ok": true, "run": true, "source_url": "m-main"}', 'again: the AI reads the original, not its own photo');
    v_row := pg_temp.edit(v_second);
    PERFORM pg_temp.check((v_row.source_url, v_row.replaces_url) = ('m-main', 'm-ai1'), 'again: it takes the AI photo''s place');
    PERFORM public.finish_photo_edit(v_second, 'm-ai2', NULL);
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_second) = '{"ok": true, "fee_iqd": 0, "free_left": 3, "pack_left": 0, "drop": []}', 'again: a photo that was used is never dropped');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'm-ai2 m-side', 'again: the newer photo is on the product');
    PERFORM pg_temp.check((pg_temp.edit(v_first)).status = 'restored', 'again: the older one left it');

    -- The older one comes back free, in the newer one's place.
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_first) = '{"ok": true, "fee_iqd": 0, "free_left": 3, "pack_left": 0, "drop": []}', 'again: the older photo costs nothing');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'm-ai1 m-side', 'again: the older photo takes the newer one''s place');
    PERFORM pg_temp.check((pg_temp.edit(v_second)).status = 'restored', 'again: now the newer one left it');

    -- The original comes back while a new try waits: the try takes the original's place.
    v_third := pg_temp.made(v_a, v_p, 'm-ai1', 'm-ai3');
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_first) = '{"ok": true}', 'again: back to the original');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'm-main m-side', 'again: the original, not the other AI photo');
    PERFORM public.keep_photo_edit(v_a, v_third);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'm-ai3 m-side', 'again: it goes where the original is, not to the end');

    -- An old page saved an AI photo back that the row says had left.
    UPDATE public.products SET image_url = 'm-ai2' WHERE id = v_p;
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'm-ai2') ->> 'source_url' = 'm-main', 'again: any AI photo leads to its original');
END $$;

-- -----------------------------------------------------------------------------
-- 7. Back to the original.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_b constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'b-main', ARRAY['b-side']);
    v_id uuid;
    v_side uuid;
    v_ready uuid;
BEGIN
    v_id := pg_temp.made(v_a, v_p, 'b-main', 'b-ai');
    v_side := pg_temp.made(v_a, v_p, 'b-side', 'b-ai-side');
    PERFORM public.keep_photo_edit(v_a, v_id);
    PERFORM public.keep_photo_edit(v_a, v_side);

    PERFORM pg_temp.check(public.restore_photo_edit(v_b, v_id) = pg_temp.no('gone'), 'restore: another shop''s try');
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, gen_random_uuid()) = pg_temp.no('gone'), 'restore: a try that is not there');
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_id) = '{"ok": true}', 'restore: the main photo');
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_side) = '{"ok": true}', 'restore: a strip photo');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'b-main b-side', 'restore: both originals are back in their places');
    PERFORM pg_temp.check((SELECT bool_and(e.status = 'restored' AND e.kept_at IS NOT NULL AND e.result_url IS NOT NULL)
                             FROM public.product_photo_edits e WHERE e.id IN (v_id, v_side)), 'restore: the photos are kept for later');
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_id) = '{"ok": true}', 'restore: the same tap again');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'b-main b-side', 'restore: the same tap again changes nothing');

    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_id) = '{"ok": true, "fee_iqd": 0, "free_left": 3, "pack_left": 0, "drop": []}', 'restore: used again, not counted again');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'b-ai b-side', 'restore: the AI photo is back on the product');

    -- Another photo took its place since.
    UPDATE public.products SET image_url = 'b-new' WHERE id = v_p;
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_id) = pg_temp.no('changed'), 'restore: the photo is not on the product any more');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'b-new b-side' AND (pg_temp.edit(v_id)).status = 'kept', 'restore: a refusal changes nothing');

    v_ready := pg_temp.made(v_a, v_p, 'b-new', 'b-ai-new');
    PERFORM public.restore_photo_edit(v_a, v_ready);
    PERFORM pg_temp.check((pg_temp.edit(v_ready)).status = 'ready' AND pg_temp.photos(v_p) = 'b-new b-side', 'restore: a photo never used stays as it is');

    DELETE FROM public.products WHERE id = v_p;
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_side) = pg_temp.no('gone'), 'restore: its product was deleted');
END $$;

-- -----------------------------------------------------------------------------
-- 8. Not this one.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_b constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'd-main', ARRAY['d-side']);
    v_kept uuid;
    v_one uuid;
    v_other uuid;
    v_failed constant uuid := gen_random_uuid();
    v_stuck constant uuid := gen_random_uuid();
    v_running constant uuid := gen_random_uuid();
    v_ids uuid[];
    v_said jsonb;
BEGIN
    v_kept := pg_temp.made(v_a, v_p, 'd-main', 'd-kept');
    PERFORM public.keep_photo_edit(v_a, v_kept);
    v_one := pg_temp.made(v_a, v_p, 'd-kept', 'd-ai1');
    PERFORM pg_temp.made(v_a, v_p, 'd-kept', 'd-ai2');
    PERFORM pg_temp.start(v_a, v_p, 'd-kept', v_failed);
    PERFORM public.finish_photo_edit(v_failed, NULL, 'refused');
    PERFORM pg_temp.start(v_a, v_p, 'd-kept', v_stuck);
    UPDATE public.product_photo_edits SET created_at = now() - interval '10 minutes' WHERE id = v_stuck;
    PERFORM pg_temp.start(v_a, v_p, 'd-kept', v_running);
    v_other := pg_temp.made(v_a, v_p, 'd-side', 'd-ai-side');
    v_ids := ARRAY[v_kept, v_one, v_failed, v_stuck, v_running, v_other];

    PERFORM pg_temp.check(public.dismiss_photo_edit(v_b, v_one) = '{"ok": true, "drop": []}', 'dismiss: another shop''s try drops nothing');
    PERFORM pg_temp.check((pg_temp.edit(v_one)).status = 'ready', 'dismiss: another shop''s try is untouched');

    v_said := public.dismiss_photo_edit(v_a, v_one);
    PERFORM pg_temp.check((SELECT array_agg(d ORDER BY d) FROM jsonb_array_elements_text(v_said -> 'drop') d) = ARRAY['d-ai1', 'd-ai2'],
        'dismiss: the files of both tries may go, no other: ' || v_said::text);
    PERFORM pg_temp.check((SELECT string_agg(e.status, ' ' ORDER BY array_position(v_ids, e.id)) FROM public.product_photo_edits e WHERE e.id = ANY (v_ids))
                          = 'kept dismissed dismissed dismissed working ready', 'dismiss: the kept photo, a running try and another photo''s are left alone');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'd-kept d-side', 'dismiss: the product is untouched');
    PERFORM pg_temp.check(public.dismiss_photo_edit(v_a, v_one) = '{"ok": true, "drop": []}', 'dismiss: the same tap again');
    PERFORM pg_temp.check(public.finish_photo_edit(v_stuck, 'd-late', NULL) = '{"ok": false}', 'dismiss: a late photo does not come back');
    PERFORM pg_temp.check(public.dismiss_photo_edit(v_a, v_kept) = '{"ok": true, "drop": []}' AND (pg_temp.edit(v_kept)).status = 'kept',
        'dismiss: a photo that was used is never dropped');
END $$;

-- -----------------------------------------------------------------------------
-- 9. Five free, then 100 IQD, once.
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(1000);
    v_p constant uuid := pg_temp.product(v_a, 'w-main', ARRAY['w-side']);
    v_free uuid;
    v_paid uuid;
    v_tx public.wallet_transactions;
BEGIN
    PERFORM pg_temp.check(public.photo_edit_allowance(v_a) = '{"free_left": 5, "plan_photos": 0, "pack_left": 0, "packs": [{"photos": 10, "price_iqd": 2000}, {"photos": 30, "price_iqd": 5000}, {"photos": 100, "price_iqd": 12500}], "fee_iqd": 100, "look_fee_iqd": 250, "set_fee_iqd": 500, "tries_each": 3}', 'allowance: a new shop');
    -- Given once: a new month brings no new ones.
    PERFORM pg_temp.earlier(v_a, 4, 'kept', now() - interval '70 days');
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'free_left')::integer = 1, 'allowance: those of long ago count');

    v_free := pg_temp.made(v_a, v_p, 'w-side', 'w-ai-side');
    v_paid := pg_temp.made(v_a, v_p, 'w-main', 'w-ai');
    PERFORM pg_temp.check(pg_temp.balance(v_a) = 1000, 'fee: making photos costs nothing');
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_free) = '{"ok": true, "fee_iqd": 0, "free_left": 0, "pack_left": 0, "drop": []}', 'fee: the fifth is free');
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_paid) = '{"ok": true, "fee_iqd": 100, "free_left": 0, "pack_left": 0, "drop": []}', 'fee: the next one costs 100');
    PERFORM pg_temp.check(pg_temp.balance(v_a) = 900 AND (pg_temp.edit(v_paid)).fee_iqd = 100, 'fee: taken from the wallet and written on the try');
    SELECT * INTO v_tx FROM public.wallet_transactions WHERE tenant_id = v_a;
    PERFORM pg_temp.check((v_tx.type, v_tx.amount_iqd, v_tx.balance_after_iqd, v_tx.description, v_tx.reference_id)
                          = ('charge', -100, 900, 'AI product photo', 'photo_edit:' || v_paid), 'fee: one line in the ledger, for this photo');

    -- Once, ever: the same tap again, and going back and forth.
    PERFORM pg_temp.check((public.keep_photo_edit(v_a, v_paid) ->> 'fee_iqd')::integer = 0, 'once: the same tap again');
    PERFORM public.restore_photo_edit(v_a, v_paid);
    PERFORM pg_temp.check(public.keep_photo_edit(v_a, v_paid) = '{"ok": true, "fee_iqd": 0, "free_left": 0, "pack_left": 0, "drop": []}', 'once: used again after the original');
    PERFORM pg_temp.check(pg_temp.balance(v_a) = 900 AND (pg_temp.edit(v_paid)).fee_iqd = 100
                          AND (SELECT count(*) FROM public.wallet_transactions WHERE tenant_id = v_a) = 1, 'once: one charge for the photo');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.charge_wallet_core(%L, 100, ''AI product photo'', %L)', v_a, 'photo_edit:' || v_paid)) = '23505',
        'once: the ledger itself refuses a second charge');
END $$;

DO $$
DECLARE
    v_poor constant uuid := pg_temp.shop(-9950);
    v_none constant uuid := pg_temp.shop();
    v_house constant uuid := pg_temp.shop(0, 'internal');
    v_p constant uuid := pg_temp.product(v_poor, 'x-main');
    v_id uuid;
    v_other uuid;
BEGIN
    -- The wallet stops at -10,000, where every charge a shop chooses stops.
    PERFORM pg_temp.earlier(v_poor, 5, 'kept', now());
    v_id := pg_temp.made(v_poor, v_p, 'x-main', 'x-ai');
    v_other := pg_temp.made(v_poor, v_p, 'x-main', 'x-ai2');
    PERFORM pg_temp.check(public.keep_photo_edit(v_poor, v_id) = pg_temp.no('wallet'), 'wallet: refused');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'x-main' AND (pg_temp.edit(v_id)).status = 'ready' AND (pg_temp.edit(v_id)).kept_at IS NULL
                          AND (pg_temp.edit(v_other)).status = 'ready' AND pg_temp.balance(v_poor) = -9950
                          AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions WHERE tenant_id = v_poor), 'wallet: a refusal changes nothing');
    UPDATE public.wallet SET balance_iqd = -9900 WHERE tenant_id = v_poor;
    PERFORM pg_temp.check((public.keep_photo_edit(v_poor, v_id) ->> 'fee_iqd')::integer = 100 AND pg_temp.balance(v_poor) = -10000, 'wallet: the same photo goes through once there is room');

    DELETE FROM public.wallet WHERE tenant_id = v_none;
    PERFORM pg_temp.earlier(v_none, 5, 'kept', now());
    PERFORM pg_temp.check(public.keep_photo_edit(v_none, pg_temp.made(v_none, pg_temp.product(v_none, 'n-main'), 'n-main', 'n-ai')) = pg_temp.no('wallet'), 'wallet: a shop with none');

    -- Our own house shops pay no fee of any kind.
    PERFORM pg_temp.earlier(v_house, 5, 'kept', now());
    PERFORM pg_temp.check(public.photo_edit_allowance(v_house) = '{"free_left": 0, "plan_photos": 0, "pack_left": 0, "packs": [], "fee_iqd": 0, "look_fee_iqd": 0, "set_fee_iqd": 0, "tries_each": 3}', 'house shop: the allowance says no fee');
    PERFORM pg_temp.check(public.keep_photo_edit(v_house, pg_temp.made(v_house, pg_temp.product(v_house, 'h-main'), 'h-main', 'h-ai'))
                          = '{"ok": true, "fee_iqd": 0, "free_left": 0, "pack_left": 0, "drop": []}' AND pg_temp.balance(v_house) = 0, 'house shop: nothing is charged');
END $$;

-- -----------------------------------------------------------------------------
-- 10. A set: four looks of one photo, and more beside them.
-- -----------------------------------------------------------------------------

-- One photo of a set, saved at p_result.
CREATE FUNCTION pg_temp.look(p_shop uuid, p_product uuid, p_photo text, p_set uuid, p_look text, p_result text,
                             p_in_set boolean DEFAULT true, p_words text DEFAULT NULL, p_side text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
    v_id constant uuid := gen_random_uuid();
    v_said jsonb;
BEGIN
    v_said := public.start_photo_edit(p_shop, NULL, v_id, p_product, p_photo, 'studio', p_look, p_words, p_side, p_set, p_in_set);
    PERFORM pg_temp.check(coalesce((v_said ->> 'run')::boolean, false), 'setup: ' || p_result || ' runs, said ' || v_said::text);
    PERFORM public.finish_photo_edit(v_id, p_result, NULL);
    RETURN v_id;
END $$;

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(2000);
    v_b constant uuid := pg_temp.shop(2000);
    v_p constant uuid := pg_temp.product(v_a, 'l-main', ARRAY['l-back']);
    v_set constant uuid := gen_random_uuid();
    v_alone uuid;
    v_clean uuid;
    v_scene uuid;
    v_side uuid;
    v_close uuid;
    v_words uuid;
    v_said jsonb;
    v_row public.product_photo_edits;
BEGIN
    PERFORM pg_temp.earlier(v_a, 5, 'kept', now() - interval '70 days');
    v_alone := pg_temp.made(v_a, v_p, 'l-back', 'l-alone');
    v_clean := pg_temp.look(v_a, v_p, 'l-main', v_set, 'clean', 'l-clean');
    v_scene := pg_temp.look(v_a, v_p, 'l-main', v_set, 'auto', 'l-scene');
    v_side := pg_temp.look(v_a, v_p, 'l-main', v_set, 'side', 'l-side', true, NULL, 'l-back');
    v_close := pg_temp.look(v_a, v_p, 'l-main', v_set, 'close', 'l-close');
    v_words := pg_temp.look(v_a, v_p, 'l-main', v_set, 'words', 'l-words', false, 'on a beach');
    v_row := pg_temp.edit(v_side);
    PERFORM pg_temp.check((v_row.look, v_row.side_url, v_row.set_id, v_row.in_set) = ('side', 'l-back', v_set, true), 'set: the row says the look and the second photo');

    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_photo_edit(%L, NULL, gen_random_uuid(), %L, ''l-main'', ''studio'', ''water'', NULL, NULL, %L, true)', v_a, v_p, v_set)) = '22023',
        'set: a fifth look does not get the price of the four');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_photo_edit(%L, NULL, gen_random_uuid(), %L, ''l-back'', ''studio'', ''water'', NULL, NULL, %L)', v_a, v_p, v_set)) = '22023',
        'set: one sitting is of one photo');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_photo_edit(%L, NULL, gen_random_uuid(), %L, ''l-main'', ''studio'', ''water'')', v_a, v_p)) = '23514',
        'set: a look beside the clean one belongs to a sitting');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_photo_edit(%L, NULL, gen_random_uuid(), %L, ''l-main'', ''studio'', ''words'', NULL, NULL, %L)', v_a, v_p, v_set)) = '23514',
        'set: own words need words');
    PERFORM pg_temp.check(public.start_photo_edit(v_a, NULL, gen_random_uuid(), v_p, 'l-main', 'studio', 'back', NULL, NULL, v_set) = pg_temp.no('gone'), 'set: no back view without a photo of it');
    PERFORM pg_temp.check(public.start_photo_edit(v_a, NULL, gen_random_uuid(), v_p, 'l-main', 'studio', 'back', NULL, 'l-main', v_set) = pg_temp.no('gone'), 'set: the same photo is no second one');
    PERFORM pg_temp.check(public.start_photo_edit(v_a, NULL, gen_random_uuid(), v_p, 'l-main', 'studio', 'back', NULL, 'not there', v_set) = pg_temp.no('gone'), 'set: the second photo is on the product');

    PERFORM pg_temp.check(public.keep_photo_edits(v_b, ARRAY[v_clean, v_scene]) = pg_temp.no('gone'), 'set: another shop''s photos');
    PERFORM pg_temp.check(public.keep_photo_edits(v_a, ARRAY[v_clean, gen_random_uuid()]) = pg_temp.no('gone'), 'set: one that is not there');
    PERFORM pg_temp.check(public.keep_photo_edits(v_a, '{}') = pg_temp.no('gone'), 'set: none at all');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.keep_photo_edits(%L, ARRAY[%L, %L]::uuid[])', v_a, v_clean, v_alone)) = '22023', 'set: only photos of one sitting go together');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'l-main l-back' AND pg_temp.balance(v_a) = 2000, 'set: a refusal changes nothing');

    v_said := public.keep_photo_edits(v_a, ARRAY[v_close, v_clean]);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 350, 'set: clean 100 and close up 250, said ' || v_said::text);
    PERFORM pg_temp.check((SELECT array_agg(d ORDER BY d) FROM jsonb_array_elements_text(v_said -> 'drop') d) = ARRAY['l-scene', 'l-side', 'l-words'], 'set: the rest of the sitting goes');
    PERFORM pg_temp.check((pg_temp.edit(v_alone)).status = 'ready', 'set: a photo made alone still waits');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'l-clean l-back l-close', 'set: the clean one takes the place of the original, the other is added: ' || pg_temp.photos(v_p));
    PERFORM pg_temp.check(((pg_temp.edit(v_clean)).fee_iqd, (pg_temp.edit(v_close)).fee_iqd) = (100, 250) AND pg_temp.balance(v_a) = 1650
                          AND (SELECT count(*) FROM public.wallet_transactions WHERE tenant_id = v_a) = 1, 'set: one charge, and each photo knows its part');
    PERFORM pg_temp.check((public.keep_photo_edits(v_a, ARRAY[v_close, v_clean]) ->> 'fee_iqd')::integer = 0
                          AND pg_temp.photos(v_p) = 'l-clean l-back l-close' AND pg_temp.balance(v_a) = 1650, 'set: the same tap again changes nothing');

    -- A photo beside the others leaves without touching them, and comes back free.
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_close) = '{"ok": true}' AND pg_temp.photos(v_p) = 'l-clean l-back', 'set: taken off, the original does not come in its place');
    PERFORM pg_temp.check(public.restore_photo_edit(v_a, v_close) = '{"ok": true}' AND pg_temp.photos(v_p) = 'l-clean l-back', 'set: the same tap again');
    PERFORM pg_temp.check((public.keep_photo_edit(v_a, v_close) ->> 'fee_iqd')::integer = 0 AND pg_temp.photos(v_p) = 'l-clean l-back l-close', 'set: used again, free');

    -- Clean again: it takes the clean one's place, never a scene's.
    v_alone := pg_temp.made(v_a, v_p, 'l-clean', 'l-clean2');
    PERFORM public.keep_photo_edit(v_a, v_alone);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'l-clean2 l-back l-close' AND (pg_temp.edit(v_close)).status = 'kept', 'set: a newer clean photo leaves the others: ' || pg_temp.photos(v_p));
    PERFORM public.restore_photo_edit(v_a, v_alone);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'l-main l-back l-close', 'set: the original comes back, the others stay');
END $$;

-- What a set costs.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(5000);
    v_p constant uuid := pg_temp.product(v_a, 'c-main');
    v_set uuid := gen_random_uuid();
    v_ids uuid[];
    v_again uuid;
    v_said jsonb;
BEGIN
    PERFORM pg_temp.earlier(v_a, 5, 'kept', now() - interval '70 days');
    v_ids := ARRAY[pg_temp.look(v_a, v_p, 'c-main', v_set, 'clean', 'c1'), pg_temp.look(v_a, v_p, 'c-main', v_set, 'auto', 'c2'),
                   pg_temp.look(v_a, v_p, 'c-main', v_set, 'side', 'c3'), pg_temp.look(v_a, v_p, 'c-main', v_set, 'close', 'c4')];
    v_again := pg_temp.look(v_a, v_p, 'c-main', v_set, 'side', 'c5');
    UPDATE public.wallet SET balance_iqd = -9700 WHERE tenant_id = v_a;
    PERFORM pg_temp.check(public.keep_photo_edits(v_a, v_ids) = pg_temp.no('wallet') AND pg_temp.photos(v_p) = 'c-main'
                          AND NOT EXISTS (SELECT 1 FROM public.product_photo_edits e WHERE e.id = ANY (v_ids) AND e.status <> 'ready'), 'cost: too little for all of them, so none is used');
    UPDATE public.wallet SET balance_iqd = 5000 WHERE tenant_id = v_a;
    v_said := public.keep_photo_edits(v_a, v_ids || v_again);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 750 AND pg_temp.balance(v_a) = 4250, 'cost: the four are 500, a second side view is 250 more: ' || v_said::text);
    PERFORM pg_temp.check((SELECT sum(e.fee_iqd) FROM public.product_photo_edits e WHERE e.set_id = v_set) = 750, 'cost: the rows add up to the charge');

    -- Two free places go to the dearest, and two pay for a whole set: it costs as much as two photos.
    v_set := gen_random_uuid();
    UPDATE public.product_photo_edits SET kept_at = NULL, status = 'dismissed'
     WHERE id IN (SELECT id FROM public.product_photo_edits WHERE tenant_id = v_a AND source_url = 'old' LIMIT 2);
    v_ids := ARRAY[pg_temp.look(v_a, v_p, 'c1', v_set, 'clean', 'c6'), pg_temp.look(v_a, v_p, 'c1', v_set, 'auto', 'c7'),
                   pg_temp.look(v_a, v_p, 'c1', v_set, 'side', 'c8'), pg_temp.look(v_a, v_p, 'c1', v_set, 'close', 'c9')];
    v_said := public.keep_photo_edits(v_a, v_ids);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 0 AND (v_said ->> 'free_left')::integer = 0, 'cost: two free places pay for the four: ' || v_said::text);
END $$;

-- What pays: the plan's photos of this month, the five free ones, a pack, the wallet.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(10000);
    v_b constant uuid := pg_temp.shop(10000);
    v_demo constant uuid := pg_temp.shop(10000);
    v_house constant uuid := pg_temp.shop(10000, 'internal');
    v_p constant uuid := pg_temp.product(v_a, 'w-main');
    v_pack constant uuid := gen_random_uuid();
    v_set uuid := gen_random_uuid();
    v_ids uuid[];
    v_clean uuid;
    v_said jsonb;
BEGIN
    -- The plan's photos: none on trial or on Start, 20 on Team, 60 on Business.
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'plan_photos')::integer = 0, 'plan: a trial has none');
    UPDATE public.tenants SET status = 'active', plan = 'starter' WHERE id = v_a;
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'plan_photos')::integer = 0, 'plan: Start has none');
    UPDATE public.tenants SET plan = 'professional' WHERE id = v_a;
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'free_left')::integer = 65, 'plan: Business has 60 and the five');
    UPDATE public.tenants SET plan = 'growth' WHERE id = v_a;
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'free_left')::integer = 25, 'plan: Team has 20 and the five');

    v_ids := ARRAY[pg_temp.look(v_a, v_p, 'w-main', v_set, 'clean', 'w1'), pg_temp.look(v_a, v_p, 'w-main', v_set, 'auto', 'w2'),
                   pg_temp.look(v_a, v_p, 'w-main', v_set, 'side', 'w3'), pg_temp.look(v_a, v_p, 'w-main', v_set, 'close', 'w4')];
    v_said := public.keep_photo_edits(v_a, v_ids);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 0 AND (v_said ->> 'free_left')::integer = 23
                          AND (SELECT count(*) FROM public.product_photo_edits WHERE set_id = v_set AND paid_with = 'plan') = 2, 'plan: a set takes two of the plan''s: ' || v_said::text);
    -- Last month's come back, whatever was used then.
    UPDATE public.product_photo_edits SET kept_at = public.plan_month_start() - interval '1 second' WHERE set_id = v_set;
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'free_left')::integer = 25, 'plan: a new month has all 20 again');

    -- A plan let go of leaves the five, then what is bought.
    UPDATE public.tenants SET plan = 'starter' WHERE id = v_a;
    PERFORM pg_temp.earlier(v_a, 5, 'kept', now() - interval '70 days');
    PERFORM pg_temp.check((public.photo_edit_allowance(v_a) ->> 'free_left')::integer = 0, 'plan: nothing is left without it');

    -- Buying a pack.
    PERFORM pg_temp.check(public.buy_photo_pack(v_a, NULL, v_pack, 11) = pg_temp.no('gone'), 'pack: only those we sell');
    PERFORM pg_temp.check(public.buy_photo_pack(v_a, NULL, v_pack, 10) = '{"ok": true, "pack_left": 10}' AND pg_temp.balance(v_a) = 8000, 'pack: ten for 2,000');
    PERFORM pg_temp.check(public.buy_photo_pack(v_a, NULL, v_pack, 10) = '{"ok": true, "pack_left": 10}' AND pg_temp.balance(v_a) = 8000, 'pack: the same tap again buys nothing more');
    PERFORM pg_temp.check(public.buy_photo_pack(v_b, NULL, v_pack, 10) = pg_temp.no('gone') AND pg_temp.balance(v_b) = 10000, 'pack: another shop''s id tells nothing');
    PERFORM pg_temp.check((public.photo_edit_allowance(v_b) ->> 'pack_left')::integer = 0, 'pack: it is the buyer''s only');
    UPDATE public.wallet SET balance_iqd = -9000 WHERE tenant_id = v_b;
    PERFORM pg_temp.check(public.buy_photo_pack(v_b, NULL, gen_random_uuid(), 10) = pg_temp.no('wallet')
                          AND NOT EXISTS (SELECT 1 FROM public.photo_packs WHERE tenant_id = v_b), 'pack: too little in the wallet, so none');
    UPDATE public.tenants SET is_demo = true WHERE id = v_demo;
    PERFORM pg_temp.check(public.buy_photo_pack(v_demo, NULL, gen_random_uuid(), 10) = pg_temp.no('demo'), 'pack: never the demo store');
    PERFORM pg_temp.check(public.buy_photo_pack(v_house, NULL, gen_random_uuid(), 10) = pg_temp.no('gone'), 'pack: our own shop needs none');

    -- Using it: a set takes two, and a clean photo is paid for by itself, for less than one of a pack.
    v_set := gen_random_uuid();
    v_ids := ARRAY[pg_temp.look(v_a, v_p, 'w1', v_set, 'clean', 'w5'), pg_temp.look(v_a, v_p, 'w1', v_set, 'auto', 'w6'),
                   pg_temp.look(v_a, v_p, 'w1', v_set, 'side', 'w7'), pg_temp.look(v_a, v_p, 'w1', v_set, 'close', 'w8')];
    v_said := public.keep_photo_edits(v_a, v_ids);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 0 AND (v_said ->> 'pack_left')::integer = 8 AND pg_temp.balance(v_a) = 8000, 'pack: a set takes two: ' || v_said::text);
    v_said := public.keep_photo_edits(v_a, v_ids);
    PERFORM pg_temp.check((v_said ->> 'pack_left')::integer = 8, 'pack: the same tap again takes none');
    v_clean := pg_temp.made(v_a, v_p, 'w5', 'w9');
    v_said := public.keep_photo_edit(v_a, v_clean);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 100 AND (v_said ->> 'pack_left')::integer = 8 AND pg_temp.balance(v_a) = 7900, 'pack: a clean photo is 100 from the wallet: ' || v_said::text);

    -- The pack runs out in the middle: the wallet pays the rest, or nothing is used at all.
    UPDATE public.photo_packs SET photos = 3 WHERE id = v_pack;
    v_set := gen_random_uuid();
    v_ids := ARRAY[pg_temp.look(v_a, v_p, 'w9', v_set, 'water', 'w10', false), pg_temp.look(v_a, v_p, 'w9', v_set, 'gift', 'w11', false)];
    UPDATE public.wallet SET balance_iqd = -9900 WHERE tenant_id = v_a;
    PERFORM pg_temp.check(public.keep_photo_edits(v_a, v_ids) = pg_temp.no('wallet') AND (public.photo_edit_allowance(v_a) ->> 'pack_left')::integer = 1
                          AND NOT EXISTS (SELECT 1 FROM public.product_photo_edits WHERE id = ANY (v_ids) AND (paid_with IS NOT NULL OR price_iqd <> 0)), 'pack: a refused charge takes no photo of it');
    UPDATE public.wallet SET balance_iqd = 1000 WHERE tenant_id = v_a;
    v_said := public.keep_photo_edits(v_a, v_ids);
    PERFORM pg_temp.check((v_said ->> 'fee_iqd')::integer = 250 AND (v_said ->> 'pack_left')::integer = 0 AND pg_temp.balance(v_a) = 750, 'pack: its last one and 250: ' || v_said::text);
END $$;

-- What is paid for opens tries: a shop that made its 15 goes on once it has a pack.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'x-main');
BEGIN
    PERFORM pg_temp.earlier(v_a, 15, 'dismissed', public.plan_month_start());
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'x-main') = pg_temp.no('free'), 'tries: 15 made and nothing used');
    UPDATE public.wallet SET balance_iqd = 2000 WHERE tenant_id = v_a;
    PERFORM public.buy_photo_pack(v_a, NULL, gen_random_uuid(), 10);
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 'x-main') ->> 'run')::boolean, 'tries: a pack opens more');
    PERFORM pg_temp.earlier(v_a, 29, 'dismissed', public.plan_month_start());
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'x-main') = pg_temp.no('month'), 'tries: three for each photo of the pack');
    UPDATE public.tenants SET status = 'active' WHERE id = v_a;
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 'x-main') ->> 'run')::boolean, 'tries: and three for each of the plan');
END $$;

-- Letting a sitting go touches nothing else, and a look has tries of its own.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'j-main');
    v_set constant uuid := gen_random_uuid();
    v_alone uuid;
    v_scene uuid;
BEGIN
    v_alone := pg_temp.made(v_a, v_p, 'j-main', 'j-alone');
    v_scene := pg_temp.look(v_a, v_p, 'j-main', v_set, 'water', 'j1', false);
    PERFORM pg_temp.look(v_a, v_p, 'j-main', v_set, 'water', 'j2', false);
    PERFORM pg_temp.look(v_a, v_p, 'j-main', v_set, 'water', 'j3', false);
    PERFORM pg_temp.check(public.start_photo_edit(v_a, NULL, gen_random_uuid(), v_p, 'j-main', 'studio', 'water', NULL, NULL, v_set) = pg_temp.no('tries'), 'looks: three of one look');
    PERFORM pg_temp.look(v_a, v_p, 'j-main', v_set, 'gift', 'j4', false);
    PERFORM pg_temp.look(v_a, v_p, 'j-main', v_set, 'words', 'j5', false, 'one place');
    PERFORM pg_temp.look(v_a, v_p, 'j-main', v_set, 'words', 'j6', false, 'another place');
    PERFORM public.dismiss_photo_edit(v_a, v_alone);
    PERFORM pg_temp.check((SELECT count(*) FROM public.product_photo_edits WHERE set_id = v_set AND status = 'ready') = 6, 'looks: turning a clean photo down leaves the sitting');
    PERFORM pg_temp.check(jsonb_array_length(public.dismiss_photo_edit(v_a, v_scene) -> 'drop') = 6, 'looks: the sitting goes together');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'j-main', 'looks: the product is untouched');
END $$;

-- -----------------------------------------------------------------------------
-- 11. The ceilings.
-- -----------------------------------------------------------------------------

-- A month that began 20 days ago whatever the day, so rows can be this month's and not today's.
ALTER FUNCTION public.plan_month_start() RENAME TO real_plan_month_start;
CREATE FUNCTION public.plan_month_start() RETURNS timestamptz LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.month_start', true), '')::timestamptz, public.real_plan_month_start())
$$;

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'c-0', ARRAY['c-1', 'c-2', 'c-3']);
    v_id constant uuid := gen_random_uuid();
BEGIN
    PERFORM set_config('test.month_start', (now() - interval '20 days')::text, true);
    PERFORM pg_temp.earlier(v_a, 40, 'failed', now() - interval '10 days');
    PERFORM pg_temp.earlier(v_a, 5, 'dismissed', now() - interval '21 days');
    PERFORM pg_temp.earlier(v_a, 5, 'dismissed', now() - interval '10 days');
    PERFORM pg_temp.earlier(v_a, 4, 'kept', now() - interval '10 days');
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 'c-0', v_id) ->> 'run')::boolean, 'free: the 15th photo runs; failed runs do not count, last month''s photos do');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'c-1') = pg_temp.no('free'), 'free: the 16th does not, while the 15th is still running');
    PERFORM public.finish_photo_edit(v_id, NULL, 'error');
    PERFORM pg_temp.made(v_a, v_p, 'c-1', 'c-ai');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'c-2') = pg_temp.no('free'), 'free: 15 made');

    -- The free ones used up: three more, so there can be a first one to pay for.
    PERFORM pg_temp.earlier(v_a, 1, 'kept', now() - interval '10 days');
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 'c-2') ->> 'run')::boolean AND (pg_temp.start(v_a, v_p, 'c-3') ->> 'run')::boolean, 'free: the last free one opens three more');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'c-3') = pg_temp.no('free'), 'free: and no fourth');

    -- Once a shop paid for one, it is counted by the month: 14 made, of 15, three and three.
    PERFORM pg_temp.earlier(v_a, 1, 'kept', now() - interval '10 days', 100);
    PERFORM pg_temp.earlier(v_a, 6, 'dismissed', now() - interval '10 days');
    PERFORM pg_temp.check((pg_temp.start(v_a, v_p, 'c-2') ->> 'run')::boolean, 'month: the 21st runs, last month''s do not count');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_p, 'c-3') = pg_temp.no('month'), 'month: the 22nd does not');
END $$;

DO $$
DECLARE
    v_today constant timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
    v_a constant uuid := pg_temp.shop();
    v_new constant uuid := pg_temp.shop();
    v_payer constant uuid := pg_temp.shop();
    v_house constant uuid := pg_temp.shop(0, 'internal');
    v_crowd constant uuid := pg_temp.shop();
    v_pa constant uuid := pg_temp.product(v_a, 'y-main');
    v_pnew constant uuid := pg_temp.product(v_new, 'y-main');
    v_ppayer constant uuid := pg_temp.product(v_payer, 'y-main', ARRAY['y-side']);
    v_phouse constant uuid := pg_temp.product(v_house, 'y-main');
BEGIN
    -- The month out of the way: what is left is the day.
    DELETE FROM public.product_photo_edits WHERE true;
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, reference_id) VALUES
        (v_payer, 'charge', -25000, 'subscription:' || v_payer || ':20261201T000000'),
        -- None of these is a paid month.
        (v_new, 'topup', 50000, 'admin_topup:' || v_new), (v_new, 'charge', -55, 'delivered:' || v_new), (v_new, 'gift', 0, 'gift:' || v_new);

    -- One shop: 120 runs a day, failed ones too.
    PERFORM pg_temp.earlier(v_a, 120, 'failed', v_today - interval '1 second');
    PERFORM pg_temp.earlier(v_a, 119, 'failed', v_today);
    PERFORM pg_temp.check((pg_temp.start(v_a, v_pa, 'y-main') ->> 'run')::boolean, 'day: the 120th run of a shop, yesterday''s do not count');
    PERFORM pg_temp.check(pg_temp.start(v_a, v_pa, 'y-main') = pg_temp.no('busy'), 'day: the 121st is refused');
    PERFORM pg_temp.check((pg_temp.start(v_new, v_pnew, 'y-main') ->> 'run')::boolean, 'day: another shop is not');

    -- The shops that never paid share 250 of the day: 121 used, 129 left.
    PERFORM pg_temp.earlier(v_crowd, 128, 'failed', v_today);
    PERFORM pg_temp.check((pg_temp.start(v_new, v_pnew, 'y-main') ->> 'run')::boolean, 'never paid: the 250th run');
    PERFORM pg_temp.check(pg_temp.start(v_new, v_pnew, 'y-main') = pg_temp.no('busy'), 'never paid: the 251st is refused; a top-up or an order fee is not a paid month');
    PERFORM pg_temp.check((pg_temp.start(v_payer, v_ppayer, 'y-main') ->> 'run')::boolean, 'never paid: a shop that paid a month still runs');
    PERFORM pg_temp.check((pg_temp.start(v_house, v_phouse, 'y-main') ->> 'run')::boolean, 'never paid: our own house shop too');
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, reference_id)
    VALUES (v_crowd, 'charge', -25000, 'subscription:' || v_crowd || ':20261201T000000');
    PERFORM pg_temp.check((pg_temp.start(v_new, v_pnew, 'y-main') ->> 'run')::boolean, 'never paid: a shop that pays leaves the shared part');

    -- All shops: 500 a day. 253 so far.
    PERFORM pg_temp.earlier(v_crowd, 246, 'dismissed', v_today);
    PERFORM pg_temp.check((SELECT count(*) FROM public.product_photo_edits WHERE created_at >= v_today) = 499, 'setup: 499 runs today');
    PERFORM pg_temp.check((pg_temp.start(v_payer, v_ppayer, 'y-side') ->> 'run')::boolean, 'all shops: the 500th run');
    PERFORM pg_temp.check(pg_temp.start(v_payer, v_ppayer, 'y-side') = pg_temp.no('busy'), 'all shops: the 501st is refused');
    PERFORM pg_temp.check(pg_temp.start(v_house, v_phouse, 'y-main') = pg_temp.no('busy'), 'all shops: for our own shops too');
END $$;

-- -----------------------------------------------------------------------------
-- 12. Two taps at once.
-- -----------------------------------------------------------------------------

DELETE FROM public.product_photo_edits WHERE true;
CREATE EXTENSION IF NOT EXISTS dblink;

-- Runs p_first in one session and p_second in another before the first is
-- saved: the second has to wait for it, then answers. The first may still do
-- p_then while the second waits.
CREATE FUNCTION pg_temp.race(p_first text, p_second text, p_then text DEFAULT NULL) RETURNS jsonb[] LANGUAGE plpgsql AS $$
DECLARE
    v_conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
        current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
    v_first jsonb;
    v_second jsonb;
    v_pid integer;
    v_waited integer := 0;
BEGIN
    PERFORM dblink_connect('a', v_conn);
    PERFORM dblink_connect('b', v_conn);
    SELECT pid INTO v_pid FROM dblink('b', 'SELECT pg_backend_pid()') AS t(pid integer);

    PERFORM dblink_exec('a', 'BEGIN');
    SELECT t.said INTO v_first FROM dblink('a', p_first) AS t(said jsonb);
    PERFORM dblink_send_query('b', p_second);
    WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = v_pid AND NOT granted) LOOP
        v_waited := v_waited + 1;
        IF v_waited > 200 THEN RAISE EXCEPTION 'FAIL the second tap never waited for the first'; END IF;
        PERFORM pg_sleep(0.05);
    END LOOP;
    IF p_then IS NOT NULL THEN
        PERFORM dblink_exec('a', p_then);
    END IF;
    PERFORM dblink_exec('a', 'COMMIT');
    SELECT t.said INTO v_second FROM dblink_get_result('b') AS t(said jsonb);
    PERFORM * FROM dblink_get_result('b') AS t(said jsonb);
    PERFORM dblink_disconnect('a');
    PERFORM dblink_disconnect('b');
    RETURN ARRAY[v_first, v_second];
END $$;

CREATE TEMP TABLE race_case (name text PRIMARY KEY, id uuid NOT NULL);
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(1000);
    v_p constant uuid := pg_temp.product(v_a, 'z-main', ARRAY['z-side', 'z-back']);
BEGIN
    PERFORM pg_temp.earlier(v_a, 4, 'kept', now());
    INSERT INTO race_case VALUES
        ('shop', v_a), ('product', v_p),
        ('main', pg_temp.made(v_a, v_p, 'z-main', 'z-ai-main')),
        ('side', pg_temp.made(v_a, v_p, 'z-side', 'z-ai-side')),
        ('again', pg_temp.made(v_a, v_p, 'z-back', 'z-ai-back'));
END $$;

DO $$
DECLARE
    v_a constant uuid := (SELECT id FROM race_case WHERE name = 'shop');
    v_p constant uuid := (SELECT id FROM race_case WHERE name = 'product');
    v_keep constant text := 'SELECT public.keep_photo_edit(%L, %L)';
    v_said jsonb[];
BEGIN
    v_said := pg_temp.race(format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'main')),
                           format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'side')));
    PERFORM pg_temp.check((v_said[1] ->> 'fee_iqd')::integer = 0 AND (v_said[2] ->> 'fee_iqd')::integer = 100, 'race: one free place, the other photo pays');
    v_said := pg_temp.race(format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'again')),
                           format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'again')));
    PERFORM pg_temp.check((v_said[1] ->> 'fee_iqd')::integer = 100 AND v_said[2] = '{"ok": true, "fee_iqd": 0, "free_left": 0, "pack_left": 0, "drop": []}', 'race: a double tap pays once');
    PERFORM pg_temp.check(pg_temp.balance(v_a) = 800, 'race: two photos paid for, no more');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'z-ai-main z-ai-side z-ai-back', 'race: each photo once');

    -- The product page swaps this photo with the main one, strip row first (swap_product_main_photo).
    v_said := pg_temp.race('SELECT to_jsonb(id) FROM public.product_images WHERE image_url = ''z-ai-back'' FOR UPDATE',
                           format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'again')),
                           format('UPDATE public.products SET image_url = image_url WHERE id = %L', v_p));
    PERFORM pg_temp.check((v_said[2] ->> 'ok')::boolean, 'race: a tap and a swap never block each other');
    -- Taken off by hand at the moment it is tapped again: its file goes, so it stays off.
    v_said := pg_temp.race('DELETE FROM public.product_images WHERE image_url = ''z-ai-side'' RETURNING to_jsonb(id)',
                           format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'side')));
    PERFORM pg_temp.check(v_said[2] = pg_temp.no('gone') AND pg_temp.photos(v_p) = 'z-ai-main z-ai-back', 'race: a strip photo taken off by hand stays off');
    v_said := pg_temp.race(format('UPDATE public.products SET image_url = ''z-own'' WHERE id = %L RETURNING to_jsonb(id)', v_p),
                           format(v_keep, v_a, (SELECT id FROM race_case WHERE name = 'main')));
    PERFORM pg_temp.check(v_said[2] = pg_temp.no('gone') AND pg_temp.photos(v_p) = 'z-own z-ai-back', 'race: a main photo changed by hand stays off');
END $$;

DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 'q-main', ARRAY['q-side']);
BEGIN
    PERFORM pg_temp.made(v_a, v_p, 'q-main', 'q-ai1');
    PERFORM pg_temp.made(v_a, v_p, 'q-main', 'q-ai2');
    UPDATE race_case SET id = CASE name WHEN 'shop' THEN v_a ELSE v_p END WHERE name IN ('shop', 'product');
END $$;

DO $$
DECLARE
    v_a constant uuid := (SELECT id FROM race_case WHERE name = 'shop');
    v_p constant uuid := (SELECT id FROM race_case WHERE name = 'product');
    v_same constant uuid := gen_random_uuid();
    v_start constant text := 'SELECT public.start_photo_edit(%L, NULL, %L, %L, %L, ''white'')';
    v_said jsonb[];
BEGIN
    v_said := pg_temp.race(format(v_start, v_a, gen_random_uuid(), v_p, 'q-main'), format(v_start, v_a, gen_random_uuid(), v_p, 'q-main'));
    PERFORM pg_temp.check((v_said[1] ->> 'run')::boolean AND v_said[2] = pg_temp.no('tries'), 'race: the third try goes to one tap');
    v_said := pg_temp.race(format(v_start, v_a, v_same, v_p, 'q-side'), format(v_start, v_a, v_same, v_p, 'q-side'));
    PERFORM pg_temp.check((v_said[1] ->> 'run')::boolean AND v_said[2] = '{"ok": true, "run": false, "status": "working"}', 'race: the same tap twice runs once');
END $$;

-- Two shops at the day's last run.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_b constant uuid := pg_temp.shop();
    v_crowd constant uuid := pg_temp.shop();
BEGIN
    DELETE FROM public.product_photo_edits WHERE true;
    PERFORM pg_temp.earlier(v_crowd, 249, 'failed', now());
    DELETE FROM race_case WHERE true;
    INSERT INTO race_case VALUES ('a', v_a), ('b', v_b), ('pa', pg_temp.product(v_a, 'last')), ('pb', pg_temp.product(v_b, 'last'));
END $$;

DO $$
DECLARE
    v_start constant text := 'SELECT public.start_photo_edit(%L, NULL, gen_random_uuid(), %L, ''last'', ''white'')';
    v_said jsonb[];
BEGIN
    v_said := pg_temp.race(format(v_start, (SELECT id FROM race_case WHERE name = 'a'), (SELECT id FROM race_case WHERE name = 'pa')),
                           format(v_start, (SELECT id FROM race_case WHERE name = 'b'), (SELECT id FROM race_case WHERE name = 'pb')));
    PERFORM pg_temp.check((v_said[1] ->> 'run')::boolean AND v_said[2] = pg_temp.no('busy'), 'race: the day''s last run goes to one shop');
END $$;

-- Told once when everything asked for has ended ---------------------------------
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 't-main', ARRAY['t-side']);
    v_p2 constant uuid := pg_temp.product(v_a, 't-two');
    v_me constant uuid := gen_random_uuid();
    v_colleague constant uuid := gen_random_uuid();
    v_one constant uuid := gen_random_uuid();
    v_two constant uuid := gen_random_uuid();
    v_three constant uuid := gen_random_uuid();
    v_line public.notifications;
    v_said boolean[];
BEGIN
    DELETE FROM public.product_photo_edits WHERE true;
    INSERT INTO auth.users VALUES (v_me), (v_colleague);
    UPDATE public.products SET name = 'Envoy' WHERE id = v_p;
    INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, created_by) VALUES
        (v_one, v_a, v_p, 't-main', 't-main', 'studio', v_me), (v_two, v_a, v_p, 't-side', 't-side', 'studio', v_me);
    -- A colleague's own photo is not waited for.
    INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, created_by) VALUES (gen_random_uuid(), v_a, v_p2, 't-two', 't-two', 'studio', v_colleague);

    SET LOCAL ROLE service_role;
    PERFORM public.finish_photo_edit(v_one, 'ai-one', NULL);
    v_said[1] := public.tell_photos_ready(v_one);
    PERFORM public.finish_photo_edit(v_two, NULL, 'error');
    v_said[2] := public.tell_photos_ready(v_two);
    v_said[3] := public.tell_photos_ready(v_one);
    RESET ROLE;
    PERFORM pg_temp.check(NOT v_said[1], 'told: not while another is being made');
    PERFORM pg_temp.check(v_said[2], 'told: when the last one ends, a failed one too');
    PERFORM pg_temp.check(NOT v_said[3], 'told: once');
    SELECT * INTO STRICT v_line FROM public.notifications WHERE tenant_id = v_a;
    PERFORM pg_temp.check(v_line.recipient_id = v_me AND v_line.audience = 'user' AND v_line.entity_id = v_p AND v_line.entity_label = 'Envoy'
        AND v_line.payload = '{"photos": 1, "products": 1}', 'told: the one who asked, with the name of the product');

    INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, created_by, status, failure) VALUES
        (v_three, v_a, v_p, 't-main', 't-main', 'studio', v_me, 'failed', 'error');
    PERFORM pg_temp.check(NOT public.tell_photos_ready(v_three), 'told: nothing new came in, nothing is said');
    UPDATE public.product_photo_edits SET status = 'ready', result_url = 'ai-three', failure = NULL, finished_at = clock_timestamp() WHERE id = v_three;
    INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, created_by, status, result_url, finished_at)
        VALUES (gen_random_uuid(), v_a, v_p2, 't-two', 't-two', 'studio', v_me, 'ready', 'ai-four', clock_timestamp());
    PERFORM pg_temp.check(public.tell_photos_ready(v_three), 'told: again for the next ones');
    SELECT * INTO STRICT v_line FROM public.notifications WHERE tenant_id = v_a ORDER BY created_at DESC LIMIT 1;
    PERFORM pg_temp.check(v_line.entity_id IS NULL AND v_line.entity_label IS NULL AND v_line.payload = '{"photos": 2, "products": 2}', 'told: several products by their number');
    PERFORM pg_temp.check((SELECT count(*) FROM public.notifications WHERE tenant_id = v_a) = 2, 'told: two lines in all');
    PERFORM set_config('test.role', 'authenticated', true);
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.tell_photos_ready(%L)', v_one)) IS NOT NULL, 'told: only by the server');
    PERFORM set_config('test.role', '', true);
END $$;

-- A season's photo, and many at one go.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(10000);
    v_b constant uuid := pg_temp.shop();
    v_p constant uuid := pg_temp.product(v_a, 's-main', '{s-side}');
    v_p2 constant uuid := pg_temp.product(v_a, 's-two');
    v_today constant date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    v_clean uuid;
    v_one constant uuid := gen_random_uuid();
    v_two constant uuid := gen_random_uuid();
    v_eid constant uuid := gen_random_uuid();
    v_said jsonb;
    v_ended integer;
BEGIN
    v_clean := pg_temp.made(v_a, v_p, 's-main', 'ai-s-clean');
    PERFORM public.keep_photo_edit(v_a, v_clean);

    SET LOCAL ROLE service_role;
    v_said := public.start_photo_edits(v_a, NULL, jsonb_build_array(
        jsonb_build_object('id', v_one, 'product', v_p, 'photo', 'ai-s-clean'),
        jsonb_build_object('id', v_two, 'product', v_p2, 'photo', 's-gone')), 'sage', 'ramadan', v_today + 5);
    RESET ROLE;
    PERFORM pg_temp.check(v_said -> 0 ->> 'id' = v_one::text AND (v_said -> 0 ->> 'run')::boolean AND v_said -> 0 ->> 'source_url' = 's-main', 'many: the first runs, from its original');
    PERFORM pg_temp.check(v_said -> 1 ->> 'id' = v_two::text AND v_said -> 1 ->> 'why' = 'gone', 'many: one that cannot stops no other');
    PERFORM pg_temp.check((SELECT set_id = id AND NOT in_set AND background = 'sage' FROM public.product_photo_edits WHERE id = v_one), 'many: a look is a sitting of its own');

    PERFORM public.finish_photo_edit(v_one, 'ai-ramadan', NULL);
    PERFORM pg_temp.check((public.keep_photo_edit(v_a, v_one) ->> 'ok')::boolean, 'season: used');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'ai-ramadan s-side', 'season: it takes the main place, got ' || pg_temp.photos(v_p));
    PERFORM pg_temp.check(public.end_season_photos() = 0, 'season: it stays until its day');

    -- The next season over it: the photo behind both comes back.
    PERFORM public.start_photo_edit(v_a, NULL, v_eid, v_p, 'ai-ramadan', 'studio', 'eid', p_set => v_eid, p_season_ends => v_today + 9);
    PERFORM public.finish_photo_edit(v_eid, 'ai-eid', NULL);
    PERFORM public.keep_photo_edit(v_a, v_eid);
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'ai-eid s-side', 'season: the next one takes its place');
    UPDATE public.product_photo_edits SET season_ends = v_today WHERE id = v_eid;
    SET LOCAL ROLE service_role;
    v_ended := public.end_season_photos();
    RESET ROLE;
    PERFORM pg_temp.check(v_ended = 1 AND pg_temp.photos(v_p) = 'ai-s-clean s-side', 'season: over, the clean photo is back, got ' || pg_temp.photos(v_p));
    PERFORM pg_temp.check((SELECT status FROM public.product_photo_edits WHERE id = v_clean) = 'kept', 'season: and in use again');
    PERFORM pg_temp.check((SELECT status FROM public.product_photo_edits WHERE id = v_eid) = 'restored', 'season: the photo of the season is off');
    PERFORM pg_temp.check(public.end_season_photos() = 0, 'season: ends once');

    -- By hand, before its day. The photo was paid for already.
    PERFORM public.keep_photo_edit(v_a, v_eid);
    PERFORM pg_temp.check((public.restore_photo_edit(v_b, v_eid) ->> 'why') = 'gone', 'season: not by another shop');
    PERFORM pg_temp.check((public.restore_photo_edit(v_a, v_eid) ->> 'ok')::boolean AND (public.restore_photo_edit(v_a, v_eid) ->> 'ok')::boolean, 'season: taken down by hand, twice is once');

    -- The main photo was changed meanwhile: it is left alone.
    PERFORM public.keep_photo_edit(v_a, v_eid);
    UPDATE public.products SET image_url = 's-new' WHERE id = v_p;
    UPDATE public.product_images SET image_url = 's-side' WHERE product_id = v_p;
    UPDATE public.product_photo_edits SET season_ends = v_today WHERE id = v_eid;
    PERFORM public.end_season_photos();
    PERFORM pg_temp.check(pg_temp.photos(v_p) LIKE 's-new%' AND pg_temp.photos(v_p) NOT LIKE '%ai-eid%', 'season: a photo changed by hand stays, got ' || pg_temp.photos(v_p));

    PERFORM pg_temp.check(pg_temp.error_of(format('INSERT INTO public.product_photo_edits (id, tenant_id, product_id, source_url, replaces_url, background, season_ends) VALUES (gen_random_uuid(), %L, %L, %L, %L, %L, current_date)', v_a, v_p2, 's-two', 's-two', 'studio')) = '23514', 'season: never a clean photo');
    PERFORM set_config('test.role', 'authenticated', true);
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_photo_edits(%L, NULL, %L, %L, %L)', v_a, '[]', 'studio', 'clean')) IS NOT NULL, 'many: only by the server');
    PERFORM set_config('test.role', '', true);
    PERFORM pg_temp.check(NOT has_function_privilege('authenticated', 'public.end_season_photos()', 'EXECUTE')
        AND NOT has_function_privilege('service_role', 'public.end_season_photo(uuid)', 'EXECUTE'), 'season: ended by the server only');
    PERFORM pg_temp.check(NOT has_table_privilege('authenticated', 'public.photo_shop_looks', 'SELECT') AND has_table_privilege('service_role', 'public.photo_shop_looks', 'UPDATE'), 'the look of a shop goes through the server');
    INSERT INTO public.photo_shop_looks (tenant_id, background, place) VALUES (v_a, 'studio', 'auto') ON CONFLICT (tenant_id) DO UPDATE SET place = 'auto', words = NULL;
    PERFORM pg_temp.check((SELECT feel FROM public.photo_shop_looks WHERE tenant_id = v_a) = 'real', 'a shop''s photos look real until it asks for a photographer''s');
    PERFORM pg_temp.check(pg_temp.error_of(format('UPDATE public.photo_shop_looks SET feel = %L WHERE tenant_id = %L', 'loud', v_a)) = '23514', 'the look of a shop: only the two ways we have');
END $$;

-- A whole shop in one go: the wallet that can pay opens one photo for each product.
DO $$
DECLARE
    v_poor constant uuid := pg_temp.shop(50);
    v_rich constant uuid := pg_temp.shop(1800);
    v_shop uuid;
    v_said jsonb;
    v_runs integer[] := '{}';
BEGIN
    FOREACH v_shop IN ARRAY ARRAY[v_poor, v_rich] LOOP
        PERFORM pg_temp.product(v_shop, 'w-' || v_shop || n) FROM generate_series(1, 40) n;
        SELECT public.start_photo_edits(v_shop, NULL, jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'product', p.id, 'photo', p.image_url)), 'studio', 'clean')
          INTO v_said FROM public.products p WHERE p.tenant_id = v_shop;
        v_runs := v_runs || (SELECT count(*)::integer FROM jsonb_array_elements(v_said) one WHERE (one ->> 'run')::boolean);
    END LOOP;
    PERFORM pg_temp.check(v_runs = '{15,33}', 'whole shop: 15 without money, 18 more with 1,800 IQD, got ' || v_runs::text);
END $$;

-- The picture of an offer.
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(1000);
    v_b constant uuid := pg_temp.shop(1000);
    v_p uuid[] := ARRAY[pg_temp.product(v_a, 'o-one'), pg_temp.product(v_a, 'o-two'), pg_temp.product(v_a, 'o-three')];
    v_other constant uuid := pg_temp.product(v_b, 'o-other');
    v_pair jsonb;
    v_id constant uuid := gen_random_uuid();
    v_id2 constant uuid := gen_random_uuid();
    v_set constant uuid := gen_random_uuid();
    v_said jsonb;
    v_live jsonb;
    v_offer jsonb;
BEGIN
    SELECT array_agg(x ORDER BY x) INTO v_p FROM unnest(v_p) x;
    PERFORM pg_temp.earlier(v_a, 5, 'kept', now() - interval '40 days');
    -- Named backwards: the order does not matter.
    SELECT jsonb_agg(jsonb_build_object('product', p.id, 'photo', p.image_url) ORDER BY p.id DESC) INTO v_pair FROM public.products p WHERE p.id = ANY (v_p[1:2]);

    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_offer_photo(%L, NULL, gen_random_uuid(), gen_random_uuid(), %L, %L)', v_a, v_pair - 0, 'studio')) = '22023', 'offer: one product is no offer');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.start_offer_photo(%L, NULL, gen_random_uuid(), gen_random_uuid(), %L, %L)', v_a, jsonb_build_array(v_pair -> 0, v_pair -> 0), 'studio')) = '22023', 'offer: nor the same one twice');
    PERFORM pg_temp.check(public.start_offer_photo(v_a, NULL, gen_random_uuid(), gen_random_uuid(), jsonb_build_array(v_pair -> 0, jsonb_build_object('product', v_other, 'photo', 'o-other')), 'studio') = pg_temp.no('gone'), 'offer: only of this shop''s products');
    PERFORM pg_temp.check(public.start_offer_photo(v_a, NULL, gen_random_uuid(), gen_random_uuid(), jsonb_set(v_pair, '{0,photo}', '"elsewhere"'), 'studio') = pg_temp.no('gone'), 'offer: only of photos on the products');

    v_said := public.start_offer_photo(v_a, NULL, v_id, v_set, v_pair, 'studio');
    PERFORM pg_temp.check((v_said ->> 'run')::boolean AND jsonb_array_length(v_said -> 'photos') = 2 AND v_said ->> 'product' = v_p[1]::text, 'offer: starts with both photos, said ' || v_said::text);
    PERFORM pg_temp.check((public.start_offer_photo(v_a, NULL, v_id, v_set, v_pair, 'studio') ->> 'run') = 'false', 'offer: the same tap runs once');
    PERFORM pg_temp.check(public.keep_offer_photo(v_a, v_id, NULL, 40000) = pg_temp.no('no_store'), 'offer: a shop with no store yet');
    UPDATE public.tenants SET store_config_v2 = '{"schema_version": 2, "pages": [1]}', store_config_v2_draft = '{"schema_version": 2, "commerce": {"x": 1, "bundles": null}}' WHERE id = v_a;
    PERFORM pg_temp.check(public.keep_offer_photo(v_a, v_id, NULL, 40000) = pg_temp.no('not_ready'), 'offer: not before it is made');
    PERFORM public.finish_photo_edit(v_id, 'ai-offer', NULL);
    PERFORM pg_temp.check(public.keep_photo_edits(v_a, ARRAY[v_id]) = pg_temp.no('gone'), 'offer: its picture is not put on a product');
    PERFORM pg_temp.check(public.keep_offer_photo(v_b, v_id, NULL, 40000) = pg_temp.no('gone'), 'offer: not by another shop');
    PERFORM pg_temp.check(public.keep_offer_photo(v_a, v_id, NULL, 50001) = pg_temp.no('offer_price') AND public.keep_offer_photo(v_a, v_id, NULL, NULL) = pg_temp.no('offer_price'), 'offer: together it costs no more than apart');
    PERFORM pg_temp.check(public.keep_offer_photo(v_a, v_id, 'b1', NULL) = pg_temp.no('offer_gone'), 'offer: the one it was made for is off');
    PERFORM pg_temp.check(pg_temp.balance(v_a) = 1000, 'offer: nothing was paid so far');

    v_said := public.keep_offer_photo(v_a, v_id, NULL, 42000);
    SELECT store_config_v2 INTO v_live FROM public.tenants WHERE id = v_a;
    v_offer := v_live #> '{commerce,bundles,0}';
    PERFORM pg_temp.check((v_said ->> 'ok')::boolean AND (v_said ->> 'fee_iqd')::integer = 250 AND pg_temp.balance(v_a) = 750, 'offer: 250 like any look, said ' || v_said::text);
    PERFORM pg_temp.check(v_offer ->> 'image_url' = 'ai-offer' AND v_offer ->> 'kind' = 'fixed' AND (v_offer ->> 'value')::integer = 8000 AND v_offer -> 'product_ids' = to_jsonb(v_p[1:2])
        AND v_live -> 'pages' = '[1]', 'offer: made with its picture, got ' || v_live::text);
    PERFORM pg_temp.check((SELECT store_config_v2_draft #> '{commerce,bundles,0}' = v_offer AND store_config_v2_draft #>> '{commerce,x}' = '1' FROM public.tenants WHERE id = v_a), 'offer: in the draft too');
    PERFORM pg_temp.check(pg_temp.photos(v_p[1]) = (v_pair #>> '{1,photo}') AND NOT EXISTS (SELECT 1 FROM public.product_photo_changes WHERE product_id = ANY (v_p)), 'offer: no product has the picture');
    v_said := public.keep_offer_photo(v_a, v_id, NULL, 42000);
    PERFORM pg_temp.check((v_said ->> 'ok')::boolean AND jsonb_array_length(v_said -> 'bundles') = 1 AND pg_temp.balance(v_a) = 750, 'offer: the same tap makes and pays once');

    -- Another picture for the same offer; the merchant took it out of the draft meanwhile.
    UPDATE public.tenants SET store_config_v2_draft = jsonb_set(store_config_v2_draft, '{commerce,bundles}', '[{"id": "mine"}]') WHERE id = v_a;
    PERFORM public.start_offer_photo(v_a, NULL, v_id2, v_id2, v_pair, 'studio');
    PERFORM public.finish_photo_edit(v_id2, 'ai-offer-2', NULL);
    PERFORM public.keep_offer_photo(v_a, v_id2, v_offer ->> 'id', NULL);
    PERFORM pg_temp.check((SELECT store_config_v2 #> '{commerce,bundles}' = jsonb_build_array(v_offer || '{"image_url": "ai-offer-2"}') AND store_config_v2_draft #> '{commerce,bundles}' = '[{"id": "mine"}]' FROM public.tenants WHERE id = v_a), 'offer: the new picture, and no offer back in the draft');
    v_said := public.clear_offer_photo(v_a, v_offer ->> 'id');
    PERFORM pg_temp.check(v_said -> 'bundles' = jsonb_build_array(v_offer - 'image_url'), 'offer: without its picture again, said ' || v_said::text);

    -- Tries are counted for each group of products, from the last one used.
    UPDATE public.product_photo_edits SET created_at = now() - interval '1 minute', kept_at = now() - interval '1 minute' WHERE id IN (v_id, v_id2);
    PERFORM public.start_offer_photo(v_a, NULL, gen_random_uuid(), v_set, v_pair, 'studio') FROM generate_series(1, 3);
    PERFORM pg_temp.check(public.start_offer_photo(v_a, NULL, gen_random_uuid(), v_set, v_pair, 'studio') = pg_temp.no('tries'), 'offer: three tries');
    SELECT jsonb_agg(jsonb_build_object('product', p.id, 'photo', p.image_url)) INTO v_pair FROM public.products p WHERE p.id = ANY (v_p);
    PERFORM pg_temp.check((public.start_offer_photo(v_a, NULL, gen_random_uuid(), gen_random_uuid(), v_pair, 'studio') ->> 'run')::boolean, 'offer: other products have their own tries');
END $$;

-- Did the new photo sell more?
CREATE FUNCTION pg_temp.visitors(p_product uuid, p_name text, p_seen integer, p_bought integer, p_at timestamptz) RETURNS void LANGUAGE sql AS $$
    INSERT INTO public.storefront_events (tenant_id, visitor_key, event_type, product_id, created_at)
    SELECT p.tenant_id, p_name || n, e.type, p.id, p_at
      FROM public.products p, generate_series(1, p_seen) n, (VALUES ('view_product', 1), ('view_product', 1), ('purchase', 2)) AS e(type, part)
     WHERE p.id = p_product AND (e.part = 1 OR n <= p_bought)
$$;
DO $$
DECLARE
    v_a constant uuid := pg_temp.shop(5000);
    v_b constant uuid := pg_temp.shop(0);
    v_p constant uuid := pg_temp.product(v_a, 'c-mine');
    v_p2 constant uuid := pg_temp.product(v_a, 'c-two');
    v_edit uuid;
    v_edit2 uuid;
    v_one jsonb;
    v_id uuid;
    v_old integer;
    v_new integer;
BEGIN
    PERFORM public.keep_photo_edit(v_a, pg_temp.made(v_a, v_p2, 'c-two', 'ai-c-two'));
    v_edit := pg_temp.made(v_a, v_p, 'c-mine', 'ai-c');
    PERFORM pg_temp.visitors(v_p, 'before', 200, 4, now() - interval '5 days');
    PERFORM pg_temp.visitors(v_p, 'long ago', 50, 50, now() - interval '40 days');
    PERFORM public.keep_photo_edit(v_a, v_edit);
    PERFORM public.keep_photo_edit(v_a, v_edit);
    PERFORM pg_temp.visitors(v_p, 'after', 300, 15, now() + interval '1 day');
    -- A purchase of someone who never saw the page counts for nobody.
    INSERT INTO public.storefront_events (tenant_id, visitor_key, event_type, product_id, created_at) VALUES (v_a, 'by phone', 'purchase', v_p, now() + interval '1 day');
    SELECT one INTO v_one FROM jsonb_array_elements(public.photo_results(v_a)) one WHERE one ->> 'product_id' = v_p::text;
    PERFORM pg_temp.check(jsonb_array_length(public.photo_results(v_a)) = 2 AND public.photo_results(v_b) = '[]', 'results: one for each changed photo, none for another shop');
    PERFORM pg_temp.check(v_one ->> 'old_url' = 'c-mine' AND v_one ->> 'new_url' = 'ai-c' AND v_one -> 'before' = '{"seen": 200, "bought": 4}' AND v_one -> 'after' = '{"seen": 300, "bought": 15}', 'results: before and after, got ' || v_one::text);

    -- Another new photo the next day: compared with the merchant's own all the same.
    v_edit2 := pg_temp.made(v_a, v_p, 'ai-c', 'ai-c2');
    PERFORM public.keep_photo_edit(v_a, v_edit2);
    SELECT one INTO v_one FROM jsonb_array_elements(public.photo_results(v_a)) one WHERE one ->> 'product_id' = v_p::text;
    PERFORM pg_temp.check(v_one ->> 'old_url' = 'c-mine' AND v_one ->> 'new_url' = 'ai-c2' AND v_one #>> '{before,seen}' = '200', 'results: a second try keeps what it is compared with, got ' || v_one::text);
    v_id := (v_one ->> 'id')::uuid;

    -- The fair test.
    PERFORM pg_temp.check(public.decide_photo_change(v_b, v_id, 'test') = pg_temp.no('gone'), 'test: not by another shop');
    PERFORM pg_temp.check(pg_temp.error_of(format('SELECT public.decide_photo_change(%L, %L, %L)', v_a, v_id, 'win')) = '22023', 'test: no other choices');
    PERFORM public.decide_photo_change(v_a, v_id, 'test');
    PERFORM pg_temp.check((SELECT count(*) FROM generate_series(1, 2000) n WHERE public.photo_test_shows_old(v_id, 'v' || n)) BETWEEN 900 AND 1100, 'test: half and half');
    -- The store's copy of the rule is held to the same answers (apps/storefront/lib/photo-tests.test.ts).
    PERFORM pg_temp.check((SELECT string_agg(public.photo_test_shows_old('6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d', v)::integer::text, '' ORDER BY n)
                             FROM unnest(ARRAY['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) WITH ORDINALITY AS x(v, n)) = '01100010', 'test: who sees which');
    DELETE FROM public.storefront_events;
    UPDATE public.product_photo_changes SET test_started_at = now() - interval '4 days', started_at = now() - interval '5 days', before_ends_at = now() - interval '5 days' WHERE id = v_id;
    -- Everyone who sees the old photo buys, and one in ten of the others.
    INSERT INTO public.storefront_events (tenant_id, visitor_key, event_type, product_id, created_at)
    SELECT v_a, 'v' || n, t, v_p, now() - interval '1 day' FROM generate_series(1, 100) n, unnest(ARRAY['view_product', 'purchase']) t
     WHERE t = 'view_product' OR public.photo_test_shows_old(v_id, 'v' || n) OR n % 10 = 0;
    SELECT one INTO v_one FROM jsonb_array_elements(public.photo_results(v_a)) one WHERE one ->> 'id' = v_id::text;
    v_old := (v_one #>> '{test_old,bought}')::integer;
    v_new := (v_one #>> '{test_new,bought}')::integer;
    PERFORM pg_temp.check((v_one #>> '{test_old,seen}')::integer + (v_one #>> '{test_new,seen}')::integer = 100 AND v_old = (v_one #>> '{test_old,seen}')::integer AND v_new < 10
        AND v_one #>> '{after,seen}' = '0', 'test: its days count for the test alone, got ' || v_one::text);
    PERFORM pg_temp.check(public.finish_photo_tests() = 1 AND public.finish_photo_tests() = 0, 'test: ends once');
    PERFORM pg_temp.check(pg_temp.photos(v_p) = 'c-mine' AND (SELECT status FROM public.product_photo_edits WHERE id = v_edit2) = 'restored', 'test: the old photo sold more and is back');
    SELECT one INTO v_one FROM jsonb_array_elements(public.photo_results(v_a)) one WHERE one ->> 'product_id' = v_p::text;
    PERFORM pg_temp.check(v_one ->> 'winner' = 'old' AND v_one ->> 'in_use' = 'false' AND (SELECT count(*) FROM public.product_photo_changes WHERE product_id = v_p AND ended_at IS NULL) = 0, 'test: and said so, got ' || v_one::text);

    PERFORM pg_temp.check(public.photo_test_winner(now() - interval '2 days', 0, 90) IS NULL AND public.photo_test_winner(now() - interval '4 days', 1, 9) IS NULL
        AND public.photo_test_winner(now() - interval '4 days', 10, 12) IS NULL AND public.photo_test_winner(now() - interval '4 days', 5, 16) = 'new'
        AND public.photo_test_winner(now() - interval '22 days', 10, 12) = 'same', 'test: when it is over');

    -- By hand: test, stop, and back to the old photo.
    SELECT c.id INTO v_id FROM public.product_photo_changes c WHERE c.product_id = v_p2;
    PERFORM public.decide_photo_change(v_a, v_id, 'test');
    PERFORM public.decide_photo_change(v_a, v_id, 'stop');
    PERFORM pg_temp.check((SELECT test_ended_at IS NOT NULL AND winner IS NULL AND ended_at IS NULL FROM public.product_photo_changes WHERE id = v_id), 'test: stopped, the new photo stays');
    PERFORM pg_temp.check((public.decide_photo_change(v_a, v_id, 'back') ->> 'ok')::boolean AND (public.decide_photo_change(v_a, v_id, 'back') ->> 'ok')::boolean AND pg_temp.photos(v_p2) = 'c-two', 'back: twice is once');
    PERFORM pg_temp.check(public.decide_photo_change(v_a, v_id, 'test') = pg_temp.no('changed'), 'back: nothing left to test');
    UPDATE public.products SET image_url = 'c-by-hand' WHERE id = v_p2;
    PERFORM pg_temp.check(public.decide_photo_change(v_a, v_id, 'back') = pg_temp.no('changed'), 'back: a photo changed by hand stays');
    PERFORM pg_temp.check((SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.product_photo_changes'::regclass)
        AND NOT has_table_privilege('authenticated', 'public.product_photo_changes', 'SELECT') AND NOT has_table_privilege('anon', 'public.product_photo_changes', 'SELECT'), 'results: through the server only');
END $$;

SELECT 'PHOTO EDITS PASSED' AS status;
