/**
 * Does a category say what it holds? «شاشات» does. «وصل جديد», «الأكثر مبيعاً»,
 * «عروض» and «هدايا» say when or why: any product can stand there. They open
 * fine as a door, and are no answer where a page asks which kind («شنو الشغل
 * اليوم؟», the parts of a desk). A shop that signs up without a trade starts
 * with no others.
 *
 * Read from the name a shopper sees, never from the slug: «أساسيات» renamed to
 * «كيبوردات» keeps its old slug.
 */
import { normalizeArabic } from "./arabic-search";

/** «العروض» and «عروض», «الأكثر مبيعاً» and «اكثر مبيعا» are one name. */
const fold = (name: string): string =>
    normalizeArabic(name)
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .map((word) => word.replace(/^ال(?=..)/, ""))
        .join(" ");

const NO_KIND: ReadonlySet<string> = new Set(
    [
        "جديد", "جديدنا", "وصل جديد", "وصل حديثاً", "منتجات جديدة",
        "الأكثر مبيعاً", "الأكثر طلباً", "مميز", "مميزات", "منتجات مميزة", "مختارات", "أساسيات",
        "هدايا", "أفكار هدايا", "منوع", "منوعات", "متنوع", "متنوعات",
        "الكل", "كل المنتجات", "جميع المنتجات", "المنتجات", "منتجاتنا", "عام", "أخرى", "غيرها", "بدون تصنيف", "غير مصنف",
        "new", "new in", "new arrivals", "just in", "best seller", "best sellers", "bestseller", "bestsellers", "best selling", "top sellers",
        "featured", "our picks", "essentials", "gifts", "gift ideas",
        "all", "shop all", "all products", "products", "general", "other", "others", "misc", "miscellaneous", "uncategorized",
        "نوێ", "تازە", "نوێهاتوو", "تازەهاتوو", "بەرهەمی نوێ", "زۆرترین فرۆش", "پڕفرۆش", "پڕفرۆشترین", "بنەڕەتی", "پێداویستی سەرەکی",
        "دیاری", "دیارییەکان", "هەموو", "هەموو بەرهەمەکان", "بەرهەمەکان", "گشتی", "هیتر", "ئەوانی تر",
    ].map(fold),
);

/** Whatever follows it («عروض العيد», "Sale up to 50%"), it holds offers. */
const OFFER_WORDS: ReadonlySet<string> = new Set(
    ["عروض", "عروضنا", "تخفيضات", "تنزيلات", "خصومات", "offers", "deals", "sale", "discounts", "ئۆفەر", "ئۆفەرەکان", "داشکاندن", "داشکاندنەکان"].map(fold),
);

export function namesAKind(name: string): boolean {
    const folded = fold(name);
    return folded !== "" && !NO_KIND.has(folded) && !OFFER_WORDS.has(folded.split(" ")[0]);
}
