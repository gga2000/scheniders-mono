-- Behaviour test for the Iraqi cancel-reason words (cancel dialog redesign,
-- 2026-12-03), run against 20261203233109_cancel_reasons_iraqi_words.sql and
-- 20261203233054_shield_reasons_that_count.sql (see run.sh). Every check
-- raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- The rules under test:
-- 1. Each new label lands in the same Shield category as the label it
--    replaces, so renaming a reason never changes what a customer is charged.
-- 2. Every label the old rules knew still lands where it did. The old
--    shield.reason_category is kept below, verbatim, as the reference.
-- 3. Untouched default cancel rows are renamed with the old label kept as an
--    alias; typed labels, reject rows and a shop that already has the new word
--    are left alone.
-- 4. shield_reasons_that_count returns exactly the labels that count, only for
--    cancelled and rejected, and only app roles that sign in may call it.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- Reference: shield.reason_category as live before this change.
CREATE FUNCTION pg_temp.reason_category_ref(p_status text, p_reason text)
RETURNS text LANGUAGE sql IMMUTABLE AS $function$
    SELECT CASE
        WHEN p_status = 'no_response' THEN 'no_answer'
        WHEN r ~ '(مكرر|duplicate|غير متوفر|unavailable|منتج خاطئ|wrong product|سعر|price|خارج منطقة|outside|لم يتم توصيله|عطل)' THEN NULL
        WHEN r ~ '(رفض|refus)' THEN 'refused'
        WHEN r ~ '(مغلق|phone off|switched off)' THEN 'phone_off'
        WHEN r ~ '(لا يجاوب|لم يرد|لا يرد|يجاوب|no answer|no reply|didn.t reply|did not reply)' THEN 'no_answer'
        WHEN r ~ '(الغى العميل|ألغى العميل|إلغاء العميل|customer cancel|changed mind|ملغي)' THEN 'changed_mind'
        WHEN r ~ '(معلومات خاطئة|عنوان خاطئ|رقم خاطئ|wrong address|wrong info|wrong number)' THEN 'wrong_info'
        WHEN p_status = 'rejected' THEN 'refused_unspecified'
        WHEN r ~ '(غير متواجد|مسافر|تأجيل|لاحقا|postpon|not available)' THEN 'not_available'
        ELSE NULL
    END
    FROM (SELECT lower(COALESCE(p_reason, '')) AS r) x;
$function$;

-- 1. Old -> new keeps the category, for a cancel and for a reject.
SELECT pg_temp.check(
    shield.reason_category(s, n) IS NOT DISTINCT FROM pg_temp.reason_category_ref(s, o),
    format('%s: %s -> %s keeps its category', s, o, n))
  FROM (VALUES ('ألغى العميل', 'الزبون لغى'),
               ('لم يرد العميل', 'الزبون ما يرد'),
               ('منتج غير متوفر', 'المنتج مو متوفر'),
               ('معلومات خاطئة', 'معلومات غلط'),
               ('سعر غير مناسب', 'السعر ما عجبه'),
               ('سبب آخر', 'سبب ثاني')) AS p(o, n),
       (VALUES ('cancelled'), ('rejected')) AS st(s);

-- The categories themselves, spelled out for a cancel.
SELECT pg_temp.check(shield.reason_category('cancelled', 'الزبون لغى') = 'changed_mind', 'الزبون لغى = changed_mind');
SELECT pg_temp.check(shield.reason_category('cancelled', 'الزبون ما يرد') = 'no_answer', 'الزبون ما يرد = no_answer');
SELECT pg_temp.check(shield.reason_category('cancelled', 'معلومات غلط') = 'wrong_info', 'معلومات غلط = wrong_info');
SELECT pg_temp.check(shield.reason_category('cancelled', 'المنتج مو متوفر') IS NULL, 'المنتج مو متوفر never counts');
SELECT pg_temp.check(shield.reason_category('cancelled', 'السعر ما عجبه') IS NULL, 'السعر ما عجبه never counts');
SELECT pg_temp.check(shield.reason_category('cancelled', 'سبب ثاني') IS NULL, 'سبب ثاني never counts on a cancel');

-- 2. Every label the old rules saw lands where it did.
SELECT pg_temp.check(
    shield.reason_category(s, l) IS NOT DISTINCT FROM pg_temp.reason_category_ref(s, l),
    format('%s: %s unchanged', s, l))
  FROM (VALUES ('لم يرد العميل'), ('ألغى العميل'), ('الغى العميل'), ('إلغاء العميل'), ('خارج منطقة التوصيل'),
               ('منتج غير متوفر'), ('سعر غير مناسب'), ('طلب مكرر'), ('معلومات خاطئة'), ('سبب آخر'),
               ('لا يجاوب'), ('عنوان خاطئ'), ('رفض العميل'), ('لم يوافق على السعر'), ('طلب التأجيل'),
               ('غير متواجد'), ('الهاتف مغلق'), ('منتج خاطئ'), ('رقم خاطئ'), ('مسافر'), ('ملغي'),
               ('زبون مشبوه'), ('موقفين العمل'), ('Customer cancelled'), ('No answer'), ('Wrong address'),
               ('Phone off'), ('Duplicate order'), ('Price issue'), ('Outside delivery area'), (''), (NULL)) AS t(l),
       (VALUES ('cancelled'), ('rejected'), ('no_response')) AS st(s);

-- 3. The renames.
SELECT pg_temp.check(
    (SELECT count(*) FROM public.order_reasons
      WHERE tenant_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND kind = 'cancel') = 8
    AND (SELECT count(*) FROM public.order_reasons
          WHERE tenant_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND kind = 'cancel'
            AND label_ar IN ('الزبون لغى', 'الزبون ما يرد', 'السعر ما عجبه', 'المنتج مو متوفر',
                             'زبون مشبوه', 'سبب ثاني', 'طلب مكرر', 'معلومات غلط')) = 8,
    'shop A: default cancel labels renamed, typed ones kept');

SELECT pg_temp.check(
    (SELECT aliases FROM public.order_reasons
      WHERE tenant_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND label_ar = 'الزبون لغى') = ARRAY['ألغى العميل'],
    'old label kept as alias');
SELECT pg_temp.check(
    (SELECT aliases FROM public.order_reasons
      WHERE tenant_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND label_ar = 'الزبون ما يرد') = ARRAY['لم يرد', 'لم يرد العميل'],
    'existing aliases kept, old label appended');
SELECT pg_temp.check(
    (SELECT aliases FROM public.order_reasons
      WHERE tenant_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND label_ar = 'المنتج مو متوفر') = ARRAY['منتج غير متوفر'],
    'NULL aliases become the old label');
SELECT pg_temp.check(
    EXISTS (SELECT 1 FROM public.order_reasons
             WHERE tenant_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND kind = 'reject' AND label_ar = 'سبب آخر'),
    'reject reasons keep their words');
SELECT pg_temp.check(
    (SELECT count(*) FROM public.order_reasons
      WHERE tenant_id = 'bbbbbbbb-0000-4000-8000-000000000002' AND label_ar = 'الزبون لغى') = 1
    AND EXISTS (SELECT 1 FROM public.order_reasons
                 WHERE tenant_id = 'bbbbbbbb-0000-4000-8000-000000000002' AND label_ar = 'ألغى العميل'),
    'shop B already has the new word: no duplicate, old row untouched');

-- 4. shield_reasons_that_count.
SELECT pg_temp.check(
    public.shield_reasons_that_count('cancelled',
        ARRAY['الزبون لغى', 'الزبون ما يرد', 'معلومات غلط', 'المنتج مو متوفر', 'طلب مكرر', 'خارج منطقة التوصيل', 'سبب ثاني', 'زبون مشبوه'])
    = ARRAY['الزبون لغى', 'الزبون ما يرد', 'معلومات غلط'],
    'cancel: only the counting labels come back');
SELECT pg_temp.check(
    public.shield_reasons_that_count('rejected', ARRAY['سبب آخر', 'طلب مكرر']) = ARRAY['سبب آخر'],
    'reject: an unknown reason counts, a duplicate does not');
SELECT pg_temp.check(
    public.shield_reasons_that_count('delivered', ARRAY['الزبون لغى']) = '{}'::text[],
    'other statuses: nothing');
SELECT pg_temp.check(
    public.shield_reasons_that_count('cancelled', array_fill('الزبون لغى'::text, ARRAY[201])) = '{}'::text[],
    'more than 200 labels: refused');
SELECT pg_temp.check(public.shield_reasons_that_count('cancelled', '{}') = '{}'::text[], 'no labels: empty');

SELECT pg_temp.check(has_function_privilege('authenticated', 'public.shield_reasons_that_count(text, text[])', 'EXECUTE'),
    'signed-in users may call it');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.shield_reasons_that_count(text, text[])', 'EXECUTE'),
    'anon may not call it');
