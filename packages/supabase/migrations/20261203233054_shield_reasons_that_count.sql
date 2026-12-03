-- Cancel / reject dialog (2026-12-03): tell staff, before they confirm, whether
-- the reason they picked costs the customer Shield Trust points.
--
-- shield.reason_category decides that from the reason text (duplicate, out of
-- stock, price, outside the delivery area... never count). The dialog asks this
-- function instead of copying the rules into the app, so the two can't drift.
--
-- Pure computation on the labels passed in: it reads no table, so it returns
-- nothing about any tenant. SECURITY DEFINER only because the shield schema is
-- not granted to app roles.

CREATE OR REPLACE FUNCTION public.shield_reasons_that_count(p_status text, p_labels text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
    SELECT COALESCE(array_agg(l ORDER BY l), '{}'::text[])
      FROM unnest(p_labels) AS l
     WHERE p_status IN ('cancelled', 'rejected')
       AND cardinality(p_labels) <= 200
       AND length(l) <= 200
       AND shield.reason_category(p_status, l) IS NOT NULL;
$$;

COMMENT ON FUNCTION public.shield_reasons_that_count(text, text[]) IS
    'Cancel/reject dialog: the labels (of those passed) that cost the customer Shield Trust points for that status. Reads no table.';

REVOKE ALL ON FUNCTION public.shield_reasons_that_count(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shield_reasons_that_count(text, text[]) TO authenticated;
