import type { ComponentType } from "react";
import { ChartNoAxesColumn, HandCoins, Languages, LifeBuoy, MessageCircleQuestion, Moon, Paintbrush, Plus, Settings, ShoppingCart, Star, SwatchBook, Tag, Ticket, Trash2, Truck, UserPlus } from "lucide-react";
import { normalizeArabic } from "@scheniders/shared/arabic-search";
import type { NAV_SECTIONS, NavItem } from "@/lib/nav-sections";
import { ORDER_STATUSES, type OrderStatusKey } from "@/lib/order-status-labels";
import { ORDER_STATUS_ICONS } from "@/lib/order-status-icons";
import { SETTINGS_SEARCH, SETTINGS_SECTIONS, settingsHref } from "@/lib/settings-sections";

/**
 * What the top search finds besides orders, customers and products: things to
 * do (a new order), the app's pages, and single settings. Everything here is in
 * the browser already, so finding it costs no request.
 */
export interface QuickFindEntry {
    id: string;
    kind: "action" | "page" | "setting" | "status";
    /** Translation key of the words on the row. */
    label: string;
    /** What the label's `{…}` stand for. */
    labelVars?: Record<string, string>;
    /** Translation key of the place it is inside (Finances › Expenses). */
    parent?: string;
    href: string;
    /** More than opening `href`: orders narrowed to a status, a New order window already holding a phone, the chat with support, or a switch that leaves the page as it is. */
    command?: { do: "status"; status: OrderStatusKey } | { do: "orderFor"; phone: string } | { do: "help" } | { do: "theme" } | { do: "language" };
    icon: ComponentType<{ className?: string }>;
    /** Other words a merchant might type, in both languages. */
    keywords: readonly string[];
    /** Never above the orders found, even by its first word: «هدية» and «ولاء» are customers too. */
    quiet?: true;
}

export interface QuickFindMatch {
    entry: QuickFindEntry;
    /**
     * What was typed names the row, so it may stand above the orders found: a
     * page or an action by any of its words, a setting or a status by its first
     * one. Their labels are whole sentences («… المنتجات», «بين الفاتح والداكن»),
     * and a customer's name must not open one of them.
     */
    strong: boolean;
}

/** Other words for a page, by its href. Arabic and English, so either works in both languages. */
const PAGE_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
    "/dashboard": ["dashboard", "home", "visitors", "goal", "الرئيسية", "احصائيات", "زوار", "زيارات", "هدف"],
    "/orders": ["orders", "archive", "طلبيات", "ارشيف"],
    "/customers": ["customers", "clients", "زباين", "زبائن", "زبون"],
    "/customers/win-back": ["win back", "quiet customers", "whatsapp", "رجع زباين", "زباين ساكتين", "واتساب"],
    "/bookings": ["bookings", "appointments", "حجز", "موعد", "مواعيد"],
    "/products": ["products", "price", "stock", "stock count", "low stock", "inventory", "barcode", "سعر", "اسعار", "مخزون", "بضاعة", "ستوك", "جرد", "نواقص", "باركود"],
    "/products?tab=categories": ["categories", "قسم", "اقسام"],
    "/products?tab=parts": ["page parts"],
    "/products?tab=attributes": ["attributes", "sizes", "colors", "قياسات", "الوان"],
    "/products/price-list": ["price list", "wholesale", "prices", "اسعار", "جملة", "مفرد"],
    "/products?tab=supplies": ["supplies", "packaging", "تغليف", "اكياس"],
    "/offers": ["offers", "discount", "deal", "bundle", "خصم", "تخفيض", "تنزيلات", "حزمة"],
    "/wholesale/shops": ["wholesale", "shops", "debts", "جملة", "محلات", "محل", "ديون", "دين"],
    "/wholesale/lists": ["wholesale lists", "cartons", "dozens", "قوائم", "قائمة", "كراتين", "درازن"],
    "/wholesale/money": ["shop accounts", "debts", "payments", "حسابات المحلات", "ديون", "دفعات"],
    "/wholesale/sides": ["suppliers", "supplier bill", "what i owe", "cash", "موردين", "مورد", "فاتورة", "أحتاج فلوس", "كاش"],
    "/wholesale/goods": ["wholesale prices", "اسعار الجملة", "سعر الجملة", "نايم بالمخزن"],
    "/printing": ["printing", "printer", "labels", "stickers", "ship", "طباعة", "اطبع", "طابعة", "وصل", "وصولات", "ملصق", "لاصق", "ليبل", "ستيكر", "اشحن"],
    "/returns": ["returns", "refund", "replacement", "exchange", "راجع", "رواجع", "استبدال", "تبديل"],
    "/prime": ["prime", "delivery", "courier", "driver", "tracking", "توصيل", "دلفري", "مندوب", "سايق", "سواق", "تتبع"],
    "/finances": ["finances", "summary", "money", "profit", "loss", "ملخص", "فلوس", "ارباح", "ربح", "خسارة", "حسابات"],
    "/finances?tab=expenses": ["expenses", "costs", "rent", "صرفيات", "مصاريف", "مصرف", "ايجار"],
    "/finances?tab=salaries": ["salaries", "payroll", "راتب", "معاش"],
    "/finances?tab=returns": ["returns", "راجع"],
    "/finances/advanced": ["advanced"],
    "/ads": ["ads", "campaign", "facebook", "instagram", "meta", "فيسبوك", "انستا", "انستغرام", "اعلان", "حملة", "ممول"],
    "/reports": ["reports", "sales", "analytics", "تقرير", "مبيعات", "تحليلات"],
    "/store": ["store", "website", "domain", "link", "share", "موقع", "ستور", "رابط", "لنك", "دومين"],
    "/till/shops": ["till", "cashier", "pos", "branch", "محل", "محلات", "فرع", "قواعد"],
    "/till": ["selling screen", "pos", "بيع"],
    "/team": ["team", "employees", "staff", "موظفين", "موظف"],
};

/** The offers' own pages: buttons at the top of /offers lead to them. Price tests are not here, as that page is empty until a test was made. */
const OFFER_PAGES: readonly QuickFindEntry[] = [
    { id: "/offers/codes", kind: "page", label: "offers.cd.title", parent: "nav.offers", href: "/offers/codes", icon: Ticket, keywords: ["discount codes", "coupon", "promo code", "voucher", "كود", "كود خصم", "كوبون", "قسيمة"] },
    { id: "/offers/results", kind: "page", label: "offers.res.title", parent: "nav.offers", href: "/offers/results", icon: ChartNoAxesColumn, keywords: ["results"] },
    { id: "/offers/partners", kind: "page", label: "offers.pt.title", parent: "nav.offers", href: "/offers/partners", icon: HandCoins, keywords: ["influencers", "affiliates", "commission", "مؤثرين", "مشاهير", "بلوغر", "عمولة"] },
];

/** The store's own pages: it carries its tabs in the page, so the sidebar does not list them. */
const STORE_PAGES: readonly QuickFindEntry[] = [
    { id: "/store/edit", kind: "page", label: "nav.storeEditor", parent: "nav.store", href: "/store/edit", icon: Paintbrush, keywords: ["editor", "design", "theme", "template", "تصميم", "ثيم", "قالب", "تعديل المتجر"] },
    { id: "/store/looks", kind: "page", label: "nav.storeLooks", parent: "nav.store", href: "/store/looks", icon: SwatchBook, keywords: ["look", "looks", "change look", "templates", "themes", "اشكال", "شكل متجري", "ثيمات", "قوالب", "ستايل"] },
    { id: "/store/reviews", kind: "page", label: "nav.reviews", parent: "nav.store", href: "/store/reviews", icon: Star, keywords: ["reviews", "ratings", "تقييم"] },
    { id: "/store/questions", kind: "page", label: "nav.shopperMessages", parent: "nav.store", href: "/store/questions", icon: MessageCircleQuestion, keywords: ["questions", "requests", "سؤال", "اسئلة", "ما لكوه"] },
    { id: "/store/recovery", kind: "page", label: "nav.recovery", parent: "nav.store", href: "/store/recovery", icon: ShoppingCart, keywords: ["abandoned", "cart", "recovery", "سلة", "سلات"] },
];

/**
 * What people look for by name inside the store editor: its screens, and the
 * shop's written pages. Called what the editor calls them (a test holds the two
 * equal: its dictionary is too heavy for a bar that is on every page).
 */
const EDITOR_PLACES: readonly { opens: string; label: string; keywords: readonly string[] }[] = [
    { opens: "screen=pixels", label: "search.editor.pixels", keywords: ["pixel", "tracking", "tiktok", "snapchat", "google analytics", "facebook", "بكسل", "تكتك", "تيك توك", "سناب", "فيسبوك"] },
    { opens: "page=home&tab=seo", label: "search.editor.seo", keywords: ["seo", "سيو"] },
    { opens: "screen=brand_kit", label: "search.editor.brand", keywords: ["brand", "fonts", "theme", "خط", "خطوط", "ثيم", "الوان المتجر"] },
    { opens: "screen=free_gift", label: "search.editor.gift", keywords: ["gift"] },
    { opens: "screen=nav", label: "search.editor.nav", keywords: ["menu", "links", "قائمة", "منيو"] },
    { opens: "screen=custom_pages", label: "search.editor.pages", keywords: ["new page", "صفحة"] },
    { opens: "page=product", label: "search.editor.product", keywords: ["product page"] },
    { opens: "page=checkout", label: "search.editor.checkout", keywords: ["checkout", "صفحة الطلب"] },
    { opens: "page=about", label: "search.editor.about", keywords: ["about us", "about"] },
    { opens: "page=faq", label: "search.editor.faq", keywords: ["questions", "faq"] },
    { opens: "page=policy_returns", label: "search.editor.returnsPolicy", keywords: ["policy", "refund policy"] },
    { opens: "page=policy_shipping", label: "search.editor.shippingPolicy", keywords: ["policy", "delivery policy"] },
    { opens: "page=policy_terms", label: "search.editor.terms", keywords: ["terms", "policy"] },
    { opens: "page=policy_privacy", label: "search.editor.privacy", keywords: ["privacy", "policy"] },
    { opens: "screen=i18n", label: "search.editor.languages", keywords: ["store language", "kurdish", "لغة المتجر", "كردي"] },
    { opens: "screen=loyalty", label: "search.editor.loyalty", keywords: ["points", "loyalty"] },
    { opens: "screen=order_status", label: "search.editor.tracking", keywords: ["tracking page", "تتبع"] },
    { opens: "screen=versions", label: "search.editor.versions", keywords: ["undo", "old version", "نسخة قديمة"] },
    { opens: "screen=scheduled", label: "search.editor.scheduled", keywords: ["schedule", "جدولة"] },
    { opens: "screen=redirects", label: "search.editor.redirects", keywords: ["old links", "روابط قديمة"] },
];

/** Other words for an order status. */
const STATUS_KEYWORDS: Partial<Readonly<Record<OrderStatusKey, readonly string[]>>> = {
    new: ["new orders"],
    in_transit: ["shipped", "on the way", "tracking", "بالطريق", "تتبع"],
    no_response: ["no answer", "ما يرد", "ما جاوب"],
    delivered: ["delivered", "وصل"],
    cancelled: ["cancelled", "لغي"],
};

export interface QuickFindAccess {
    /** The sidebar's sections, already cut to what this person may open. */
    sections: typeof NAV_SECTIONS;
    canCreateOrder: boolean;
    canEditProducts: boolean;
    canOpenSettings: boolean;
    /** Sees the shop's money, and so what each creator is owed. */
    canSeeMoney: boolean;
    settingIcons: Readonly<Record<(typeof SETTINGS_SEARCH)[number]["section"], ComponentType<{ className?: string }>>>;
}

/** Everything this person may jump to, actions first, one entry per address. */
export function quickFindEntries({ sections, canCreateOrder, canEditProducts, canOpenSettings, canSeeMoney, settingIcons }: QuickFindAccess): QuickFindEntry[] {
    const entries: QuickFindEntry[] = [];
    if (canCreateOrder) {
        entries.push({ id: "new-order", kind: "action", label: "orders.newOrder", href: "/orders?new=1", icon: Plus, keywords: ["new order", "add order", "create order", "drafts", "ضيف طلب", "اضافة طلب", "سوي طلب", "مسودة", "مسودات"] });
    }
    if (canEditProducts) {
        entries.push({ id: "new-product", kind: "action", label: "products.addProduct", href: "/products/new", icon: Plus, keywords: ["new product", "add product", "منتج جديد", "ضيف منتج"] });
    }

    if (canEditProducts && sections.some((section) => section.items.some((item) => item.href === "/offers"))) {
        entries.push({ id: "new-offer", kind: "action", label: "search.newOffer", href: "/offers/builder", icon: Tag, keywords: ["new offer", "add offer", "free delivery", "ضيف عرض", "سوي عرض", "خصم جديد", "توصيل مجاني"] });
    }
    const items = sections.flatMap((section) => section.items);
    // Prime while it is not linked: its page is only that until then, so it is listed as the thing to do there.
    const isUnlinkedPrime = (item: NavItem) => item.href === "/prime" && item.mark !== undefined;
    if (items.some(isUnlinkedPrime)) {
        entries.push({ id: "link-prime", kind: "action", label: "prime.link.send", href: "/prime", icon: Truck, keywords: PAGE_KEYWORDS["/prime"] });
    }

    const pages = new Map<string, QuickFindEntry>();
    const addPage = (page: QuickFindEntry) => {
        if (!pages.has(page.href)) pages.set(page.href, page);
    };
    for (const item of items) {
        if (isUnlinkedPrime(item)) continue;
        addPage({ id: item.href, kind: "page", label: item.key, href: item.href, icon: item.icon, keywords: PAGE_KEYWORDS[item.href] ?? [] });
        for (const sub of item.subItems ?? []) {
            addPage({ id: sub.href, kind: "page", label: sub.key, parent: item.key, href: sub.href, icon: sub.icon, keywords: PAGE_KEYWORDS[sub.href] ?? [] });
        }
        if (item.href === "/offers") OFFER_PAGES.filter((page) => canSeeMoney || page.href !== "/offers/partners").forEach(addPage);
        if (item.href === "/store") STORE_PAGES.forEach(addPage);
    }
    entries.push(...pages.values());

    if (pages.has("/orders")) {
        for (const status of ORDER_STATUSES) {
            // Carts left at checkout are not orders; they have their own page.
            if (status === "pending_checkout") continue;
            entries.push({
                id: `status:${status}`,
                kind: "status",
                label: `orders.status.${status}`,
                parent: "nav.orders",
                href: "/orders",
                command: { do: "status", status },
                icon: ORDER_STATUS_ICONS[status],
                keywords: STATUS_KEYWORDS[status] ?? [],
            });
        }
        entries.push({ id: "/orders/trash", kind: "page", label: "orders.trash.title", parent: "nav.orders", href: "/orders/trash", icon: Trash2, keywords: ["trash", "deleted", "محذوف", "ممسوح", "حذف"] });
    }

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

    entries.push(
        { id: "help", kind: "action", label: "search.help", href: "", command: { do: "help" }, icon: LifeBuoy, keywords: ["contact us", "problem", "مشكلة", "شكوى", "تواصل"] },
        { id: "theme", kind: "setting", label: "search.switchTheme", href: "", command: { do: "theme" }, icon: Moon, keywords: ["dark mode", "light mode", "theme", "night", "داكن", "ليلي", "فاتح"] },
        { id: "language", kind: "setting", label: "language.switch", href: "", command: { do: "language" }, icon: Languages, keywords: ["language", "arabic", "english", "لغة", "عربي", "انكليزي"] },
    );
    // Last, so that of two that match alike the one used more comes first.
    if (pages.has("/store/edit")) {
        for (const { opens, label, keywords } of EDITOR_PLACES) {
            entries.push({ id: `editor:${opens}`, kind: "setting", label, parent: "nav.storeEditor", href: `/store/edit?${opens}`, icon: Paintbrush, keywords, quiet: true });
        }
    }
    return entries;
}

/**
 * «طلب جديد لـ 0770…»: a whole phone was typed, so its order can start from
 * here. The number is isolated left to right, or Arabic turns its groups around.
 */
export function orderForPhone(phone: string, shown: string): QuickFindEntry {
    return { id: "order-for", kind: "action", label: "search.newOrderFor", labelVars: { who: `\u2066${shown}\u2069` }, href: "/orders?new=1", command: { do: "orderFor", phone }, icon: UserPlus, keywords: [] };
}

/**
 * One spelling, as the orders are searched, but «ى» stays itself: «هدى», «ليلى»
 * and «علي» are customers, not «هدية», «ليلي» (dark) and «على».
 */
const fold = (text: string) => normalizeArabic(text.replaceAll("ى", "ے"));

/** The app's own words, folded once: a fixed list, walked at every letter typed. The space ends their last word. */
const foldedWords = new Map<string, string>();
function foldWords(words: string): string {
    const folded = foldedWords.get(words) ?? `${fold(words)} `;
    foldedWords.set(words, folded);
    return folded;
}

/** Words that only join a label together: nobody looks a setting up by them, and names begin with some («من» is half of «منى»). */
const JOINING_WORDS: ReadonlySet<string> = new Set(
    ["على", "في", "من", "مع", "عن", "بين", "كل", "يم", "on", "in", "of", "for", "the", "to", "or", "and", "your", "beside", "between"].map(fold),
);

/** Inside a phrase «ال» says nothing: «شركة التوصيل» is «شركة توصيل», while it is being typed too. */
const loosen = (phrase: string) => phrase.replace(/ (?:و?ال|ا$)/g, " ");

/** Whether `phrase` begins with `query`, with or without the «ال» (or «وال») of its first word. */
function beginsWith(phrase: string, query: string): boolean {
    return [phrase, phrase.replace(/^وال/, "ال"), phrase.replace(/^و?ال/, "")].some(
        (words) => words.startsWith(query) || loosen(words).startsWith(loosen(query)),
    );
}

/** The phrase from each of its words on, so «طلبات» finds «كل الطلبات». */
function startsAWord(phrase: string, query: string): boolean {
    const words = phrase.split(" ");
    return words.some((word, i) => !(i > 0 && JOINING_WORDS.has(word)) && beginsWith(words.slice(i).join(" "), query));
}

/** Where a setting or status stands whose first word was typed: after every page and action named by it, before all the rest. */
const SETTING_BY_NAME = 1.25;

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
    // A hamza ends a word: «الاء» is a name, not the start of «الإعلانات», though folded they begin alike.
    const q = fold(query) + (/ء\s*$/.test(query) ? " " : "");
    // One letter starts too many words to say anything, and digits are an order or a phone.
    if (q.length < 2 || /^[\d\s+#-]+$/.test(q)) return [];
    const ranked: { entry: QuickFindEntry; rank: number; order: number }[] = [];
    entries.forEach((entry, order) => {
        const label = foldWords(translate(entry.label));
        let rank: number;
        if (beginsWith(label, q)) rank = 0;
        else if (startsAWord(label, q)) rank = 1;
        else if (entry.keywords.some((k) => startsAWord(foldWords(k), q))) rank = 2;
        else return;
        // A single setting or status never stands above a whole page or an action whose own name matched as well.
        if (entry.kind === "setting" || entry.kind === "status") rank = rank === 0 ? SETTING_BY_NAME : rank + 0.5;
        ranked.push({ entry, rank, order });
    });
    return ranked
        .sort((a, b) => a.rank - b.rank || a.order - b.order)
        .slice(0, limit)
        .map(({ entry, rank }) => ({ entry, strong: rank <= SETTING_BY_NAME && !entry.quiet }));
}

/** What the box offers before anything is typed: the actions, then the places used all day. */
export function quickFindStart(entries: readonly QuickFindEntry[]): QuickFindEntry[] {
    const daily = ["/orders", "/printing", "/products", "/customers", "/finances"];
    return [
        ...entries.filter((e) => e.id === "new-order" || e.id === "new-product"),
        ...daily.flatMap((href) => entries.filter((e) => e.kind === "page" && e.href === href)),
    ];
}
