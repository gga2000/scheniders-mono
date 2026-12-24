// The phone app (Ali, 24 Dec 2026): on a phone the merchant app is its own,
// smaller product. Daily work sits under the thumb in a bottom bar, and the
// building tools stay on the computer. This file is the one list of both.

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
 * the bottom bar sits (the product photo page's shutter). The bar hides on them.
 */
export const PHONE_FULL_SCREEN_PAGES: readonly string[] = ["/products/photos"];

export function hidesPhoneTabBar(pathname: string): boolean {
    return PHONE_FULL_SCREEN_PAGES.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
