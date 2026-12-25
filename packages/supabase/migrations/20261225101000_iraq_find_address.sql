-- «اكتب عنوانك مثل ما تكوله للمندوب»: the store's order forms take the address
-- in one box and find the governorate and the place in our Iraq places list.
--
-- p_text is the part that says where (landmarks and house numbers left out),
-- p_street the street, which only helps when the quarter's name is in many
-- places. With the governorate known the answer is iraq_resolve_address's own:
-- the same ranking, nothing changed, except that a district the text names
-- outright is taken before a guess at a misspelled quarter. Without it, every
-- place and district in Iraq whose name is written in the text is returned
-- with the words it matched, and the caller (packages/shared/src/
-- address-text.ts) decides: one governorate, or ask the customer which.
--
-- Reads only the public places list. No shop, customer or order.
CREATE FUNCTION public.iraq_find_address(p_text text, p_street text DEFAULT '', p_governorate_code text DEFAULT NULL)
 RETURNS TABLE(governorate_code text, place text, district text, confidence text, in_street boolean, first_word integer, words integer, chars integer)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    -- An address line, not an essay: names are looked for in the first words.
    c_max_words constant integer := 16;
    -- How alike a misspelled name must be. One word: «الزعفرنية» is 0.54 of
    -- «الزعفرانية». In a longer name a shared «شارع» or «حي» already makes two
    -- streets half alike, so it must be closer.
    c_likeness_word constant real := 0.5;
    c_likeness_name constant real := 0.6;
    -- Common words that are also somebody's place name («المركز», «السوق»). On
    -- their own they name nothing; inside a longer name they still count.
    c_common constant text[] := ARRAY[
        'مركز', 'سوق', 'مدينه', 'مطار', 'محافظه', 'جامعه', 'دور', 'كورنيش', 'جديده', 'قديمه', 'بلديه', 'صناعي',
        'صناعيه', 'اسكان', 'سراي', 'اخري', 'شارع', 'منطقه', 'ناحيه', 'قضاء', 'قريه', 'محله', 'مجمع', 'داخل', 'خارج'];
    v_key    text;
    v_area   text[];
    v_street text[];
    v_toks   text[];
    v_n      integer;
    v_row    record;
BEGIN
    -- As iraq_resolve_address reads its text.
    v_key := coalesce(public.waseet_strip_article(public.waseet_search_key(
        translate(coalesce(p_text, ''), E'،؛؟«»٫٬٭', '         '))), '');
    v_area := (CASE WHEN v_key = '' THEN '{}'::text[] ELSE string_to_array(v_key, ' ') END)[1:c_max_words];
    v_n := cardinality(v_area);

    IF p_governorate_code IS NOT NULL THEN
        SELECT r.* INTO v_row FROM public.iraq_resolve_address(
            p_text, p_governorate_code, CASE WHEN v_n = 1 THEN c_likeness_word ELSE c_likeness_name END) r;
        IF v_row.confidence IS NULL OR v_row.confidence = 'fuzzy' THEN
            RETURN QUERY
            SELECT d.governorate_code, NULL::text, d.name_ar, 'district'::text, false, NULL::integer, NULL::integer, NULL::integer
              FROM generate_series(1, v_n) AS i, generate_series(i, least(v_n, i + 4)) AS j, public.iraq_districts d
             WHERE d.governorate_code = p_governorate_code
               AND d.kind <> 'area_cluster'
               -- «ابو الخصيب» is how people write «أبي الخصيب».
               AND regexp_replace(public.iraq_district_identity_key(d.name_ar), '^ابي ', 'ابو ')
                 = regexp_replace(array_to_string(v_area[i:j], ' '), '^ابي ', 'ابو ')
               AND char_length(array_to_string(v_area[i:j], ' ')) >= 3
             ORDER BY char_length(array_to_string(v_area[i:j], ' ')) DESC, d.id
             LIMIT 1;
            IF FOUND THEN RETURN; END IF;
        END IF;
        IF v_row.confidence IS NULL AND coalesce(p_street, '') <> '' THEN
            SELECT r.* INTO v_row FROM public.iraq_resolve_address(p_street, p_governorate_code) r;
        END IF;
        IF v_row.confidence IS NOT NULL THEN
            RETURN QUERY
            SELECT p_governorate_code,
                   -- Of the spellings that matched, the one written properly.
                   coalesce((SELECT a.alias_ar
                               FROM public.iraq_location_aliases a
                              WHERE a.location_id = v_row.location_id
                                AND v_row.confidence <> 'fuzzy'
                                AND a.alias_key = public.waseet_strip_article(public.waseet_search_key(v_row.matched_alias))
                              ORDER BY (a.alias_ar LIKE '%ة%') DESC, (a.alias_ar LIKE 'ال%') DESC, a.id
                              LIMIT 1), v_row.location_name),
                   v_row.district_name, v_row.confidence, false, NULL::integer, NULL::integer, NULL::integer;
        END IF;
        RETURN;
    END IF;

    v_key := coalesce(public.waseet_strip_article(public.waseet_search_key(
        translate(coalesce(p_street, ''), E'،؛؟«»٫٬٭', '         '))), '');
    v_street := (CASE WHEN v_key = '' THEN '{}'::text[] ELSE string_to_array(v_key, ' ') END)[1:c_max_words];
    v_toks := v_area || v_street;

    RETURN QUERY
    WITH phrase AS (
        -- A name is written in one of the two parts, never across them.
        SELECT array_to_string(v_toks[i:j], ' ') AS p, i, (j - i + 1) AS n, (i > v_n) AS street
          FROM generate_series(1, cardinality(v_toks)) AS i,
               generate_series(i, least(CASE WHEN i > v_n THEN cardinality(v_toks) ELSE v_n END, i + 4)) AS j
    ), wanted AS (
        SELECT * FROM phrase WHERE NOT (n = 1 AND (p = ANY (c_common) OR p ~ '^[0-9]+$'))
    ), hit AS (
        SELECT l.governorate_code AS gov, a.alias_ar AS place_name, d.name_ar AS district_name, 'contains' AS how,
               w.street, w.i, w.n, char_length(w.p) AS len, l.id
          FROM wanted w
          JOIN public.iraq_location_aliases a ON a.alias_key = w.p
          JOIN public.iraq_locations l ON l.id = a.location_id AND l.is_active
          LEFT JOIN public.iraq_districts d ON d.id = l.district_id
         WHERE char_length(w.p) >= 4
        UNION ALL
        SELECT d.governorate_code, NULL, d.name_ar, 'district', w.street, w.i, w.n, char_length(w.p), 0
          FROM wanted w
          JOIN public.iraq_districts d
            ON d.kind <> 'area_cluster'
           AND regexp_replace(public.iraq_district_identity_key(d.name_ar), '^ابي ', 'ابو ') = regexp_replace(w.p, '^ابي ', 'ابو ')
         WHERE char_length(w.p) >= 3
    )
    -- One answer for each governorate and name; a whole district before a quarter called the same.
    SELECT best.gov, best.place_name, best.district_name, best.how, best.street, best.i, best.n, best.len
      FROM (SELECT DISTINCT ON (h.gov, h.i, h.n) h.*
              FROM hit h
             ORDER BY h.gov, h.i, h.n, (h.how = 'district') DESC,
                      (h.place_name LIKE '%ة%') DESC, (h.place_name LIKE 'ال%') DESC, h.id) best
     ORDER BY best.len DESC, best.gov, best.i
     LIMIT 120;
    -- One misspelled word may still be a place; a common word, or more words with nothing right in them, is not.
    IF FOUND OR v_n <> 1 OR v_area[1] = ANY (c_common) THEN RETURN; END IF;

    -- Nothing by its right name: the closest spelling in each governorate.
    v_key := v_area[1];
    RETURN QUERY
    SELECT alike.gov, alike.place_name, alike.district_name, 'fuzzy'::text, false, 1, 1, round(alike.likeness * 100)::integer
      FROM (SELECT DISTINCT ON (l.governorate_code)
                   l.governorate_code AS gov, l.name_ar AS place_name, d.name_ar AS district_name,
                   extensions.similarity(a.alias_key, v_key) AS likeness
              FROM public.iraq_location_aliases a
              JOIN public.iraq_locations l ON l.id = a.location_id AND l.is_active
              LEFT JOIN public.iraq_districts d ON d.id = l.district_id
             WHERE a.alias_key OPERATOR(extensions.%) v_key
               AND extensions.similarity(a.alias_key, v_key) >= c_likeness_word
             ORDER BY l.governorate_code, extensions.similarity(a.alias_key, v_key) DESC, l.id) alike
     ORDER BY alike.likeness DESC, alike.gov
     LIMIT 5;
END;
$function$;

COMMENT ON FUNCTION public.iraq_find_address(text, text, text) IS
    'Free-text address -> places. With a governorate: at most one row, by iraq_resolve_address. Without: every place in Iraq the text names, longest first, with the words it matched.';

REVOKE ALL ON FUNCTION public.iraq_find_address(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.iraq_find_address(text, text, text) TO service_role;
