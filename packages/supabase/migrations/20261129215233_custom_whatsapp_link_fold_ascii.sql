-- custom_whatsapp_template_problem, written again with ASCII escapes only.
--
-- 20261129213945 (custom WhatsApp take-down and link fold) went to the
-- database with most of its \u escapes already turned into the characters
-- themselves by the tool that sent it: invisible characters and direction
-- marks (U+202A to U+202E, U+2066 to U+2069) now sit raw in that file and in
-- the live function. Postgres reads the two the same, so nothing changed in
-- behaviour, but raw direction marks make the line display out of order to
-- whoever reads it next.
--
-- The body is that function's body with each \uXXXX written as \xXXXX,
-- the regular-expression escape for the same character, which the tool
-- leaves alone. No other line changes. Grants are stated again.

CREATE OR REPLACE FUNCTION public.custom_whatsapp_template_problem(_purpose text, _body text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _text text := btrim(coalesce(_body, ''), E' \t\r\n');
    _allowed text[] := ARRAY['customer_name', 'store_name', 'order_number', 'products',
                             'address', 'phone', 'total', 'store_whatsapp'];
    _key text;
    _folded text;
    -- Domain endings a spoken or spaced dot joins before (see below).
    _endings text := 'com|net|org|info|biz|io|co|me|ai|xyz|ly|gl|gg|cc|ws|tk|ml|ga|cf|gq|tv|ee|gy|gd|iq|sa|ae|kw|qa|bh|om|jo|lb|sy|eg|tr|ir|uk|de|fr|ru|su';
    -- Endings that are everyday words: joined only before "/" or the end.
    _word_endings text := 'app|site|link|page|dev|live|store|shop|online|be|at|to';
    _known text;
BEGIN
    IF _purpose = 'discount' THEN
        _allowed := _allowed || ARRAY['discount', 'discounted_price'];
    ELSIF _purpose NOT IN ('confirmation', 'reminder') THEN
        RETURN 'unknown_field';
    END IF;
    IF _text = '' THEN
        RETURN 'empty';
    END IF;
    IF char_length(_text) > 1024 THEN
        RETURN 'too_long';
    END IF;
    FOR _key IN SELECT m[1] FROM regexp_matches(_text, '\{([a-z_]+)\}', 'g') AS m LOOP
        IF NOT _key = ANY (_allowed) THEN
            RETURN 'unknown_field';
        END IF;
    END LOOP;
    IF regexp_replace(_text, '\{[a-z_]+\}', '', 'g') ~ '[{}]' THEN
        RETURN 'unknown_field';
    END IF;
    IF position('{store_name}' IN _text) = 0 THEN
        RETURN 'no_store_name';
    END IF;
    -- A link dressed up to slip past the check is still a link (B-07). The
    -- check reads a folded copy; the body is kept as written.
    -- packages/shared/src/whatsapp-custom-templates.ts folds the same way.
    --   1. NFKC: fullwidth letters and dots become plain.
    --   2. Invisible characters go (soft hyphen, joiners, direction marks,
    --      variation selector, next line).
    --   3. Look-alike dots (Arabic full stop and zero, middle dots, bullet and
    --      dot operators, ideographic dots) become ".".
    --   4. Cyrillic and Greek look-alike letters become Latin.
    --   5. The Arabic words for dot (نقطة, دوت) become "dot" and كوم "com".
    --   6. A bracketed dot ("(.)", "[dot]") closes up with the spaces round it.
    --   7. A spoken dot (" dot ", "-dot-") or a spaced dot (" .com", " . com")
    --      closes up before a domain ending, or before any word of two or more
    --      letters followed by "/" (a path makes it a link). Endings that are
    --      everyday words (shop, store, online, be, to ...) count only before
    --      "/" or the end of the text, and an ending followed by a letter, a
    --      digit or "-" is a word ("company", "co-ord"); so "polka dot dress",
    --      "IQD . Thanks", "S . M . L" and "IQD . To order" stay text.
    --   8. A dot then a space ("wa. me/", "example. com") closes up before an
    --      ending followed by "/" or the end of the text.
    -- Then a link start, a domain, or a field written as a domain
    -- ("{store_name}.com") is a link. Greek and Cyrillic letters count as
    -- letters, so a look-alike domain is caught too. A link written some
    -- other way still reaches staff review.
    _known := '((' || _endings || ')([^a-z0-9_-]|$)|(' || _word_endings || ')(/|$))';
    _folded := normalize(_text, NFKC);
    _folded := regexp_replace(_folded, '[\x0085\x00AD\x034F\x061C\x180E\x200B-\x200F\x202A-\x202E\x2060-\x2064\x2066-\x2069\xFE0F\xFEFF]', '', 'g');
    _folded := translate(_folded, U&'\00B7\0660\06D4\06F0\2027\2219\22C5\3002\30FB', '.........');
    _folded := translate(_folded,
        U&'\0430\0435\043E\0440\0441\0443\0445\0456\0458\0455\04BB\051B\051D\043A\0410\0412\0415\041A\041C\041D\041E\0420\0421\0422\0425\0423\0406\0408\0405\03B1\03BF\03BD\03C1\03C5\03B9\03BA\0391\0392\0395\0396\0397\0399\039A\039C\039D\039F\03A1\03A4\03A5\03A7',
        'aeopcyxijshqwkABEKMHOPCTXYIJSaovpuikABEZHIKMNOPTYX');
    _folded := regexp_replace(_folded, '(?<![\x0600-\x06FF])(نقطة|دوت)(?![\x0600-\x06FF])', 'dot', 'g');
    _folded := regexp_replace(_folded, '(?<![\x0600-\x06FF])كوم(?![\x0600-\x06FF])', 'com', 'g');
    _folded := regexp_replace(_folded, '\s*[(\[]\s*(\.|dot)\s*[)\]]\s*', '.', 'gi');
    _folded := regexp_replace(_folded, '([\s-]+dot[\s-]+|\s+\.\s*)(?=' || _known || '|[a-z]{2,}/)', '.', 'gi');
    _folded := regexp_replace(_folded, '\.\s+(?=(' || _endings || '|' || _word_endings || ')(/|$))', '.', 'gi');
    IF _folded ~* '(https?://|www\.)'
       OR _folded ~* '[a-z0-9_\x0370-\x03ff\x0400-\x04ff-]+\.[a-z\x0370-\x03ff\x0400-\x04ff]{2,}'
       OR _folded ~* ('\}\.' || _known) THEN
        RETURN 'link';
    END IF;
    IF _text ~ '^\{[a-z_]+\}' OR _text ~ '\{[a-z_]+\}$' THEN
        RETURN 'field_at_edge';
    END IF;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.custom_whatsapp_template_problem(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.custom_whatsapp_template_problem(text, text) TO authenticated, service_role;
