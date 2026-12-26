-- Behaviour of iraq_find_address (20261226135000): every place of Iraq an
-- address names, when it does not say its governorate. A failed check raises,
-- and the suite fails.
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

-- One line for what came back: «BGD الكرادة 1+1».
CREATE FUNCTION public.said(p_text text, p_street text DEFAULT '') RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(concat_ws(' ', governorate_code, coalesce(place, '(' || district || ')'), nullif(confidence, 'contains'),
                                         CASE WHEN aside THEN 'aside' END, CASE WHEN common THEN 'common' END, first_word || '+' || words), ' | '
                               ORDER BY words DESC, first_word, governorate_code), 'nothing')
      FROM iraq_find_address(p_text, p_street) $$;

CREATE FUNCTION public.expect(p_what text, p_got text, p_want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION E'%\n  got  %\n  want %', p_what, p_got, p_want; END IF;
END $$;

INSERT INTO iraq_districts (governorate_code, name_ar, kind) VALUES
    ('BGD', 'الكرادة', 'municipality'), ('BGD', 'الأعظمية', 'qadha'), ('BAS', 'أبي الخصيب', 'qadha'), ('BAS', 'المعقل', 'area_cluster'),
    ('BAS', 'الزبير', 'qadha'), ('NAS', 'سوق الشيوخ', 'qadha'), ('MOS', 'الموصل', 'qadha'), ('KRB', 'الهندية', 'qadha');
SELECT place('BGD', 'الكرادة', 'كراده', 'الكرادة');
SELECT place('BGD', 'الكرادة', 'الزعفرانية');
SELECT place('BGD', 'الكرادة', 'عرصات الهندية');
SELECT place('BGD', 'الأعظمية', 'شارع فلسطين');
SELECT place('BGD', NULL, 'اليرموك');
SELECT place('BGD', NULL, 'حي اور');
SELECT place('MOS', 'الموصل', 'حي اليرموك');
SELECT place('MOS', 'الموصل', 'حي الزنجيلي');
SELECT place('MOS', 'الموصل', 'حي النجار');
SELECT place('KRB', NULL, 'حي الامل');
SELECT place('KRB', NULL, 'حي الصناعي');
SELECT place('DWN', NULL, 'قرية الامل الكبير');
SELECT place('AMA', NULL, 'شارع المدارس');
SELECT place('NJF', NULL, 'حي الفرات شارع المدارس');
SELECT place('BAS', 'الزبير', 'الزبير حي الشهداء');
SELECT place('BAS', 'المعقل', 'السوق');
SELECT place('BAS', 'أبي الخصيب', 'حمدان');
UPDATE iraq_locations SET is_active = false WHERE name_ar = 'حمدان';

BEGIN;
SET LOCAL ROLE service_role;

SELECT expect('a district', said('بيتنا الكراده'), 'BGD (الكرادة) district 2+1');
SELECT expect('«ابو» and «أبي» are one name', said('ابو الخصيب'), 'BAS (أبي الخصيب) district 1+2');
SELECT expect('ض and ظ sound alike', said('الاعضمية'), 'BGD (الأعظمية) district 1+1');
SELECT expect('a longer name, and the district inside it', said('عرصات الهندية'), 'BGD عرصات الهندية 1+2 | KRB (الهندية) district 2+1');

-- «حي اليرموك» and «اليرموك» are one name, whichever of the two the list has.
SELECT expect('with «حي»', said('حي اليرموك'), 'BGD اليرموك 2+1 | MOS حي اليرموك 2+1');
SELECT expect('without it', said('اليرموك'), 'BGD اليرموك 1+1 | MOS حي اليرموك 1+1');
SELECT expect('the quarter of a city', said('حي الشهداء'), 'BAS الزبير حي الشهداء 2+1');
SELECT expect('three letters after «حي»', said('حي اور قرب'), 'BGD حي اور 2+1');
SELECT expect('three letters alone', said('اور'), 'BGD حي اور common 1+1');
SELECT expect('three letters among others are not a name', said('بيتنا اور'), 'nothing');
SELECT expect('a common word names a quarter only after «حي»', said('حي الصناعي') || ' / ' || said('الصناعي'), 'KRB حي الصناعي 2+1 / nothing');

-- What one governorate has in our list, others may have in the street.
SELECT expect('a name nobody else uses', said('حي الزنجيلي'), 'MOS حي الزنجيلي 2+1');
SELECT expect('a common word', said('حي الأمل'), 'KRB حي الامل common 2+1');
SELECT expect('a word the list only knows as a quarter', said('النجار'), 'MOS حي النجار common 1+1');
SELECT expect('a street', said('شارع المدارس'), 'AMA شارع المدارس aside common 1+2');
SELECT expect('a street beside its quarter', said('الكرادة', 'شارع المدارس'), 'AMA شارع المدارس aside common 2+2 | BGD (الكرادة) district 1+1');
SELECT expect('the name of a street or a building', said('شارع اليرموك') || ' / ' || said('مجمع الكرادة'),
    'BGD اليرموك aside 2+1 | MOS حي اليرموك aside 2+1 / BGD (الكرادة) district aside 2+1');
SELECT expect('a person is not a place', said('بيت النجار') || said('ابو اليرموك'), 'nothingnothing');

SELECT expect('a name is never read across the two parts', said('شارع', 'فلسطين'), 'nothing');
SELECT expect('a common word alone names nothing', said('السوق'), 'nothing');
SELECT expect('a place that was switched off is not found', said('حمدان'), 'nothing');
SELECT expect('one word spelled wrong', said('الزعفرنية'), 'BGD الزعفرانية fuzzy 1+1');
SELECT expect('and after «حي»', said('حي الزعفرنية'), 'BGD الزعفرانية fuzzy 2+1');
SELECT expect('several words with nothing right in them', said('بيت ابو علي'), 'nothing');

-- Nothing typed, or only marks, is no question at all.
SELECT expect('nothing typed', said('') || said('، .') || said(NULL) || said(NULL, NULL), 'nothingnothingnothingnothing');

COMMIT;

DO $$
BEGIN
    IF has_function_privilege('anon', 'public.iraq_find_address(text,text)', 'EXECUTE')
        OR has_function_privilege('authenticated', 'public.iraq_find_address(text,text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'only the store server may look addresses up';
    END IF;
END $$;
