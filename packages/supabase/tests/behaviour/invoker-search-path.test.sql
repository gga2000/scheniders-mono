-- =============================================================================
-- invoker-search-path: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (20261130031602_invoker_functions_fixed_search_path, R3-DB-04)
--   * each of the 14 invoker functions has search_path '' after the
--     migration, and nothing else in its settings;
--   * each gives the same answers as before: the plain functions for the
--     same inputs, the trigger functions on insert, update and delete;
--   * the same holds when the caller's own path is empty (a definer caller
--     with search_path '');
--   * a caller's path no longer decides which function a body calls: a
--     look-alike gen_random_uuid or regexp_replace placed ahead of
--     pg_catalog was used before and is not after;
--   * the migration run twice is the same.
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error that lists every
-- failed check.
-- =============================================================================

BEGIN;

SELECT set_config('tt.failures', '', true);

CREATE OR REPLACE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true);
    END IF;
END $$;

-- The triggers as live.
CREATE TRIGGER leads_before_upsert BEFORE INSERT OR UPDATE ON public.leads
    FOR EACH ROW EXECUTE FUNCTION public.leads_before_upsert();
CREATE TRIGGER leads_after_upsert AFTER INSERT OR UPDATE ON public.leads
    FOR EACH ROW EXECUTE FUNCTION public.leads_after_upsert();
CREATE TRIGGER orders_version BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.increment_order_version();
CREATE TRIGGER orders_completed_at BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.set_order_completed_at();
CREATE TRIGGER filter_presets_updated_at BEFORE UPDATE ON public.customer_filter_presets
    FOR EACH ROW EXECUTE FUNCTION public.update_filter_preset_timestamp();
CREATE TRIGGER order_reasons_updated_at BEFORE UPDATE ON public.order_reasons
    FOR EACH ROW EXECUTE FUNCTION public.tg_order_reasons_updated_at();
CREATE TRIGGER product_categories_primary AFTER INSERT OR UPDATE OR DELETE ON public.product_categories
    FOR EACH ROW EXECUTE FUNCTION public.sync_product_primary_category();

INSERT INTO public.industries (id, avg_order_value_iqd) VALUES ('10000000-0000-4000-8000-000000000001', 30000);

-- Every answer the 14 functions give, as one value. Run once with phase 1
-- and again with phase 2; the rows each run makes carry their phase.
CREATE OR REPLACE FUNCTION pg_temp.answers(_phase integer) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    _out jsonb := '{}'::jsonb;
    _id uuid;
    _lead public.leads;
    _order public.orders;
    _product uuid := ('20000000-0000-4000-8000-00000000000' || _phase)::uuid;
    _cat_a uuid := ('30000000-0000-4000-8000-0000000000a' || _phase)::uuid;
    _cat_b uuid := ('30000000-0000-4000-8000-0000000000b' || _phase)::uuid;
    _first uuid;
    _second uuid;
    _stamp timestamptz := pg_catalog.now() - interval '1 day';
BEGIN
    _id := public.uuid_generate_v4();
    _out := _out || jsonb_build_object('uuid_v4', pg_catalog.substring(_id::text, 15, 1) = '4'
                                                 AND _id <> '00000000-0000-4000-8000-000000000bad'::uuid);
    _out := _out || jsonb_build_object('normalize_phone', jsonb_build_array(
        public.normalize_phone('+964 770 123 4567'), public.normalize_phone('٠٧٧٠١٢٣٤٥٦٧'),
        public.normalize_phone('۰۷۷۰۱۲۳۴۵۶۷'), public.normalize_phone('07701234567'),
        public.normalize_phone(NULL), public.normalize_phone('')));
    _out := _out || jsonb_build_object('lead_tier', jsonb_build_array(
        public.compute_lead_tier(0), public.compute_lead_tier(10000), public.compute_lead_tier(50000),
        public.compute_lead_tier(150000), public.compute_lead_tier(400000)));
    _out := _out || jsonb_build_object('lead_predictions', jsonb_build_array(
        (SELECT to_jsonb(p) FROM public.compute_lead_predictions(50000, '10000000-0000-4000-8000-000000000001', 0) p),
        (SELECT to_jsonb(p) FROM public.compute_lead_predictions(50000, '10000000-0000-4000-8000-000000000009', 3) p),
        (SELECT to_jsonb(p) FROM public.compute_lead_predictions(0, NULL, 0) p)));
    _out := _out || jsonb_build_object('inv_phase', jsonb_build_array(
        public.inv_phase('confirmed'), public.inv_phase('delivered'), public.inv_phase('new'), public.inv_phase(NULL)));
    _out := _out || jsonb_build_object('actor_label', jsonb_build_array(
        public.order_source_actor_label('tiktok'), public.order_source_actor_label(NULL),
        public.order_source_actor_label('some_new_source')));
    _out := _out || jsonb_build_object('items_cost', jsonb_build_array(
        public.order_items_total_cost('[{"quantity": 2}, {"quantity": "1.5"}]', ARRAY[1000, 2000]::numeric[]),
        public.order_items_total_cost('[{"quantity": 2}, {"quantity": 1}]', ARRAY[1000, NULL]::numeric[]),
        public.order_items_total_cost('{"quantity": 2}', ARRAY[1000]::numeric[]),
        public.order_items_total_cost('[{"quantity": "two"}]', ARRAY[1000]::numeric[])));

    -- leads: tier, predictions, phone and name on insert; the score is asked for once.
    INSERT INTO public.leads (merchant_name, follower_count, avg_view_count, industry_id, phone_numbers)
    VALUES ('Amal  Shop ' || _phase, 60000, 50000, '10000000-0000-4000-8000-000000000001',
            '[{"number": "+964 770 123 4567"}]')
    RETURNING * INTO _lead;
    _out := _out || jsonb_build_object('lead_insert', jsonb_build_array(
        _lead.tier, _lead.estimated_daily_orders, _lead.estimated_monthly_revenue, _lead.normalized_phone,
        _lead.normalized_name = 'amalshop' || _phase, _lead.updated_at = pg_catalog.now(),
        (SELECT count(*) FROM public.lead_score_calls c WHERE c.lead_id = _lead.id)));
    UPDATE public.leads SET follower_count = 400000, avg_order_count = 7 WHERE id = _lead.id RETURNING * INTO _lead;
    _out := _out || jsonb_build_object('lead_update', jsonb_build_array(
        _lead.tier, _lead.estimated_daily_orders, _lead.estimated_monthly_revenue,
        (SELECT count(*) FROM public.lead_score_calls c WHERE c.lead_id = _lead.id)));

    -- orders: version up by one per update; completed_at set and cleared.
    INSERT INTO public.orders (status) VALUES ('new') RETURNING * INTO _order;
    UPDATE public.orders SET status = 'completed' WHERE id = _order.id RETURNING * INTO _order;
    _out := _out || jsonb_build_object('order_completed', jsonb_build_array(_order.version, _order.completed_at = pg_catalog.now()));
    UPDATE public.orders SET status = 'returned' WHERE id = _order.id RETURNING * INTO _order;
    _out := _out || jsonb_build_object('order_reopened', jsonb_build_array(_order.version, _order.completed_at IS NULL));

    -- updated_at stamps.
    INSERT INTO public.customer_filter_presets (name, updated_at) VALUES ('p', _stamp) RETURNING id INTO _id;
    UPDATE public.customer_filter_presets SET name = 'q' WHERE id = _id;
    _out := _out || jsonb_build_object('preset_stamp', (SELECT updated_at = pg_catalog.now() FROM public.customer_filter_presets WHERE id = _id));
    INSERT INTO public.order_reasons (label, updated_at) VALUES ('r', _stamp) RETURNING id INTO _id;
    UPDATE public.order_reasons SET label = 's' WHERE id = _id;
    _out := _out || jsonb_build_object('reason_stamp', (SELECT updated_at = pg_catalog.now() FROM public.order_reasons WHERE id = _id));

    -- product categories: the primary one is the product's; a new primary
    -- clears the old; deleting the primary falls back to the first.
    INSERT INTO public.products (id) VALUES (_product);
    INSERT INTO public.product_categories (product_id, category_id, is_primary, created_at)
    VALUES (_product, _cat_a, true, _stamp) RETURNING id INTO _first;
    _out := _out || jsonb_build_object('category_first', (SELECT category_id = _cat_a FROM public.products WHERE id = _product));
    INSERT INTO public.product_categories (product_id, category_id, is_primary) VALUES (_product, _cat_b, true) RETURNING id INTO _second;
    _out := _out || jsonb_build_object('category_second', jsonb_build_array(
        (SELECT category_id = _cat_b FROM public.products WHERE id = _product),
        (SELECT NOT is_primary FROM public.product_categories WHERE id = _first)));
    DELETE FROM public.product_categories WHERE id = _second;
    _out := _out || jsonb_build_object('category_fallback', (SELECT category_id = _cat_a FROM public.products WHERE id = _product));

    RETURN _out;
END $$;

DO $t$
BEGIN
    PERFORM set_config('tt.before', pg_temp.answers(1)::text, true);
END
$t$;

-- Before: a caller's path decides which gen_random_uuid and regexp_replace
-- the bodies call.
SET LOCAL search_path = lookalike, pg_catalog, public;
SELECT pg_temp.check('before: the look-alike was not reachable (the test proves nothing)',
    public.uuid_generate_v4() = '00000000-0000-4000-8000-000000000bad'
    AND public.normalize_phone('0770') = 'hijacked');
RESET search_path;

\ir ../../migrations/20261130031602_invoker_functions_fixed_search_path.sql
-- A second run changes nothing.
\ir ../../migrations/20261130031602_invoker_functions_fixed_search_path.sql

DO $t$
DECLARE
    _fn text;
    _after jsonb;
BEGIN
    FOREACH _fn IN ARRAY ARRAY[
        'public.uuid_generate_v4()', 'public.update_filter_preset_timestamp()', 'public.increment_order_version()',
        'public.normalize_phone(text)', 'public.set_order_completed_at()', 'public.compute_lead_tier(integer)',
        'public.compute_lead_predictions(integer, uuid, integer)', 'public.leads_before_upsert()',
        'public.leads_after_upsert()', 'public.sync_product_primary_category()', 'public.inv_phase(text)',
        'public.tg_order_reasons_updated_at()', 'public.order_source_actor_label(text)',
        'public.order_items_total_cost(jsonb, numeric[])'] LOOP
        PERFORM pg_temp.check('path: ' || _fn || ' has no fixed empty path',
            (SELECT proconfig = ARRAY['search_path=""'] AND NOT prosecdef FROM pg_proc WHERE oid = _fn::regprocedure));
    END LOOP;

    _after := pg_temp.answers(2);
    PERFORM pg_temp.check('answers: changed: before ' || current_setting('tt.before') || ' after ' || _after::text,
        _after = current_setting('tt.before')::jsonb);
END
$t$;

-- A caller whose own path is empty gets the same answers.
SET LOCAL search_path = '';
DO $t$
DECLARE
    _after jsonb := pg_temp.answers(3);
BEGIN
    PERFORM pg_temp.check('answers: changed for a caller with an empty path: ' || _after::text,
        _after = current_setting('tt.before')::jsonb);
END
$t$;
RESET search_path;

-- After: the caller's path no longer reaches into the bodies.
SET LOCAL search_path = lookalike, pg_catalog, public;
SELECT pg_temp.check('after: uuid_generate_v4 still called the look-alike',
    public.uuid_generate_v4() <> '00000000-0000-4000-8000-000000000bad');
SELECT pg_temp.check('after: normalize_phone still called the look-alike', public.normalize_phone('0770') = '770');
RESET search_path;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
