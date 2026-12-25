-- Behaviour of iraq_find_address (20261225120000): the place an address names,
-- with its governorate given or not. A failed check raises, and the suite
-- fails.
CREATE FUNCTION public.place(p_gov text, p_district text, VARIADIC p_names text[]) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_id integer; v_name text;
BEGIN
    INSERT INTO iraq_locations (governorate_code, district_id, name_ar)
    VALUES (p_gov, (SELECT id FROM iraq_districts WHERE governorate_code = p_gov AND name_ar = p_district), p_names[1])
    RETURNING id INTO v_id;
    FOREACH v_name IN ARRAY p_names LOOP
        INSERT INTO iraq_location_aliases (location_id, alias_ar, alias_key)
        VALUES (v_id, v_name, waseet_strip_article(waseet_search_key(v_name)));
    END LOOP;
END $$;

-- One line for what came back: «BGD الكرادة contains 1+1».
CREATE FUNCTION public.said(p_text text, p_street text DEFAULT '', p_gov text DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(concat_ws(' ', governorate_code, coalesce(place, '(' || district || ')'), confidence,
                                         CASE WHEN in_street THEN 'street' END, first_word || '+' || words), ' | '
                               ORDER BY chars DESC NULLS LAST, governorate_code, first_word), 'nothing')
      FROM iraq_find_address(p_text, p_street, p_gov) $$;

CREATE FUNCTION public.expect(p_what text, p_got text, p_want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION E'%\n  got  %\n  want %', p_what, p_got, p_want; END IF;
END $$;

INSERT INTO iraq_districts (governorate_code, name_ar, kind) VALUES
    ('BGD', 'الكرادة', 'municipality'), ('BGD', 'الكاظمية', 'qadha'), ('BAS', 'أبي الخصيب', 'qadha'), ('BAS', 'المعقل', 'area_cluster'),
    ('NAS', 'سوق الشيوخ', 'qadha'), ('MOS', 'الموصل', 'qadha'), ('KRB', 'الهندية', 'qadha');
SELECT place('BGD', 'الكرادة', 'كراده', 'الكرادة');
SELECT place('BGD', 'الكرادة', 'الزعفرانية');
SELECT place('BGD', 'الكرادة', 'عرصات الهندية');
SELECT place('BGD', 'الكاظمية', 'شارع فلسطين');
SELECT place('MOS', 'الموصل', 'حي الكرامة');
SELECT place('NAS', NULL, 'حي الكرامة');
SELECT place('NAS', 'سوق الشيوخ', 'سوق الشيوخ الطار');
SELECT place('BAS', 'المعقل', 'السوق');
SELECT place('BAS', 'أبي الخصيب', 'حمدان');
UPDATE iraq_locations SET is_active = false WHERE name_ar = 'حمدان';

BEGIN;
SET LOCAL ROLE service_role;

-- The governorate is known: the resolver's own answer, in its best spelling.
SELECT expect('a quarter, spelled as people write it', said('الكراده', '', 'BGD'), 'BGD الكرادة exact');
SELECT expect('a quarter among other words', said('بيت ابو علي الكرادة', '', 'BGD'), 'BGD الكرادة contains');
SELECT expect('a quarter spelled wrong', said('الزعفرنية', '', 'BGD'), 'BGD الزعفرانية fuzzy');
SELECT expect('a district named outright beats a guess', said('سوق الشيوخ', '', 'NAS'), 'NAS (سوق الشيوخ) district');
SELECT expect('«ابو» and «أبي» are one name', said('ابو الخصيب', '', 'BAS'), 'BAS (أبي الخصيب) district');
SELECT expect('the street, when the rest says nothing', said('بيت ابو علي', 'شارع فلسطين', 'BGD'), 'BGD شارع فلسطين exact');
SELECT expect('a place of another governorate is not here', said('الكرادة', '', 'BAS'), 'nothing');

-- It is not: every place that carries the name, and where in the text it is.
SELECT expect('one governorate', said('قرب الجسر الكرادة'), 'BGD (الكرادة) district 3+1');
SELECT expect('two of them', said('حي الكرامة'), 'MOS حي الكرامة contains 1+2 | NAS حي الكرامة contains 1+2');
SELECT expect('both parts are read', said('حي الكرامة', 'شارع فلسطين'),
    'BGD شارع فلسطين contains street 3+2 | MOS حي الكرامة contains 1+2 | NAS حي الكرامة contains 1+2');
SELECT expect('a longer name, and the district inside it', said('عرصات الهندية'),
    'BGD عرصات الهندية contains 1+2 | KRB (الهندية) district 2+1');
SELECT expect('a name is never read across the two parts', said('شارع', 'فلسطين'), 'nothing');
SELECT expect('a common word alone names nothing', said('السوق'), 'nothing');
SELECT expect('a place that was switched off is not found', said('حمدان'), 'nothing');
SELECT expect('one word spelled wrong', said('الزعفرنية'), 'BGD الزعفرانية fuzzy 1+1');
SELECT expect('several words with nothing right in them', said('بيت ابو علي'), 'nothing');

-- Nothing typed, or only marks, is no question at all.
SELECT expect('nothing typed', said('', '', 'BGD') || said('، .') || said(NULL) || said(NULL, NULL, 'BGD'), 'nothingnothingnothingnothing');

COMMIT;

DO $$
BEGIN
    IF has_function_privilege('anon', 'public.iraq_find_address(text,text,text)', 'EXECUTE')
        OR has_function_privilege('authenticated', 'public.iraq_find_address(text,text,text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'only the store server may look addresses up';
    END IF;
END $$;
