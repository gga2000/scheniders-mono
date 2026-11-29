-- A merchant's internal note typed in «طلب جديد» (and the voice / screenshot
-- fill, MCP create_order and Telegram paths, which all go through
-- create_order_atomic) was silently dropped: the INSERT never listed
-- internal_notes, so the order was born without it. Editing the order later
-- saved fine, which hid the bug. Store it on create; blank stays NULL.

CREATE OR REPLACE FUNCTION pg_temp.patch_fn(_sig text, _edits text[][])
RETURNS void LANGUAGE plpgsql AS $patch$
DECLARE _def text; _i int; _n int;
BEGIN
  _def := pg_get_functiondef(_sig::regprocedure);
  FOR _i IN 1 .. array_length(_edits, 1) LOOP
    _n := (length(_def) - length(replace(_def, _edits[_i][1], ''))) / length(_edits[_i][1]);
    IF _n <> _edits[_i][3]::int THEN
      RAISE EXCEPTION 'patch %: anchor % found % times, expected %', _sig, _i, _n, _edits[_i][3];
    END IF;
    _def := replace(_def, _edits[_i][1], _edits[_i][2]);
  END LOOP;
  EXECUTE _def;
END;
$patch$;

SELECT pg_temp.patch_fn('public.create_order_atomic(jsonb,uuid)', ARRAY[
  ARRAY[E'created_via, prime_district\n  )',
        E'created_via, prime_district, internal_notes\n  )', '1'],
  ARRAY[E'_created_via, _prime_district\n  RETURNING',
        E'_created_via, _prime_district, NULLIF(btrim(_order_data->>''internal_notes''), '''')\n  RETURNING', '1']
]);
