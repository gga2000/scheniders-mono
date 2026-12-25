-- Behaviour test for saved filters (security audit round 4, H-08): the person
-- who saved one, or a member who may edit, changes and deletes it. A view-only
-- member keeps their own and cannot touch the team's.
\set ON_ERROR_STOP 1
SELECT set_config('test.member_of', '00000000-0000-4000-8000-0000000000a1', false);

DO $$
DECLARE
  t text; who text; may text; n int;
  shop uuid := '00000000-0000-4000-8000-0000000000a1';
  viewer text := '10000000-0000-4000-8000-000000000001'; editor text := '10000000-0000-4000-8000-000000000002';
BEGIN
  FOREACH t IN ARRAY ARRAY['filter_presets', 'customer_filter_presets'] LOOP
    who := CASE t WHEN 'filter_presets' THEN 'created_by' ELSE 'user_id' END;
    may := CASE t WHEN 'filter_presets' THEN 'orders.edit' ELSE 'customers.edit' END;
    -- One from before owners were kept.
    PERFORM set_config('test.uid', '', true);
    EXECUTE format('INSERT INTO public.%I (name, tenant_id) VALUES (''old'', %L)', t, shop);
    SET LOCAL ROLE authenticated;

    PERFORM set_config('test.uid', editor, true);
    EXECUTE format('INSERT INTO public.%I (name, tenant_id) VALUES (''team'', %L)', t, shop);
    PERFORM set_config('test.uid', viewer, true);
    PERFORM set_config('test.may', '', true);
    -- The name of the saver is not the browser's to choose.
    EXECUTE format('INSERT INTO public.%I (name, tenant_id, %I) VALUES (''mine'', %L, %L)', t, who, shop, editor);
    EXECUTE format('SELECT count(*) FROM public.%I WHERE name = ''mine'' AND %I = %L', t, who, viewer) INTO n;
    ASSERT n = 1, t || ': saved under the signed-in user';

    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    ASSERT n = 3, t || ': a viewer sees them all';
    EXECUTE format('UPDATE public.%I SET name = ''x''  WHERE name IN (''team'', ''old'')', t); GET DIAGNOSTICS n = ROW_COUNT;
    ASSERT n = 0, t || ': a viewer cannot change the team''s';
    EXECUTE format('DELETE FROM public.%I WHERE name IN (''team'', ''old'')', t); GET DIAGNOSTICS n = ROW_COUNT;
    ASSERT n = 0, t || ': a viewer cannot delete the team''s';
    EXECUTE format('DELETE FROM public.%I WHERE name = ''mine''', t); GET DIAGNOSTICS n = ROW_COUNT;
    ASSERT n = 1, t || ': a viewer deletes their own';

    -- Who may edit changes and deletes any, and changing one does not take it over.
    PERFORM set_config('test.may', may, true);
    EXECUTE format('UPDATE public.%I SET %I = %L WHERE name = ''team''', t, who, viewer);
    EXECUTE format('SELECT count(*) FROM public.%I WHERE name = ''team'' AND %I = %L', t, who, editor) INTO n;
    ASSERT n = 1, t || ': the owner stays';
    EXECUTE format('DELETE FROM public.%I', t); GET DIAGNOSTICS n = ROW_COUNT;
    ASSERT n = 2, t || ': an editor deletes any';
    RESET ROLE;
  END LOOP;
END $$;
SELECT 'saved-filters: all checks passed' AS result;
