import type { ComponentType } from "react";
import { MessageCircleQuestion, Plus, Settings, Star, ShoppingCart, Paintbrush } from "lucide-react";
import { normalizeArabic } from "@scheniders/shared/arabic-search";
import type { NAV_SECTIONS } from "@/lib/nav-sections";
import { SETTINGS_SEARCH, SETTINGS_SECTIONS, settingsHref } from "@/lib/settings-sections";

/**
 * What the top search finds besides orders, customers and products: things to
 * do (a new order), the app's pages, and single settings. Everything here is in
 * the browser already, so finding it costs no request.
 */
export interface QuickFindEntry {
    id: string;
    kind: "action" | "page" | "setting";
    /** Translation key of the words on the row. */
    label: string;
    /** Translation key of the place it is inside (Finances › Expenses). */
    parent?: string;
    href: string;
    icon: ComponentType<{ className?: string }>;
    /** Other words a merchant might type, in both languages. */
    keywords: readonly string[];
}

export interface QuickFindMatch {
    entry: QuickFindEntry;
    /** The row's own words matched, not only a keyword: it may stand above the orders found. */
    strong: boolean;
}

/** Other words for a page, by its href. Arabic and English, so either works in both languages. */
const PAGE_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
    "/dashboard": ["dashboard", "home", "الرئيسية", "احصائيات"],
    "/orders": ["orders", "طلبيات"],
    "/customers": ["customers", "clients", "زباين", "زبائن", "زبون"],
    "/customers/win-back": ["win back", "quiet customers", "whatsapp", "رجع زباين", "زباين ساكتين", "واتساب"],
    "/bookings": ["bookings", "appointments", "حجز", "مواعيد"],
    "/products": ["products", "stock", "inventory", "مخزون", "بضاعة", "ستوك"],
    "/products?tab=categories": ["categories", "اقسام"],
    "/products?tab=parts": ["page parts"],
    "/products?tab=attributes": ["attributes", "sizes", "colors", "قياسات", "الوان"],
    "/products?tab=supplies": ["supplies", "packaging", "تغليف", "اكياس"],
    "/offers": ["offers", "discount", "deal", "خصم", "تخفيض"],
    "/printing": ["printing", "labels", "ship", "طباعة", "وصل", "وصولات", "ملصق"],
    "/returns": ["returns", "راجع", "رواجع"],
    "/prime": ["prime", "delivery", "courier", "توصيل", "مندوب"],
    "/finances": ["finances", "money", "profit", "فلوس", "ارباح", "ربح", "حسابات"],
    "/finances?tab=expenses": ["expenses", "صرفيات", "مصاريف"],
    "/finances?tab=salaries": ["salaries", "payroll", "راتب", "معاش"],
    "/finances?tab=returns": ["returns", "راجع"],
    "/finances/advanced": ["advanced"],
    "/ads": ["ads", "facebook", "meta", "فيسبوك", "اعلان"],
    "/reports": ["reports", "تقرير"],
    "/store": ["store", "website", "موقع", "ستور"],
    "/till/shops": ["till", "cashier", "pos", "محل"],
    "/till": ["selling screen", "pos", "بيع"],
    "/team": ["team", "employees", "staff", "موظفين", "موظف"],
};

/** The store's own pages: it carries its tabs in the page, so the sidebar does not list them. */
const STORE_PAGES: readonly QuickFindEntry[] = [
    { id: "/store/edit", kind: "page", label: "nav.storeEditor", parent: "nav.store", href: "/store/edit", icon: Paintbrush, keywords: ["editor", "design", "تصميم", "تعديل المتجر"] },
    { id: "/store/reviews", kind: "page", label: "nav.reviews", parent: "nav.store", href: "/store/reviews", icon: Star, keywords: ["reviews", "ratings", "تقييم"] },
    { id: "/store/questions", kind: "page", label: "nav.shopperMessages", parent: "nav.store", href: "/store/questions", icon: MessageCircleQuestion, keywords: ["questions", "requests", "سؤال", "اسئلة", "ما لكوه"] },
    { id: "/store/recovery", kind: "page", label: "nav.recovery", parent: "nav.store", href: "/store/recovery", icon: ShoppingCart, keywords: ["abandoned", "cart", "recovery", "سلة", "سلات"] },
];

export interface QuickFindAccess {
    /** The sidebar's sections, already cut to what this person may open. */
    sections: typeof NAV_SECTIONS;
    canCreateOrder: boolean;
    canEditProducts: boolean;
    canOpenSettings: boolean;
    settingIcons: Readonly<Record<(typeof SETTINGS_SEARCH)[number]["section"], ComponentType<{ className?: string }>>>;
}

/** Everything this person may jump to, actions first, one entry per address. */
export function quickFindEntries({ sections, canCreateOrder, canEditProducts, canOpenSettings, settingIcons }: QuickFindAccess): QuickFindEntry[] {
    const entries: QuickFindEntry[] = [];
    if (canCreateOrder) {
        entries.push({ id: "new-order", kind: "action", label: "orders.newOrder", href: "/orders?new=1", icon: Plus, keywords: ["new order", "add order", "create order", "ضيف طلب", "اضافة طلب", "سوي طلب"] });
    }
    if (canEditProducts) {
        entries.push({ id: "new-product", kind: "action", label: "products.addProduct", href: "/products/new", icon: Plus, keywords: ["new product", "add product", "منتج جديد", "ضيف منتج"] });
    }

    const pages = new Map<string, QuickFindEntry>();
    const addPage = (page: QuickFindEntry) => {
        if (!pages.has(page.href)) pages.set(page.href, page);
    };
    for (const item of sections.flatMap((section) => section.items)) {
        addPage({ id: item.href, kind: "page", label: item.key, href: item.href, icon: item.icon, keywords: PAGE_KEYWORDS[item.href] ?? [] });
        for (const sub of item.subItems ?? []) {
            addPage({ id: sub.href, kind: "page", label: sub.key, parent: item.key, href: sub.href, icon: sub.icon, keywords: PAGE_KEYWORDS[sub.href] ?? [] });
        }
        if (item.href === "/store") STORE_PAGES.forEach(addPage);
    }
    entries.push(...pages.values());

    if (canOpenSettings) {
        entries.push({ id: "/settings", kind: "page", label: "nav.settings", href: "/settings", icon: Settings, keywords: ["settings", "ضبط"] });
        for (const s of SETTINGS_SEARCH) {
            const section = SETTINGS_SECTIONS.find((x) => x.id === s.section);
            entries.push({
                id: `setting:${s.focus}`,
                kind: "setting",
                label: s.label,
                parent: section && section.title !== s.label ? section.title : "nav.settings",
                href: settingsHref(s.section, s.focus),
                icon: settingIcons[s.section],
                keywords: s.keywords,
            });
        }
    }
    return entries;
}

/** Each word of a phrase, with and without «ال», so «طلبات» finds «الطلبات». */
function startsAWord(phrase: string, query: string): boolean {
    return [phrase, ...phrase.split(" ").map((_, i, words) => words.slice(i).join(" "))]
        .some((rest) => rest.startsWith(query) || (rest.startsWith("ال") && rest.slice(2).startsWith(query)));
}

/**
 * The entries a typed query finds, best first: its own words start with the
 * query, then a later word does, then a keyword does. Matching is on word
 * starts only: the same box is used for names and phone numbers, and a page
 * that matched the middle of a word would push the order being looked for down.
 */
export function matchQuickFind(
    query: string,
    entries: readonly QuickFindEntry[],
    translate: (key: string) => string,
    limit = 5,
): QuickFindMatch[] {
    const q = normalizeArabic(query);
    // One letter starts too many words to say anything, and digits are an order or a phone.
    if (q.length < 2 || /^[\d\s+#-]+$/.test(q)) return [];
    const ranked: { entry: QuickFindEntry; rank: number; order: number }[] = [];
    entries.forEach((entry, order) => {
        const label = normalizeArabic(translate(entry.label));
        const bare = label.startsWith("ال") ? label.slice(2) : label;
        let rank: number;
        if (label.startsWith(q) || bare.startsWith(q)) rank = 0;
        else if (startsAWord(label, q)) rank = 1;
        else if (entry.keywords.some((k) => startsAWord(normalizeArabic(k), q))) rank = 2;
        else return;
        // A single setting never stands above a whole page or an action that matched as well.
        ranked.push({ entry, rank: rank + (entry.kind === "setting" ? 0.5 : 0), order });
    });
    return ranked
        .sort((a, b) => a.rank - b.rank || a.order - b.order)
        .slice(0, limit)
        .map(({ entry, rank }) => ({ entry, strong: rank < 2 }));
}

/** What the box offers before anything is typed: the actions, then the places used all day. */
export function quickFindStart(entries: readonly QuickFindEntry[]): QuickFindEntry[] {
    const daily = ["/orders", "/printing", "/products", "/customers", "/finances"];
    return [
        ...entries.filter((e) => e.kind === "action"),
        ...daily.flatMap((href) => entries.filter((e) => e.kind === "page" && e.href === href)),
    ];
}
