// The phone app (Ali, 24 Dec 2026): on a phone the merchant app is its own,
// smaller product. Daily work sits under the thumb in a bottom bar, and the
// building tools stay on the computer. This file is the one list of both.

import { resolveSettingsSection, SETTINGS_SECTIONS } from "@/lib/settings-sections";

export type PhoneTab = "home" | "orders" | "products" | "more";

/** The four places of the bottom bar. The fifth button, New order, sits in the middle. */
export const PHONE_TABS: readonly { tab: PhoneTab; href: string; labelKey: string }[] = [
    { tab: "home", href: "/dashboard", labelKey: "phone.tab.home" },
    { tab: "orders", href: "/orders", labelKey: "phone.tab.orders" },
    { tab: "products", href: "/products", labelKey: "phone.tab.products" },
    { tab: "more", href: "/more", labelKey: "phone.tab.more" },
];

/** The tab that stays lit on `pathname`: everything outside the first three is reached through More. */
export function phoneTabFor(pathname: string): PhoneTab {
    if (pathname === "/dashboard") return "home";
    if (pathname.startsWith("/orders")) return "orders";
    if (pathname.startsWith("/products")) return "products";
    return "more";
}

/**
 * Pages built for a wide screen and a keyboard. On a phone they open as one
 * screen that says so and offers the computer; nothing is removed, and
 * "open it here anyway" still shows the page.
 */
export const COMPUTER_ONLY_PAGES: readonly { path: string; nameKey: string }[] = [
    { path: "/store/edit", nameKey: "phone.computer.storeEditor" },
    { path: "/offers/builder", nameKey: "phone.computer.offerBuilder" },
    { path: "/offers/results", nameKey: "phone.computer.offerResults" },
    { path: "/offers/price-tests", nameKey: "phone.computer.priceTests" },
    { path: "/printing", nameKey: "nav.printing" },
    { path: "/shipping-export", nameKey: "nav.printing" },
    { path: "/reports", nameKey: "nav.reports" },
    { path: "/finances/advanced", nameKey: "phone.computer.financesAdvanced" },
    { path: "/salaries", nameKey: "phone.computer.salaries" },
    { path: "/ads", nameKey: "nav.ads" },
    { path: "/till", nameKey: "nav.till" },
    { path: "/admin/data-import", nameKey: "phone.computer.dataImport" },
    { path: "/orders/trash", nameKey: "phone.computer.trash" },
];

export function computerOnlyPage(pathname: string): { path: string; nameKey: string } | null {
    // The till's customer screen faces shoppers on any device.
    if (pathname === "/till/customer") return null;
    return COMPUTER_ONLY_PAGES.find((page) => pathname === page.path || pathname.startsWith(`${page.path}/`)) ?? null;
}

/**
 * The phone pages reached from another page, and the name each wears in the top
 * bar. `inside` names the pages under it that have no line of their own (one
 * customer, one product). `computers` marks the computer's own page, shown on
 * the phone too: the gate turns it to the phone's side (PhonePageGate).
 */
const PHONE_PAGES: readonly { path: string; nameKey: string; inside?: string; computers?: true }[] = [
    { path: "/orders", nameKey: "phone.tab.orders" },
    { path: "/products", nameKey: "phone.tab.products", inside: "phone.page.product" },
    { path: "/products/new", nameKey: "phone.page.newProduct" },
    { path: "/products/photos", nameKey: "photos.title" },
    { path: "/products/price-list", nameKey: "priceList.title", computers: true },
    { path: "/customers", nameKey: "nav.customers", inside: "phone.page.customer" },
    { path: "/customers/win-back", nameKey: "winBack.title", computers: true },
    { path: "/returns", nameKey: "phone.more.returns" },
    { path: "/returns/scan", nameKey: "phone.more.returnsScan" },
    { path: "/finances", nameKey: "phone.more.money" },
    { path: "/prime", nameKey: "nav.prime", computers: true },
    { path: "/store", nameKey: "phone.more.myStore", computers: true },
    { path: "/store/looks", nameKey: "nav.storeLooks", computers: true },
    { path: "/store/questions", nameKey: "shopperMsgs.title", computers: true },
    { path: "/store/reviews", nameKey: "reviews.title", computers: true },
    { path: "/store/recovery", nameKey: "recovery.title", computers: true },
    { path: "/offers", nameKey: "nav.offers", computers: true },
    { path: "/offers/codes", nameKey: "offers.cd.title", computers: true },
    { path: "/offers/partners", nameKey: "offers.pt.link", computers: true },
    { path: "/bookings", nameKey: "nav.bookings", computers: true },
    { path: "/wholesale/shops", nameKey: "nav.wholesaleShops", inside: "wholesale.account.title", computers: true },
    { path: "/wholesale/lists", nameKey: "nav.wholesaleLists", computers: true },
    { path: "/wholesale/money", nameKey: "nav.wholesaleMoney", computers: true },
    { path: "/wholesale/sides", nameKey: "nav.wholesaleSides", computers: true },
    { path: "/wholesale/goods", nameKey: "nav.wholesaleGoods", computers: true },
    { path: "/team", nameKey: "nav.team", computers: true },
    { path: "/settings", nameKey: "nav.settings" },
];

/** A computer page a phone opens as it is. */
export function isComputerPage(pathname: string): boolean {
    return PHONE_PAGES.some((page) => page.computers === true && (page.path === pathname || (page.inside !== undefined && pathname.startsWith(`${page.path}/`))));
}

/** The query that opens the computer's own page on a phone, where the phone has a shorter one. */
export function opensFullPage(query: { get: (key: string) => string | null }): boolean {
    return query.get("full") === "1";
}

/**
 * The part of a page an address opens by its query (one Settings section, one
 * tab of Money): on a phone each is a screen of its own, with its own name in
 * the bar and the way back to the page's front.
 */
export function phoneView(pathname: string, query: { get: (key: string) => string | null }): string | null {
    if (pathname === "/finances" || pathname === "/settings") {
        if (opensFullPage(query)) return null;
        const id = query.get(pathname === "/finances" ? "tab" : "section");
        if (pathname === "/finances") return id && MONEY_VIEWS.includes(id) ? `fin.tab.${id}` : null;
        const { section } = resolveSettingsSection(id);
        return section === "overview" ? null : SETTINGS_SECTIONS.find((known) => known.id === section)?.title ?? null;
    }
    return null;
}

const MONEY_VIEWS: readonly string[] = ["expenses", "salaries", "returns"];

/** What the phone's top bar says on a page: a place of the bottom bar, or a page with the way back to the one above it. */
export type PhonePlace = { tab: PhoneTab } | { tab: null; nameKey: string | null; parent: string };

/** The closest page above `pathname` that has a name of its own. */
function phonePageAbove(pathname: string) {
    return PHONE_PAGES.filter((page) => pathname.startsWith(`${page.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
}

/** `view`: the part of the page that is open (phoneView), by the key of its name. */
export function phonePlace(pathname: string, view: string | null = null): PhonePlace {
    if (view) return { tab: null, nameKey: view, parent: pathname };
    const tab = PHONE_TABS.find((place) => place.href === pathname);
    if (tab) return { tab: tab.tab };
    const above = phonePageAbove(pathname);
    const parent = above?.path ?? "/more";
    const page = computerOnlyPage(pathname) ?? PHONE_PAGES.find(({ path }) => path === pathname);
    return { tab: null, nameKey: page?.nameKey ?? above?.inside ?? above?.nameKey ?? null, parent };
}

/** The names shown under "On the computer" in More: one line per tool, not per route. */
export const COMPUTER_TOOL_KEYS: readonly string[] = [
    "phone.computer.storeEditor",
    "phone.computer.offerBuilder",
    "nav.printing",
    "nav.reports",
    "phone.computer.salaries",
    "nav.ads",
    "nav.till",
];

/**
 * Phone pages that take the whole screen and put their own main button where
 * the bottom bar sits (the product photo page's shutter). Both bars hide on them.
 */
export const PHONE_FULL_SCREEN_PAGES: readonly string[] = ["/products/photos", "/products/new"];
/** One product's or one customer's own page: its ink head and its dock take both bars' places. */
const OWN_PAGES = [/^\/products\/[^/]+\/edit$/, /^\/customers\/\+?\d+$/];

export function hidesPhoneTabBar(pathname: string): boolean {
    return OWN_PAGES.some((page) => page.test(pathname)) || PHONE_FULL_SCREEN_PAGES.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
