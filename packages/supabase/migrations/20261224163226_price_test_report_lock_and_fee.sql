-- price_test_report keeps both changes of 24 Dec 2026. plan_tools_server_lock
-- gave it the plan check; delivered_count_and_price_test_fee, applied after it,
-- gave it the shop's real order fee from a body without that check.
DO $mig$
DECLARE
    def text := pg_get_functiondef('public.price_test_report(uuid)'::regprocedure);
    mark text := '    -- Fermi''s fee on a delivered order, on the plan the shop pays now.';
BEGIN
    IF (length(def) - length(replace(def, mark, ''))) / length(mark) <> 1 THEN
        RAISE EXCEPTION 'price_test_report: the place for the plan check was not found exactly once';
    END IF;
    IF position('require_plan_feature' IN def) = 0 THEN
        EXECUTE replace(def, mark,
            '    -- The tool is locked on the server too (plan_tools_server_lock).' || E'\n'
            || '    PERFORM public.require_plan_feature(t.tenant_id, ''price.tests'');' || E'\n\n' || mark);
    END IF;
END
$mig$;
