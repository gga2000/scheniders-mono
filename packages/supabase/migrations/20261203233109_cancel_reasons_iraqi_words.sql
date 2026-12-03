-- Cancel reasons in Iraqi dialect (Ali, 2026-12-03, cancel dialog redesign).
--
-- 1. shield.reason_category learns the new words. Shield scores a cancelled or
--    rejected order from its reason TEXT, so each new label must land in the
--    same category as the label it replaces:
--        ألغى العميل     -> الزبون لغى       changed_mind
--        لم يرد العميل   -> الزبون ما يرد     no_answer
--        معلومات خاطئة   -> معلومات غلط      wrong_info
--        منتج غير متوفر  -> المنتج مو متوفر   never counts
--        سعر غير مناسب   -> السعر ما عجبه    never counts (matches سعر already)
--        سبب آخر         -> سبب ثاني         never counts on a cancel (no pattern)
--    Only patterns are added; every label that matched before still matches the
--    same branch, so no stored Shield event changes category.
--
-- 2. Rows still carrying an untouched default cancel label are renamed, with the
--    old label kept in `aliases` so usage counts for old orders that stored only
--    the text keep adding up. Labels a shop typed itself are left alone.

CREATE OR REPLACE FUNCTION shield.reason_category(p_status text, p_reason text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN p_status = 'no_response' THEN 'no_answer'
        WHEN r ~ '(مكرر|duplicate|غير متوفر|مو متوفر|unavailable|منتج خاطئ|wrong product|سعر|price|خارج منطقة|outside|لم يتم توصيله|عطل)' THEN NULL
        WHEN r ~ '(رفض|refus)' THEN 'refused'
        WHEN r ~ '(مغلق|phone off|switched off)' THEN 'phone_off'
        WHEN r ~ '(لا يجاوب|لم يرد|لا يرد|ما يرد|ما رد|يجاوب|no answer|no reply|didn.t reply|did not reply)' THEN 'no_answer'
        WHEN r ~ '(الغى العميل|ألغى العميل|إلغاء العميل|الزبون لغى|لغى الزبون|customer cancel|changed mind|ملغي)' THEN 'changed_mind'
        WHEN r ~ '(معلومات خاطئة|عنوان خاطئ|رقم خاطئ|معلومات غلط|عنوان غلط|العنوان غلط|رقم غلط|الرقم غلط|wrong address|wrong info|wrong number)' THEN 'wrong_info'
        WHEN p_status = 'rejected' THEN 'refused_unspecified'
        WHEN r ~ '(غير متواجد|مسافر|تأجيل|لاحقا|postpon|not available)' THEN 'not_available'
        ELSE NULL
    END
    FROM (SELECT lower(COALESCE(p_reason, '')) AS r) x;
$function$;

WITH renames(old_label, new_label) AS (
    VALUES
        ('ألغى العميل', 'الزبون لغى'),
        ('لم يرد العميل', 'الزبون ما يرد'),
        ('منتج غير متوفر', 'المنتج مو متوفر'),
        ('معلومات خاطئة', 'معلومات غلط'),
        ('سعر غير مناسب', 'السعر ما عجبه'),
        ('سبب آخر', 'سبب ثاني')
)
UPDATE public.order_reasons r
   SET label_ar = n.new_label,
       aliases = CASE WHEN n.old_label = ANY (COALESCE(r.aliases, '{}'::text[]))
                      THEN r.aliases
                      ELSE array_append(COALESCE(r.aliases, '{}'::text[]), n.old_label) END
  FROM renames n
 WHERE r.kind = 'cancel'
   AND r.label_ar = n.old_label
   AND NOT EXISTS (
       SELECT 1 FROM public.order_reasons x
        WHERE x.tenant_id = r.tenant_id AND x.kind = 'cancel' AND x.label_ar = n.new_label
   );
