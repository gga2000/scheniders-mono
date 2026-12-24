-- Prime's fee on a returned parcel is the customer's (Ali, 24 Dec 2026): the
-- day's courier cost leaves it out, so the days still add up to the statement
-- (buildStatement, apps/platform). The fee is still reported
-- (failed.prime_returned_fee), only no profit takes it off. No row is changed.

DO $mig$
DECLARE
    v_def text := pg_get_functiondef('public.finance_summary_core(uuid,date,date)'::regprocedure);
    v_edits text[][] := ARRAY[
        ARRAY[$a$COALESCE(pf.fee, 0) + COALESCE(prt.fee, 0) - $a$, $b$COALESCE(pf.fee, 0) - $b$],
        ARRAY[$a$
              LEFT JOIN prime_returned prt ON prt.day = d.day$a$, $b$$b$]
    ];
    i integer;
BEGIN
    FOR i IN 1 .. array_length(v_edits, 1) LOOP
        IF array_length(string_to_array(v_def, v_edits[i][1]), 1) IS DISTINCT FROM 2 THEN
            RAISE EXCEPTION 'finance_summary_core: edit % does not match once', i;
        END IF;
        v_def := replace(v_def, v_edits[i][1], v_edits[i][2]);
    END LOOP;
    EXECUTE v_def;
END;
$mig$;
