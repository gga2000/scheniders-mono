-- topup_transfer_no_clean, written again with ASCII escapes only.
--
-- 20261129230113 (money desk receipts and needs money) went to the database
-- with the \u escapes in this function's regular expression already turned
-- into the characters themselves by the tool that sent it: no-break and
-- zero-width spaces, direction marks (U+200E, U+200F, U+2066 to U+2069) and
-- the byte order mark now sit raw in that file and in the live function.
-- Postgres reads the two the same (checked on every character of the class,
-- and on characters just outside it), so nothing changed in behaviour, but
-- raw direction marks make the line display out of order to whoever reads
-- it next.
--
-- The body is that function's body with each \uXXXX written as \xXXXX, the
-- regular-expression escape for the same character, which the tool leaves
-- alone. No other line changes. Grants are stated again.

CREATE OR REPLACE FUNCTION public.topup_transfer_no_clean(_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT upper(regexp_replace(
               translate(coalesce(_raw, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
               '[\s\xa0\x61c\x2000-\x200f\x2028-\x202f\x205f\x2066-\x2069\x3000\xfeff.\-/_#]', '', 'g'));
$function$;

REVOKE ALL ON FUNCTION public.topup_transfer_no_clean(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_transfer_no_clean(text) TO service_role;
