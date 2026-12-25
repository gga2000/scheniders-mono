-- «اكتب عنوانك مثل ما تكوله للمندوب»: the store's order forms take the address
-- in one box. When the text does not name the governorate, the places it names
-- are looked up in our Iraq places list.
--
-- p_text is the part that says where (landmarks and house numbers left out),
-- p_street the street. Every place and district in Iraq whose name is written
-- in the text is returned with the words it matched, and the caller
-- (packages/shared/src/address-text.ts) decides: one governorate, or ask the
-- customer which.
--
-- Reads only the public places list. No shop, customer or order. The merchant
-- app's iraq_resolve_address and its ranking are not touched.
CREATE FUNCTION public.iraq_find_address(p_text text, p_street text DEFAULT '')
 RETURNS TABLE(governorate_code text, place text, district text, confidence text, aside boolean, first_word integer, words integer, chars integer, common boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    -- An address line, not an essay: names are looked for in the first words.
    c_max_words constant integer := 16;
    -- How alike a misspelled name must be: «الزعفرنية» is 0.54 of «الزعفرانية».
    c_likeness constant real := 0.5;
    -- «حي اليرموك» and «اليرموك» are one name; the list writes either.
    c_quarter constant text := 'حي';
    -- Common words that are also somebody's place name («المركز», «السوق»). On
    -- their own they name nothing; after «حي» or inside a longer name they do.
    c_common constant text[] := ARRAY[
        'مركز', 'سوق', 'مدينه', 'مطار', 'محافظه', 'جامعه', 'دور', 'كورنيش', 'جديده', 'قديمه', 'بلديه', 'صناعه',
        'صناعي', 'صناعيه', 'اسكان', 'سراي', 'اخري', 'شارع', 'منطقه', 'ناحيه', 'قضاء', 'قريه', 'محله', 'مجمع',
        'داخل', 'خارج'];
    -- What follows one of these is the name of that thing: «مجمع الأطباء»,
    -- «شارع المنصور». It helps to choose between governorates, no more.
    c_things constant text[] := ARRAY[
        'شارع', 'مجمع', 'عماره', 'بنايه', 'محل', 'مطعم', 'صيدليه', 'عياده', 'مكتب', 'شركه', 'مخبز', 'فرن', 'اسواق', 'سوق',
        'معرض', 'مول', 'فندق', 'صالون', 'قاعه', 'جامع', 'مسجد', 'حسينيه', 'مدرسه', 'ثانويه', 'اعداديه', 'متوسطه', 'روضه',
        'كليه', 'معهد', 'مستشفي', 'مستوصف', 'كراج', 'ساحه', 'فلكه', 'تقاطع', 'جسر', 'نهر', 'سيطره', 'معمل', 'محطه',
        'ملعب', 'نادي'];
    -- And after one of these stands a person: «بيت أبو سعد».
    c_people constant text[] := ARRAY['بيت', 'دار', 'ابو', 'ام', 'ابن', 'سيد', 'شيخ', 'حاج'];
    -- A name that starts so is made of common words («شارع المدارس», «دور
    -- الضباط»): our list may know one of the many there are.
    c_kinds constant text[] := array_remove(c_things, 'جسر') || ARRAY['دور', 'مدينه', 'قريه'];
    v_key    text;
    v_area   text[];
    v_street text[];
    v_toks   text[];
    v_n      integer;
BEGIN
    -- Folded as the list's own keys are: one spelling, no «ال».
    v_key := coalesce(public.waseet_strip_article(public.waseet_search_key(
        translate(coalesce(p_text, ''), E'،؛؟«»٫٬٭', '         '))), '');
    v_area := (CASE WHEN v_key = '' THEN '{}'::text[] ELSE string_to_array(v_key, ' ') END)[1:c_max_words];
    v_n := cardinality(v_area);
    v_key := coalesce(public.waseet_strip_article(public.waseet_search_key(
        translate(coalesce(p_street, ''), E'،؛؟«»٫٬٭', '         '))), '');
    v_street := (CASE WHEN v_key = '' THEN '{}'::text[] ELSE string_to_array(v_key, ' ') END)[1:c_max_words];
    v_toks := v_area || v_street;

    RETURN QUERY
    WITH phrase AS (
        -- A name is written in one of the two parts, never across them.
        SELECT array_to_string(v_toks[i:j], ' ') AS p, i, (j - i + 1) AS n, (i > v_n) AS street,
               coalesce(CASE WHEN i <> v_n + 1 THEN v_toks[i - 1] END, '') AS before
          FROM generate_series(1, cardinality(v_toks)) AS i,
               generate_series(i, least(CASE WHEN i > v_n THEN cardinality(v_toks) ELSE v_n END, i + 4)) AS j
         WHERE v_toks[i] <> c_quarter
    ), wanted AS (
        SELECT f.p, f.i, f.n, f.before = c_quarter AS after_quarter,
               f.street OR f.before = ANY (c_things) OR split_part(f.p, ' ', 1) = 'شارع' AS aside,
               f.n = 1 AND (f.p = ANY (c_common) OR f.p ~ '^[0-9]+$') AS says_little
          FROM phrase f
         WHERE f.before <> ALL (c_people)
    ), spelled AS (
        -- Most people hear ض and ظ as one: «الاعضمية».
        SELECT DISTINCT w.*, k.key
          FROM wanted w, unnest(ARRAY[w.p, translate(w.p, 'ض', 'ظ'), translate(w.p, 'ظ', 'ض')]) AS k(key)
         WHERE w.after_quarter OR NOT w.says_little
    ), named AS (
        SELECT s.*, a.id AS alias_id, a.location_id, a.alias_ar,
               -- The list has it as a name of its own, not as «حي» or «شارع» and a word.
               a.alias_key = s.key AND split_part(a.alias_key, ' ', 1) <> ALL (c_kinds) AS stands
          FROM spelled s
          JOIN public.iraq_location_aliases a
            ON a.alias_key = ANY (CASE WHEN s.says_little THEN ARRAY[c_quarter || ' ' || s.key] ELSE ARRAY[s.key, c_quarter || ' ' || s.key] END)
        UNION ALL
        -- «الزبير حي الشهداء»: the quarter of one of its cities.
        SELECT s.*, t.id, t.location_id, t.alias_ar, false
          FROM spelled s
          JOIN (SELECT a.id, a.location_id, a.alias_ar, substring(a.alias_key FROM '.* حي (.+)$') AS key
                  FROM public.iraq_location_aliases a
                 WHERE a.alias_key LIKE '% حي %') t ON t.key = s.key
    ), hit AS (
        SELECT l.governorate_code AS gov, h.alias_ar AS place_name, d.name_ar AS district_name, 'contains' AS how,
               h.p, h.aside, h.i, h.n, h.after_quarter, h.stands, h.alias_id
          FROM named h
          JOIN public.iraq_locations l ON l.id = h.location_id AND l.is_active
          LEFT JOIN public.iraq_districts d ON d.id = l.district_id
         -- Three letters are a name after «حي», or when they are all there is.
         WHERE char_length(h.p) >= 4 OR h.after_quarter OR cardinality(v_toks) = 1
        UNION ALL
        SELECT d.governorate_code, NULL, d.name_ar, 'district', s.p, s.aside, s.i, s.n, s.after_quarter, true, 0
          FROM spelled s
          JOIN public.iraq_districts d
            ON d.kind <> 'area_cluster'
           -- «ابو الخصيب» is how people write «أبي الخصيب».
           AND regexp_replace(public.iraq_district_identity_key(d.name_ar), '^ابي ', 'ابو ') = regexp_replace(s.key, '^ابي ', 'ابو ')
         WHERE char_length(s.p) >= 3 AND NOT s.says_little
    ), best AS (
        -- One answer for each governorate and name; a whole district before a quarter called the same.
        SELECT DISTINCT ON (h.gov, h.i, h.n) h.*
          FROM hit h
         ORDER BY h.gov, h.i, h.n, (h.how = 'district') DESC, h.stands DESC,
                  (h.place_name LIKE '%ة%') DESC, (h.place_name LIKE 'ال%') DESC, h.alias_id
    )
    SELECT b.gov, b.place_name, b.district_name, b.how, b.aside, b.i, b.n, char_length(b.p),
           -- Whether these are common words: «حي» is left out of «حي النجار», or
           -- other governorates have them in their names too. Then being in one
           -- governorate only says that our list knows one.
           NOT b.stands AND count(*) OVER (PARTITION BY b.i, b.n) = 1 AND (
               NOT b.after_quarter AND split_part(b.p, ' ', 1) <> ALL (c_kinds) OR EXISTS (
               SELECT 1
                 FROM public.iraq_location_aliases o
                 JOIN public.iraq_locations ol ON ol.id = o.location_id AND ol.is_active
                WHERE ol.governorate_code <> b.gov
                  AND strpos(' ' || o.alias_key || ' ',
                             ' ' || CASE WHEN b.n > 1 AND split_part(b.p, ' ', 1) = ANY (c_kinds) THEN substr(b.p, strpos(b.p, ' ') + 1) ELSE b.p END || ' ') > 0))
      FROM best b
     ORDER BY b.n DESC, char_length(b.p) DESC, b.gov, b.i
     LIMIT 120;
    -- One misspelled word may still be a place; a common word, or more words with nothing right in them, is not.
    v_area := array_remove(v_area, c_quarter);
    IF FOUND OR cardinality(v_area) <> 1 OR v_area[1] = ANY (c_common) THEN RETURN; END IF;

    -- Nothing by its right name: the closest spelling in each governorate.
    v_key := v_area[1];
    RETURN QUERY
    SELECT alike.gov, alike.place_name, alike.district_name, 'fuzzy'::text, false, v_n, 1, round(alike.likeness * 100)::integer, false
      FROM (SELECT DISTINCT ON (l.governorate_code)
                   l.governorate_code AS gov, l.name_ar AS place_name, d.name_ar AS district_name,
                   extensions.similarity(a.alias_key, v_key) AS likeness
              FROM public.iraq_location_aliases a
              JOIN public.iraq_locations l ON l.id = a.location_id AND l.is_active
              LEFT JOIN public.iraq_districts d ON d.id = l.district_id
             WHERE a.alias_key OPERATOR(extensions.%) v_key
               AND extensions.similarity(a.alias_key, v_key) >= c_likeness
             ORDER BY l.governorate_code, extensions.similarity(a.alias_key, v_key) DESC, l.id) alike
     ORDER BY alike.likeness DESC, alike.gov
     LIMIT 5;
END;
$function$;

COMMENT ON FUNCTION public.iraq_find_address(text, text) IS
    'Free-text address without a governorate -> every place in Iraq it names, longest first, with the words it matched.';

REVOKE ALL ON FUNCTION public.iraq_find_address(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.iraq_find_address(text, text) TO service_role;
