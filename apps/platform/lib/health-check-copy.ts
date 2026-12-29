// =====================================================================
// Localized merchant copy for health checks (UX2-02)
// =====================================================================
// The rules engine in @scheniders/shared emits English tech-speak
// messages ("analytics pixel", "OG image", "meta title"). Every surface
// that shows a check to a merchant — the publish sheet, the Health
// screen, the launch checklist — resolves its copy here instead, in
// plain merchant language per locale. Unknown/new checks fall back to
// the engine's English message, so a missing entry degrades gracefully
// rather than hiding a check.
// =====================================================================

import type { EditorString } from "@/lib/editor-i18n";
import type { CheckReason, LocaleCode, RuleStatus } from "@scheniders/shared";

interface CheckWords {
    message: EditorString;
    fix?: EditorString;
}

export interface CheckCopy {
    message: EditorString;
    fix?: EditorString;
    /** The words for a check that warns where it can also fail, when the
     *  two mean different things: a policy page that is empty fails, one
     *  written from the shop's settings that nobody read yet warns. */
    warn?: CheckWords;
    /** The words for a case the engine names (CheckResult.reason), ahead of
     *  `warn`: a policy page with no section asks for the section first. */
    reasons?: Partial<Record<CheckReason, CheckWords>>;
}

/** A policy page with no section: the store shows the built policy, which
 *  the merchant reviews in the «Policy content» section the picker lists. */
const NO_POLICY_SECTION = {
    fix: { en: "Add policy section", ar: "ضيف قسم السياسة", ku: "بەشی سیاسەت زیاد بکە" },
} as const;

export const CHECK_COPY: Record<string, CheckCopy> = {
    /* ── Policies ─────────────────────────────────────────────────── */
    privacy_policy_has_content: {
        message: {
            en: "Privacy policy page is empty — ad platforms require it.",
            ar: "صفحة سياسة الخصوصية فاضية — منصات الإعلانات تطلبها.",
            ku: "پەڕەی سیاسەتی تایبەتمەندێتی بەتاڵە — پلاتفۆرمەکانی ڕیکلام پێویستیان پێیەتی.",
        },
        fix: { en: "Edit privacy policy", ar: "عدّل سياسة الخصوصية", ku: "سیاسەتی تایبەتمەندێتی دەستکاری بکە" },
        warn: {
            message: {
                en: "Privacy policy is written from your shop's settings, and you have not read it yet.",
                ar: "سياسة الخصوصية مكتوبة من إعدادات متجرك، وبعدك ما قريتها.",
                ku: "سیاسەتی تایبەتمەندێتی لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراوە و هێشتا نەتخوێندۆتەوە.",
            },
            fix: { en: "Review privacy policy", ar: "راجع سياسة الخصوصية", ku: "سیاسەتی تایبەتمەندێتی بپشکنە" },
        },
        reasons: {
            no_section: {
                message: {
                    en: "Privacy policy page has no «Policy content» section. Add it to read the policy written from your shop's settings and accept it.",
                    ar: "صفحة سياسة الخصوصية ما بيها قسم «محتوى السياسة». ضيفه حتى تقرا السياسة المكتوبة من إعدادات متجرك وتعتمدها.",
                    ku: "پەڕەی سیاسەتی تایبەتمەندێتی بەشی «Policy content»ی تێدا نییە. زیادی بکە تا ئەو سیاسەتەی لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراوە بخوێنیتەوە و پەسەندی بکەیت.",
                },
                ...NO_POLICY_SECTION,
            },
        },
    },
    shipping_policy_has_content: {
        message: {
            en: "Shipping policy page is empty — ad platforms require it.",
            ar: "صفحة سياسة التوصيل فاضية — منصات الإعلانات تطلبها.",
            ku: "پەڕەی سیاسەتی گەیاندن بەتاڵە — پلاتفۆرمەکانی ڕیکلام پێویستیان پێیەتی.",
        },
        fix: { en: "Edit shipping policy", ar: "عدّل سياسة التوصيل", ku: "سیاسەتی گەیاندن دەستکاری بکە" },
        warn: {
            message: {
                en: "Shipping policy is written from your shop's settings, and you have not read it yet.",
                ar: "سياسة التوصيل مكتوبة من إعدادات متجرك، وبعدك ما قريتها.",
                ku: "سیاسەتی گەیاندن لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراوە و هێشتا نەتخوێندۆتەوە.",
            },
            fix: { en: "Review shipping policy", ar: "راجع سياسة التوصيل", ku: "سیاسەتی گەیاندن بپشکنە" },
        },
        reasons: {
            no_section: {
                message: {
                    en: "Shipping policy page has no «Policy content» section. Add it to read the policy written from your shop's settings and accept it.",
                    ar: "صفحة سياسة التوصيل ما بيها قسم «محتوى السياسة». ضيفه حتى تقرا السياسة المكتوبة من إعدادات متجرك وتعتمدها.",
                    ku: "پەڕەی سیاسەتی گەیاندن بەشی «Policy content»ی تێدا نییە. زیادی بکە تا ئەو سیاسەتەی لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراوە بخوێنیتەوە و پەسەندی بکەیت.",
                },
                ...NO_POLICY_SECTION,
            },
        },
    },
    returns_policy_has_content: {
        message: {
            en: "Returns policy page is empty — ad platforms require it.",
            ar: "صفحة سياسة الإرجاع فاضية — منصات الإعلانات تطلبها.",
            ku: "پەڕەی سیاسەتی گەڕاندنەوە بەتاڵە — پلاتفۆرمەکانی ڕیکلام پێویستیان پێیەتی.",
        },
        fix: { en: "Edit returns policy", ar: "عدّل سياسة الإرجاع", ku: "سیاسەتی گەڕاندنەوە دەستکاری بکە" },
        warn: {
            message: {
                en: "Returns policy is written from your shop's settings, and you have not read it yet.",
                ar: "سياسة الإرجاع مكتوبة من إعدادات متجرك، وبعدك ما قريتها.",
                ku: "سیاسەتی گەڕاندنەوە لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراوە و هێشتا نەتخوێندۆتەوە.",
            },
            fix: { en: "Review returns policy", ar: "راجع سياسة الإرجاع", ku: "سیاسەتی گەڕاندنەوە بپشکنە" },
        },
        reasons: {
            no_section: {
                message: {
                    en: "Returns policy page has no «Policy content» section. Add it to read the policy written from your shop's settings and accept it.",
                    ar: "صفحة سياسة الإرجاع ما بيها قسم «محتوى السياسة». ضيفه حتى تقرا السياسة المكتوبة من إعدادات متجرك وتعتمدها.",
                    ku: "پەڕەی سیاسەتی گەڕاندنەوە بەشی «Policy content»ی تێدا نییە. زیادی بکە تا ئەو سیاسەتەی لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراوە بخوێنیتەوە و پەسەندی بکەیت.",
                },
                ...NO_POLICY_SECTION,
            },
        },
    },
    terms_has_content: {
        message: {
            en: "Terms & conditions page is empty — ad platforms require it.",
            ar: "صفحة الشروط والأحكام فاضية — منصات الإعلانات تطلبها.",
            ku: "پەڕەی مەرج و ڕێساکان بەتاڵە — پلاتفۆرمەکانی ڕیکلام پێویستیان پێیەتی.",
        },
        fix: { en: "Edit terms", ar: "عدّل الشروط", ku: "مەرجەکان دەستکاری بکە" },
        warn: {
            message: {
                en: "Terms & conditions are written from your shop's settings, and you have not read them yet.",
                ar: "الشروط والأحكام مكتوبة من إعدادات متجرك، وبعدك ما قريتها.",
                ku: "مەرج و ڕێساکان لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراون و هێشتا نەتخوێندوونەتەوە.",
            },
            fix: { en: "Review terms", ar: "راجع الشروط", ku: "مەرجەکان بپشکنە" },
        },
        reasons: {
            no_section: {
                message: {
                    en: "Terms & conditions page has no «Policy content» section. Add it to read the terms written from your shop's settings and accept them.",
                    ar: "صفحة الشروط والأحكام ما بيها قسم «محتوى السياسة». ضيفه حتى تقرا الشروط المكتوبة من إعدادات متجرك وتعتمدها.",
                    ku: "پەڕەی مەرج و ڕێساکان بەشی «Policy content»ی تێدا نییە. زیادی بکە تا ئەو مەرجانەی لە ڕێکخستنەکانی فرۆشگاکەتەوە نووسراون بخوێنیتەوە و پەسەندیان بکەیت.",
                },
                ...NO_POLICY_SECTION,
            },
        },
    },

    /* ── Ad compliance ────────────────────────────────────────────── */
    contact_phone_set: {
        message: {
            en: "No contact phone in the footer — customers and ad platforms look for one.",
            ar: "ماكو رقم موبايل بأسفل المتجر — الزباين ومنصات الإعلانات يدوّرون عليه.",
            ku: "ژمارەی تەلەفۆن لە خوارەوەی سایتەکە نییە — کڕیاران و پلاتفۆرمەکانی ڕیکلام بەدوایدا دەگەڕێن.",
        },
        fix: { en: "Add contact phone", ar: "ضيف رقم الموبايل", ku: "ژمارەی تەلەفۆن زیاد بکە" },
        reasons: {
            // The store has a phone; the footer's lockup has no phone line
            // (the default «Classic dark» one).
            not_in_footer: {
                message: {
                    en: "Your footer doesn't show your phone number — customers and ad platforms look for one. The «Light panel» and «Boutique» layouts show it.",
                    ar: "أسفل المتجر ما يطلّع رقم موبايلك — الزباين ومنصات الإعلانات يدوّرون عليه. تخطيط «لوحة فاتحة» و«بوتيك» يطلّعوه.",
                    ku: "خوارەوەی فرۆشگا ژمارەی تەلەفۆنەکەت پیشان نادات — کڕیاران و پلاتفۆرمەکانی ڕیکلام بەدوایدا دەگەڕێن. ڕووکاری «پانێڵی ڕووناک» و «بوتیک» پیشانی دەدەن.",
                },
                fix: { en: "Change footer layout", ar: "غيّر تخطيط أسفل المتجر", ku: "ڕووکاری خوارەوەی فرۆشگا بگۆڕە" },
            },
            // The store has a phone; its footer is hidden.
            footer_hidden: {
                message: {
                    en: "Your footer is hidden, so your phone number doesn't show — customers and ad platforms look for one.",
                    ar: "أسفل المتجر مخفي، فرقم موبايلك ما يطلع — الزباين ومنصات الإعلانات يدوّرون عليه.",
                    ku: "خوارەوەی فرۆشگا شاراوەیە، بۆیە ژمارەی تەلەفۆنەکەت دەرناکەوێت — کڕیاران و پلاتفۆرمەکانی ڕیکلام بەدوایدا دەگەڕێن.",
                },
                fix: { en: "Show footer", ar: "طلّع أسفل المتجر", ku: "خوارەوەی فرۆشگا پیشان بدە" },
            },
        },
    },
    whatsapp_number_set: {
        message: {
            en: "No WhatsApp number on your store yet — most Iraqi customers order through it.",
            ar: "ماكو رقم واتساب بمتجرك بعد — أغلب الزباين بالعراق يطلبون منه.",
            ku: "هێشتا ژمارەی واتساپ لە فرۆشگاکەت نییە — زۆربەی کڕیارانی عێراق لە ڕێگەیەوە داوا دەکەن.",
        },
        fix: { en: "Add WhatsApp number", ar: "ضيف رقم واتساب", ku: "ژمارەی واتساپ زیاد بکە" },
    },
    pixel_or_gtm_configured: {
        message: {
            en: "No ad tracking set up yet — Facebook/TikTok ads won't be measurable.",
            ar: "تتبّع الإعلانات بعده ما مظبوط — ما تكدر تقيس إعلانات فيسبوك/تيك توك. ما يأثر على شغل المتجر.",
            ku: "شوێنکەوتنی ڕیکلام هێشتا ڕێکنەخراوە — ناتوانیت ڕیکلامەکانی فەیسبووک/تیکتۆک بپێویت. کاریگەری لەسەر کارکردنی فرۆشگا نییە.",
        },
        fix: { en: "Set up tracking", ar: "ظبّط التتبّع", ku: "ڕێکخستنی شوێنکەوتن" },
    },
    og_image_set: {
        message: {
            en: "No share image yet — links to your store will look plain on WhatsApp and social.",
            ar: "ماكو صورة للمشاركة بعد — روابط متجرك راح تطلع بلا صورة لما تنشارك على واتساب ومواقع التواصل.",
            ku: "هێشتا وێنەی هاوبەشکردن نییە — بەستەرەکانی فرۆشگاکەت بە بێ وێنە دەردەکەون لە واتساپ و سۆشیال میدیا.",
        },
        fix: { en: "Add a share image", ar: "ضيف صورة المشاركة", ku: "وێنەی هاوبەشکردن زیاد بکە" },
    },

    /* ── SEO ──────────────────────────────────────────────────────── */
    home_meta_title: {
        message: {
            en: "Home page has no title for Google — search results will look broken.",
            ar: "الصفحة الرئيسية بلا عنوان لكوكل — نتائج البحث راح تطلع ناقصة.",
            ku: "پەڕەی سەرەکی ناونیشانی بۆ گووگڵ نییە — ئەنجامەکانی گەڕان ناتەواو دەردەکەون.",
        },
        fix: { en: "Set home title", ar: "ضيف عنوان الرئيسية", ku: "ناونیشانی سەرەکی دابنێ" },
    },
    home_meta_description: {
        message: {
            en: "Home page has no description for Google — it will invent one for you.",
            ar: "الصفحة الرئيسية بلا وصف لكوكل — راح يألّف واحد من عنده.",
            ku: "پەڕەی سەرەکی وەسفی بۆ گووگڵ نییە — خۆی یەکێک دادەهێنێت.",
        },
        fix: { en: "Set home description", ar: "ضيف وصف الرئيسية", ku: "وەسفی سەرەکی دابنێ" },
    },
    every_page_has_meta_title: {
        message: {
            en: "Some pages have no title for Google.",
            ar: "بعض الصفحات بلا عنوان لكوكل.",
            ku: "هەندێک پەڕە ناونیشانیان بۆ گووگڵ نییە.",
        },
        fix: { en: "Review page titles", ar: "راجع عناوين الصفحات", ku: "ناونیشانی پەڕەکان بپشکنە" },
    },
    important_pages_indexable: {
        message: {
            en: "An important page is hidden from Google (noindex).",
            ar: "صفحة مهمة مخفية عن كوكل.",
            ku: "پەڕەیەکی گرنگ لە گووگڵ شاراوەتەوە (noindex).",
        },
        fix: { en: "Review visibility", ar: "راجع الظهور", ku: "دەرکەوتن بپشکنە" },
    },
    images_have_alt_text: {
        message: {
            en: "Some images have no description — Google can't read pictures.",
            ar: "بعض الصور بلا وصف — كوكل ما يقرا الصور.",
            ku: "هەندێک وێنە وەسفیان نییە — گووگڵ ناتوانێت وێنە بخوێنێتەوە.",
        },
        fix: { en: "Add image descriptions", ar: "ضيف أوصاف الصور", ku: "وەسفی وێنەکان زیاد بکە" },
    },

    /* ── Identity / trust ─────────────────────────────────────────── */
    business_name_set: {
        message: {
            en: "Store name is empty — set it in Brand Kit.",
            ar: "اسم المتجر فاضي — ضيفه من هوية العلامة.",
            ku: "ناوی فرۆشگا بەتاڵە — لە کیتی برێند دایبنێ.",
        },
        fix: { en: "Set store name", ar: "ضيف اسم المتجر", ku: "ناوی فرۆشگا دابنێ" },
    },
    tagline_set: {
        message: {
            en: "No tagline yet — one line about what you sell builds trust.",
            ar: "ماكو عبارة تعريفية بعد — سطر واحد عن شتبيع يبني الثقة.",
            ku: "هێشتا دروشم نییە — یەک دێڕ دەربارەی ئەوەی دەیفرۆشیت متمانە دروست دەکات.",
        },
        fix: { en: "Add tagline", ar: "ضيف العبارة التعريفية", ku: "دروشم زیاد بکە" },
    },
    logo_uploaded: {
        message: {
            en: "No logo uploaded yet.",
            ar: "بعدك ما رفعت شعار.",
            ku: "هێشتا لۆگۆ بارنەکراوە.",
        },
        fix: { en: "Upload logo", ar: "ارفع الشعار", ku: "لۆگۆ باربکە" },
    },
    brand_colors_readable: {
        message: {
            en: "Some of your colors are too close to the page color, so text or buttons are hard to see. Check the contrast in Brand kit.",
            ar: "بعض ألوانك قريبة من لون الصفحة، والكتابة أو الأزرار ما تبيّن زين. راجع التباين بهوية العلامة.",
            ku: "هەندێک لە ڕەنگەکانت لە ڕەنگی پەڕە نزیکن، بۆیە نووسین یان دوگمەکان باش دیار نین. جیاوازی ڕەنگ لە ناسنامەی براند بپشکنە.",
        },
        fix: { en: "Adjust colors", ar: "عدّل الألوان", ku: "ڕەنگەکان ڕێک بخە" },
    },
    favicon_uploaded: {
        message: {
            en: "No favicon — the browser tab will show a generic icon.",
            ar: "ماكو أيقونة موقع — المتصفح راح يعرض أيقونة عامة بالتبويب.",
            ku: "فاڤیکۆن نییە — وێبگەڕ ئایکۆنێکی گشتی لە تابەکەدا پیشان دەدات.",
        },
        fix: { en: "Upload favicon", ar: "ارفع أيقونة الموقع", ku: "فاڤیکۆن باربکە" },
    },
    social_links_set: {
        message: {
            en: "No social links yet — customers check Instagram before buying.",
            ar: "ماكو روابط تواصل بعد — الزباين يشوفون إنستغرام قبل ما يشترون.",
            ku: "هێشتا بەستەری سۆشیال نییە — کڕیاران پێش کڕین ئینستاگرام دەپشکنن.",
        },
        fix: { en: "Add social links", ar: "ضيف روابط التواصل", ku: "بەستەرەکانی سۆشیال زیاد بکە" },
    },

    /* ── Content / conversion ─────────────────────────────────────── */
    home_has_content: {
        message: {
            en: "Your home page has no visible sections — visitors would see an empty store.",
            ar: "صفحتك الرئيسية ما بيها شي ظاهر — الزوار راح يشوفون متجر فاضي.",
            ku: "پەڕەی سەرەکیت هیچ بەشێکی دیاری نییە — سەردانیکەران فرۆشگایەکی بەتاڵ دەبینن.",
        },
        fix: { en: "Build home page", ar: "ابني الصفحة الرئيسية", ku: "پەڕەی سەرەکی دروست بکە" },
    },
    home_has_hero: {
        message: {
            en: "Home has no cover section — first impressions start there.",
            ar: "الرئيسية بلا غلاف — الانطباع الأول يبدي منه.",
            ku: "پەڕەی سەرەکی بەرگی نییە — یەکەم کاریگەری لەوێوە دەستپێدەکات.",
        },
        fix: { en: "Add a cover", ar: "ضيف غلاف", ku: "بەرگ زیاد بکە" },
    },
    home_has_trust_strip: {
        message: {
            en: "No trust strip on home (delivery, COD, returns badges).",
            ar: "ماكو شريط ثقة بالرئيسية (توصيل، دفع عند الاستلام، إرجاع).",
            ku: "شریتی متمانە لە سەرەکیدا نییە (گەیاندن، پارەدان لە کاتی وەرگرتن، گەڕاندنەوە).",
        },
        fix: { en: "Add trust strip", ar: "ضيف شريط الثقة", ku: "شریتی متمانە زیاد بکە" },
    },
    home_has_product_grid: {
        message: {
            en: "Home doesn't show any products yet.",
            ar: "الرئيسية بعدها ما تعرض أي منتجات.",
            ku: "پەڕەی سەرەکی هێشتا هیچ بەرهەمێک پیشان نادات.",
        },
        fix: { en: "Add product grid", ar: "ضيف شبكة منتجات", ku: "تۆڕی بەرهەم زیاد بکە" },
    },
    home_has_testimonials: {
        message: {
            en: "No customer reviews on home — social proof sells.",
            ar: "ماكو آراء زباين بالرئيسية — آراء الناس تبيع.",
            ku: "هیچ ڕای کڕیار لە سەرەکیدا نییە — ڕای خەڵک فرۆشتن زیاد دەکات.",
        },
        fix: { en: "Add reviews", ar: "ضيف الآراء", ku: "ڕاکان زیاد بکە" },
    },
    home_has_newsletter: {
        message: {
            en: "No newsletter signup on home — you're not collecting customer contacts.",
            ar: "ماكو اشتراك نشرة بالرئيسية — ما دا تجمع أرقام وإيميلات الزباين.",
            ku: "بەشداری نامەنووسی لە سەرەکیدا نییە — زانیاری پەیوەندی کڕیاران کۆناکەیتەوە.",
        },
        fix: { en: "Add newsletter", ar: "ضيف النشرة", ku: "نامەنووسی زیاد بکە" },
    },
    pdp_has_delivery_promise: {
        message: {
            en: "Product pages don't say when an order arrives — the #1 pre-purchase question in Iraq.",
            ar: "صفحات المنتج ما تبيّن إيمتى يوصل الطلب — أول سؤال قبل الشراء بالعراق.",
            ku: "پەڕەکانی بەرهەم نالێن داواکاری کەی دەگات — یەکەم پرسیاری پێش کڕین لە عێراق.",
        },
        // The fix opens Delivery fees, where the store's delivery time is set.
        fix: { en: "Set a delivery time", ar: "حدد وقت التوصيل", ku: "کاتی گەیاندن دیاری بکە" },
        reasons: {
            // A time is set, and no section of the product page states it.
            no_section: {
                message: {
                    en: "Your product page has no section that states the delivery time you set.",
                    ar: "صفحة المنتج ما بيها قسم يبيّن وقت التوصيل اللي حددته.",
                    ku: "پەڕەی بەرهەم هیچ بەشێکی نییە کە ئەو کاتی گەیاندنەی دیاریت کردووە پیشان بدات.",
                },
                fix: { en: "Add to Product page", ar: "ضيف لصفحة المنتج", ku: "بۆ پەڕەی بەرهەم زیادی بکە" },
            },
        },
    },
    cart_has_promo_or_upsell: {
        message: {
            en: "Cart page has no promo or upsell section.",
            ar: "صفحة السلة بلا عرض أو منتجات مقترحة.",
            ku: "پەڕەی سەبەتە بێ ئۆفەر یان بەرهەمی پێشنیارکراوە.",
        },
        fix: { en: "Add to cart page", ar: "ضيف لصفحة السلة", ku: "بۆ پەڕەی سەبەتە زیادی بکە" },
    },
    at_least_one_testimonial: {
        message: {
            en: "No customer reviews anywhere on the store yet.",
            ar: "ماكو آراء زباين بأي مكان بالمتجر بعد.",
            ku: "هێشتا هیچ ڕای کڕیار لە هیچ شوێنێکی فرۆشگادا نییە.",
        },
        fix: { en: "Add reviews", ar: "ضيف الآراء", ku: "ڕاکان زیاد بکە" },
    },
    contact_page_populated: {
        // A contact page with no sections shows the store's own questions,
        // so only one whose sections are all hidden is empty for shoppers.
        message: {
            en: "Every section on your contact page is hidden, so shoppers see an empty page.",
            ar: "كل أقسام صفحة التواصل مخفية، فالزبون يشوف صفحة فاضية.",
            ku: "هەموو بەشەکانی پەڕەی پەیوەندی شاردراونەتەوە، بۆیە کڕیار پەڕەیەکی بەتاڵ دەبینێت.",
        },
        fix: { en: "Edit contact page", ar: "عدّل صفحة التواصل", ku: "پەڕەی پەیوەندی دەستکاری بکە" },
        reasons: {
            // The store has a number; nothing on the contact page, its
            // header or its footer shows it.
            no_section: {
                message: {
                    en: "Your store has a number, but nothing on your contact page shows it, so shoppers can't reach you from there.",
                    ar: "عندك رقم، بس ماكو شي بصفحة التواصل يطلّعه، فالزبون ما يكدر يتواصل وياك منها.",
                    ku: "ژمارەت هەیە، بەڵام هیچ شتێک لە پەڕەی پەیوەندیدا پیشانی نادات، بۆیە کڕیار ناتوانێت لەوێوە پەیوەندیت پێوە بکات.",
                },
                fix: { en: "Add a contact card", ar: "ضيف بطاقة تواصل", ku: "کارتی پەیوەندی زیاد بکە" },
            },
            no_number: {
                message: {
                    en: "No WhatsApp or phone number shows on your store, so shoppers can't reach you from your contact page.",
                    ar: "ماكو رقم واتساب ولا موبايل يطلع بمتجرك، فالزبون ما يكدر يتواصل وياك من صفحة التواصل.",
                    ku: "هیچ ژمارەیەکی واتساپ یان تەلەفۆن لە فرۆشگاکەتدا دەرناکەوێت، بۆیە کڕیار ناتوانێت لە پەڕەی پەیوەندییەوە پەیوەندیت پێوە بکات.",
                },
                fix: { en: "Add your number", ar: "ضيف رقمك", ku: "ژمارەکەت زیاد بکە" },
            },
        },
    },
    at_least_one_image_per_hero: {
        message: {
            en: "A cover section has no image — it will show a colored background only.",
            ar: "واحد من أقسام الغلاف بلا صورة — راح يطلع بخلفية ملونة بس.",
            ku: "بەشێکی بەرگ وێنەی نییە — تەنها بە پاشبنەمای ڕەنگاوڕەنگ دەردەکەوێت.",
        },
        fix: { en: "Add cover image", ar: "ضيف صورة الغلاف", ku: "وێنەی بەرگ زیاد بکە" },
    },
    every_section_enabled_has_content: {
        message: {
            en: "An enabled section is empty — it renders as a blank block.",
            ar: "قسم شغّال بس فاضي — راح يطلع كمربع أبيض.",
            ku: "بەشێکی چالاک بەتاڵە — وەک بلۆکێکی سپی دەردەکەوێت.",
        },
        fix: { en: "Fill or hide it", ar: "عبّيه أو خفّيه", ku: "پڕی بکەوە یان بیشارەوە" },
    },
    starter_photos_swapped: {
        message: {
            en: "Your store still shows the template's starter photos. Put your own photos in so shoppers see your shop.",
            ar: "متجرك بعده بيه الصور الجاهزة مال القالب. حط صورك انت حتى الزبون يشوف محلك.",
            ku: "فرۆشگاکەت هێشتا وێنە ئامادەکانی قاڵبەکە پیشان دەدات. وێنەکانی خۆت دابنێ.",
        },
        fix: { en: "Swap photo", ar: "بدّل الصورة", ku: "وێنەکە بگۆڕە" },
    },
    no_lorem_ipsum: {
        message: {
            en: "Placeholder text is still visible somewhere on your store.",
            ar: "نص تجريبي بعده ظاهر بمكان ما بمتجرك.",
            ku: "دەقی تاقیکاری هێشتا لە شوێنێکی فرۆشگاکەت دیارە.",
        },
        fix: { en: "Replace placeholder", ar: "بدّل النص التجريبي", ku: "دەقی تاقیکاری بگۆڕە" },
    },
    home_section_count_reasonable: {
        message: {
            en: "Home has a lot of sections — trimming to 12 or fewer keeps it fast.",
            ar: "الرئيسية بيها أقسام هواية — إذا تختصرها لـ 12 أو أقل تبقى سريعة.",
            ku: "پەڕەی سەرەکی بەشی زۆرە — کەمکردنەوەی بۆ ١٢ یان کەمتر خێرایی دەپارێزێت.",
        },
        fix: { en: "Review sections", ar: "راجع الأقسام", ku: "بەشەکان بپشکنە" },
    },
    font_count_reasonable: {
        message: {
            en: "Many different fonts in use — two is usually enough.",
            ar: "خطوط هواية مستعملة — عادةً خطين يكفون.",
            ku: "فۆنتی جیاوازی زۆر بەکارهاتووە — بە زۆری دوو فۆنت بەسە.",
        },
        fix: { en: "Review fonts", ar: "راجع الخطوط", ku: "فۆنتەکان بپشکنە" },
    },
    no_dead_cta_links: {
        message: {
            en: "A button points to a page that doesn't exist.",
            ar: "زر يودّي لصفحة مو موجودة.",
            ku: "دوگمەیەک بۆ پەڕەیەک دەچێت کە بوونی نییە.",
        },
        fix: { en: "Fix button link", ar: "صلّح رابط الزر", ku: "بەستەری دوگمە چاک بکە" },
    },

    /* ── Translations ─────────────────────────────────────────────── */
    translations_complete: {
        message: {
            en: "Some text is missing a translation.",
            ar: "بعض النصوص ناقصها ترجمة.",
            ku: "هەندێک دەق وەرگێڕانیان کەمە.",
        },
        fix: { en: "Open translations", ar: "افتح الترجمات", ku: "وەرگێڕانەکان بکەوە" },
    },
    default_locale_enabled: {
        message: {
            en: "Your default language is disabled in store settings.",
            ar: "اللغة الافتراضية لمتجرك طافية بالإعدادات.",
            ku: "زمانی بنەڕەتی فرۆشگاکەت لە ڕێکخستنەکاندا ناچالاکە.",
        },
        fix: { en: "Review languages", ar: "راجع اللغات", ku: "زمانەکان بپشکنە" },
    },
};

/** The copy for a check in the state it is in (see CheckCopy.warn and
 *  CheckCopy.reasons). */
function copyFor(checkId: string, status: RuleStatus | undefined, reason: CheckReason | undefined): CheckCopy | undefined {
    const copy = CHECK_COPY[checkId];
    if (!copy) return undefined;
    const words = (reason ? copy.reasons?.[reason] : undefined) ?? (status === "warn" ? copy.warn : undefined);
    if (!words) return copy;
    return { message: words.message, fix: words.fix ?? copy.fix };
}

/** Localized message for a check, falling back to the engine's English.
 *  Pass the check's status and reason: some checks say different things
 *  when they warn and when they fail, or for the case the engine names. */
export function checkCopyMessage(
    checkId: string,
    engineMessage: string | undefined,
    locale: LocaleCode,
    status?: RuleStatus,
    reason?: CheckReason,
): string {
    const copy = copyFor(checkId, status, reason);
    if (!copy) return engineMessage ?? "";
    return copy.message[locale] ?? copy.message.en;
}

/** Localized fix-button label, falling back to the engine's English label. */
export function checkCopyFixLabel(
    checkId: string,
    engineLabel: string | undefined,
    locale: LocaleCode,
    status?: RuleStatus,
    reason?: CheckReason,
): string | undefined {
    const copy = copyFor(checkId, status, reason)?.fix;
    if (!copy) return engineLabel;
    return copy[locale] ?? copy.en;
}

/**
 * What a check confirms once it passes. The Health screen's "All" and
 * "Passing" filters list passing checks too; showing their failure copy
 * ("Privacy policy page is empty") next to a green dot said the opposite
 * of the truth.
 */
export const CHECK_PASSED_COPY: Record<string, EditorString> = {
    privacy_policy_has_content: { en: "Privacy policy page is ready.", ar: "صفحة سياسة الخصوصية جاهزة.", ku: "پەڕەی سیاسەتی تایبەتمەندێتی ئامادەیە." },
    shipping_policy_has_content: { en: "Shipping policy page is ready.", ar: "صفحة سياسة التوصيل جاهزة.", ku: "پەڕەی سیاسەتی گەیاندن ئامادەیە." },
    returns_policy_has_content: { en: "Returns policy page is ready.", ar: "صفحة سياسة الإرجاع جاهزة.", ku: "پەڕەی سیاسەتی گەڕاندنەوە ئامادەیە." },
    terms_has_content: { en: "Terms & conditions page is ready.", ar: "صفحة الشروط والأحكام جاهزة.", ku: "پەڕەی مەرج و ڕێساکان ئامادەیە." },
    contact_phone_set: { en: "A contact phone shows on your store.", ar: "رقم موبايل للتواصل ظاهر بمتجرك.", ku: "ژمارەی تەلەفۆنی پەیوەندی لە فرۆشگاکەت دیارە." },
    whatsapp_number_set: { en: "Your WhatsApp number is set.", ar: "رقم واتساب متجرك مظبوط.", ku: "ژمارەی واتساپی فرۆشگاکەت دانراوە." },
    pixel_or_gtm_configured: { en: "Ad tracking is set up.", ar: "تتبع الإعلانات شغّال.", ku: "شوێنکەوتنی ڕیکلام ڕێکخراوە." },
    og_image_set: { en: "Your store has a share image.", ar: "متجرك إله صورة مشاركة.", ku: "فرۆشگاکەت وێنەی هاوبەشکردنی هەیە." },
    home_meta_title: { en: "Home page has a title for Google.", ar: "الصفحة الرئيسية إلها عنوان بكوكل.", ku: "پەڕەی سەرەکی ناونیشانی گووگڵی هەیە." },
    home_meta_description: { en: "Home page has a description for Google.", ar: "الصفحة الرئيسية إلها وصف بكوكل.", ku: "پەڕەی سەرەکی وەسفی گووگڵی هەیە." },
    every_page_has_meta_title: { en: "Every page has a title for Google.", ar: "كل صفحة إلها عنوان بكوكل.", ku: "هەموو پەڕەیەک ناونیشانی گووگڵی هەیە." },
    important_pages_indexable: { en: "Your important pages are visible to Google.", ar: "صفحاتك المهمة ظاهرة لكوكل.", ku: "پەڕە گرنگەکانت بۆ گووگڵ دیارن." },
    images_have_alt_text: { en: "Your images have descriptions.", ar: "صورك إلها أوصاف.", ku: "وێنەکانت وەسفیان هەیە." },
    business_name_set: { en: "Store name is set.", ar: "اسم المتجر مظبوط.", ku: "ناوی فرۆشگا دانراوە." },
    tagline_set: { en: "Your store has a tagline.", ar: "متجرك إله عبارة تعريفية.", ku: "فرۆشگاکەت دروشمی هەیە." },
    logo_uploaded: { en: "Logo uploaded.", ar: "الشعار مرفوع.", ku: "لۆگۆ بارکراوە." },
    brand_colors_readable: { en: "Your colors are easy to read.", ar: "ألوانك سهلة القراءة.", ku: "ڕەنگەکانت بە ئاسانی دەخوێنرێنەوە." },
    favicon_uploaded: { en: "Browser tab icon uploaded.", ar: "أيقونة تبويب المتصفح مرفوعة.", ku: "ئایکۆنی تابی وێبگەڕ بارکراوە." },
    social_links_set: { en: "Social links are set.", ar: "روابط التواصل الاجتماعي مظبوطة.", ku: "بەستەرەکانی سۆشیال میدیا دانراون." },
    home_has_content: { en: "Your home page has sections.", ar: "صفحتك الرئيسية بيها أقسام.", ku: "پەڕەی سەرەکیت بەشی تێدایە." },
    home_has_hero: { en: "Home has a cover section.", ar: "الرئيسية بيها قسم غلاف.", ku: "پەڕەی سەرەکی بەشی بەرگی هەیە." },
    home_has_trust_strip: { en: "Home shows trust badges.", ar: "الرئيسية تعرض شارات الثقة.", ku: "پەڕەی سەرەکی نیشانەکانی متمانە پیشان دەدات." },
    home_has_product_grid: { en: "Home shows your products.", ar: "الرئيسية تعرض منتجاتك.", ku: "پەڕەی سەرەکی بەرهەمەکانت پیشان دەدات." },
    home_has_testimonials: { en: "Home shows customer reviews.", ar: "الرئيسية تعرض آراء الزباين.", ku: "پەڕەی سەرەکی ڕای کڕیاران پیشان دەدات." },
    home_has_newsletter: { en: "Visitors can sign up for your news.", ar: "الزوار يكدرون يشتركون بأخبارك.", ku: "سەردانیکەران دەتوانن بەشداری هەواڵەکانت ببن." },
    pdp_has_delivery_promise: { en: "Product pages say when an order arrives.", ar: "صفحات المنتجات تبيّن إيمتى يوصل الطلب.", ku: "پەڕەکانی بەرهەم دەڵێن داواکاری کەی دەگات." },
    cart_has_promo_or_upsell: { en: "Cart page has a promo or upsell.", ar: "صفحة السلة بيها عرض أو منتج إضافي.", ku: "پەڕەی سەبەتە ئۆفەر یان بەرهەمی زیادەی هەیە." },
    at_least_one_testimonial: { en: "Customer reviews show on your store.", ar: "آراء الزباين ظاهرة بمتجرك.", ku: "ڕای کڕیاران لە فرۆشگاکەت دیارە." },
    contact_page_populated: { en: "Shoppers can reach you from your contact page.", ar: "الزبون يكدر يتواصل وياك من صفحة التواصل.", ku: "کڕیار دەتوانێت لە پەڕەی پەیوەندییەوە پەیوەندیت پێوە بکات." },
    at_least_one_image_per_hero: { en: "Every cover section has an image.", ar: "كل أقسام الغلاف بيها صور.", ku: "هەموو بەشەکانی بەرگ وێنەیان هەیە." },
    every_section_enabled_has_content: { en: "Every visible section has content.", ar: "كل الأقسام الظاهرة بيها محتوى.", ku: "هەموو بەشە دیارەکان ناوەڕۆکیان هەیە." },
    starter_photos_swapped: { en: "Every photo on your store is your own.", ar: "كل الصور بمتجرك صورك انت.", ku: "هەموو وێنەکانی فرۆشگاکەت هی خۆتن." },
    no_lorem_ipsum: { en: "No placeholder text left.", ar: "ماكو نص تجريبي باقي.", ku: "هیچ دەقی نموونەیی نەماوە." },
    home_section_count_reasonable: { en: "Home has a healthy number of sections.", ar: "عدد أقسام الرئيسية مناسب.", ku: "ژمارەی بەشەکانی پەڕەی سەرەکی گونجاوە." },
    font_count_reasonable: { en: "Font count is light.", ar: "عدد الخطوط مناسب.", ku: "ژمارەی فۆنتەکان گونجاوە." },
    no_dead_cta_links: { en: "Every button goes somewhere real.", ar: "كل الأزرار تودّي لصفحات موجودة.", ku: "هەموو دوگمەکان بۆ پەڕەی ڕاستەقینە دەچن." },
    translations_complete: { en: "All text is translated.", ar: "كل النصوص مترجمة.", ku: "هەموو دەقەکان وەرگێڕدراون." },
    default_locale_enabled: { en: "Your default language is on.", ar: "لغتك الأساسية مفعّلة.", ku: "زمانی سەرەکیت چالاکە." },
};
