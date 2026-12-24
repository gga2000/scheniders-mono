-- =============================================================================
-- fermi-helper: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after the fermi_helper migration)
--   * anon and authenticated can run neither function nor read either table;
--   * as the service role: a shop with no row, or switched off, is refused and
--     nothing is counted;
--   * the month's limit follows the plan the shop's tools follow: Start 30,
--     a trial 300, Business 1,000;
--   * the question after the last one is refused; a failed question gives its
--     place back; last month's questions and other shops' do not count;
--   * the platform's daily cap counts failed questions too, and pauses every shop.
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

DO $$
DECLARE
    _role text;
BEGIN
    FOREACH _role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        PERFORM pg_temp.check(_role || ' status', NOT has_function_privilege(_role, 'public.helper_status(uuid)', 'EXECUTE'));
        PERFORM pg_temp.check(_role || ' take', NOT has_function_privilege(_role, 'public.helper_take_question(uuid, uuid, integer)', 'EXECUTE'));
        PERFORM pg_temp.check(_role || ' settings', NOT has_table_privilege(_role, 'public.helper_settings', 'SELECT, INSERT, UPDATE, DELETE'));
        PERFORM pg_temp.check(_role || ' questions', NOT has_table_privilege(_role, 'public.helper_questions', 'SELECT, INSERT, UPDATE, DELETE'));
    END LOOP;
END $$;

SET LOCAL ROLE service_role;

DO $$
DECLARE
    start_shop uuid := '00000000-0000-4000-8000-0000000000a1';
    trial_shop uuid := '00000000-0000-4000-8000-0000000000a2';
    business_shop uuid := '00000000-0000-4000-8000-0000000000a3';
    person uuid := '00000000-0000-4000-8000-0000000000b1';
    taken jsonb;
BEGIN
    PERFORM pg_temp.check('no row is off', public.helper_status(start_shop) = '{"on": false, "used": 0, "limit": 30}');
    PERFORM pg_temp.check('no row is refused', public.helper_take_question(start_shop, person, 2000) = '{"ok": false, "reason": "off"}');
    INSERT INTO public.helper_settings (tenant_id, enabled) VALUES (start_shop, false), (trial_shop, true), (business_shop, true);
    PERFORM pg_temp.check('switched off is refused', public.helper_take_question(start_shop, person, 2000)->>'reason' = 'off');
    PERFORM pg_temp.check('a refusal counts nothing', NOT EXISTS (SELECT 1 FROM public.helper_questions));

    PERFORM pg_temp.check('trial limit', (public.helper_status(trial_shop)->>'limit')::integer = 300);
    PERFORM pg_temp.check('business limit', (public.helper_status(business_shop)->>'limit')::integer = 1000);

    UPDATE public.helper_settings SET enabled = true WHERE tenant_id = start_shop;
    INSERT INTO public.helper_questions (tenant_id, user_id, asked_at)
        SELECT start_shop, person, public.plan_month_start() - interval '1 minute' FROM generate_series(1, 5);
    INSERT INTO public.helper_questions (tenant_id, user_id) SELECT start_shop, person FROM generate_series(1, 29);

    taken := public.helper_take_question(start_shop, person, 2000);
    PERFORM pg_temp.check('the 30th is taken', (taken->>'ok')::boolean AND (taken->>'used')::integer = 30 AND (taken->>'limit')::integer = 30);
    PERFORM pg_temp.check('the 31st is refused', public.helper_take_question(start_shop, person, 2000)->>'reason' = 'limit');
    PERFORM pg_temp.check('another shop is not touched', public.helper_status(trial_shop) = '{"on": true, "used": 0, "limit": 300}');

    UPDATE public.helper_questions SET outcome = 'failed' WHERE id = (taken->>'id')::uuid;
    PERFORM pg_temp.check('a failed one is given back', (public.helper_status(start_shop)->>'used')::integer = 29);
    PERFORM pg_temp.check('and can be asked again', (public.helper_take_question(start_shop, person, 2000)->>'ok')::boolean);

    -- 31 this month: 29 asked, 1 failed, 1 asked again. The cap may also see last month's five on the 1st.
    PERFORM pg_temp.check('the platform cap pauses every shop', public.helper_take_question(trial_shop, person, 31)->>'reason' = 'paused');
    PERFORM pg_temp.check('and counts nothing', (public.helper_status(trial_shop)->>'used')::integer = 0);
END $$;

RESET ROLE;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;
SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
