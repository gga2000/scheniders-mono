import { describe, expect, it } from "vitest";
import { COMPUTER_ONLY_PAGES, COMPUTER_TOOL_KEYS, PHONE_TABS, computerOnlyPage, hidesPhoneTabBar, phonePlace, phoneTabFor, phoneView } from "@/lib/phone-app";
import { translations } from "@/lib/i18n";

describe("phone app map", () => {
    it("lights the tab a page belongs to", () => {
        expect(phoneTabFor("/dashboard")).toBe("home");
        expect(phoneTabFor("/orders")).toBe("orders");
        expect(phoneTabFor("/products/abc/edit")).toBe("products");
        expect(phoneTabFor("/customers")).toBe("more");
        expect(phoneTabFor("/more")).toBe("more");
    });

    it("keeps the daily pages on the phone", () => {
        for (const path of ["/dashboard", "/orders", "/products", "/products/new", "/customers", "/returns", "/returns/scan", "/finances", "/prime", "/store", "/offers", "/settings", "/more"]) {
            expect(computerOnlyPage(path), path).toBeNull();
        }
    });

    it("sends the building tools to the computer, with their sub-pages", () => {
        expect(computerOnlyPage("/store/edit")?.nameKey).toBe("phone.computer.storeEditor");
        expect(computerOnlyPage("/shipping-export/123")).not.toBeNull();
        expect(computerOnlyPage("/till/shops")).not.toBeNull();
        expect(computerOnlyPage("/finances/advanced")).not.toBeNull();
        expect(computerOnlyPage("/orders/trash")).not.toBeNull();
    });

    it("never closes the screen shoppers look at", () => {
        expect(computerOnlyPage("/till/customer")).toBeNull();
    });

    it("hides the bar only on full-screen phone pages", () => {
        expect(hidesPhoneTabBar("/products/photos")).toBe(true);
        expect(hidesPhoneTabBar("/products/new")).toBe(true);
        expect(hidesPhoneTabBar("/products/6f1c/edit")).toBe(true);
        expect(hidesPhoneTabBar("/products/6f1c/report")).toBe(false);
        expect(hidesPhoneTabBar("/customers/7701234567")).toBe(true);
        expect(hidesPhoneTabBar("/customers/win-back")).toBe(false);
        expect(hidesPhoneTabBar("/products")).toBe(false);
        expect(hidesPhoneTabBar("/orders")).toBe(false);
    });

    it("tells the top bar a tab, or a page's name and the page above it", () => {
        expect(phonePlace("/orders")).toEqual({ tab: "orders" });
        expect(phonePlace("/more")).toEqual({ tab: "more" });
        expect(phonePlace("/customers")).toEqual({ tab: null, nameKey: "nav.customers", parent: "/more" });
        expect(phonePlace("/customers/win-back")).toEqual({ tab: null, nameKey: "winBack.title", parent: "/customers" });
        // One customer and one product are not pages of the list, but what is inside it.
        expect(phonePlace("/customers/6f1c")).toEqual({ tab: null, nameKey: "phone.page.customer", parent: "/customers" });
        expect(phonePlace("/products/6f1c/edit")).toEqual({ tab: null, nameKey: "phone.page.product", parent: "/products" });
        expect(phonePlace("/products/new")).toEqual({ tab: null, nameKey: "phone.page.newProduct", parent: "/products" });
        // A computer tool wears its own name over the screen that says so.
        expect(phonePlace("/offers/builder")).toEqual({ tab: null, nameKey: "phone.computer.offerBuilder", parent: "/offers" });
    });

    it("gives a page nobody named the shop's own name", () => {
        expect(phonePlace("/something-new")).toEqual({ tab: null, nameKey: null, parent: "/more" });
    });

    it("has every name in both languages", () => {
        const pages = ["/orders/6f1c", "/products/6f1c", "/products/new", "/products/photos", "/customers", "/customers/win-back", "/customers/6f1c", "/returns", "/returns/scan", "/finances", "/prime", "/store", "/store/reviews", "/store/recovery", "/offers", "/offers/codes", "/offers/partners", "/bookings", "/team", "/settings"];
        const named = pages.map((path) => {
            const place = phonePlace(path);
            expect(place.tab, path).toBeNull();
            return place.tab === null && place.nameKey ? place.nameKey : `no name for ${path}`;
        });
        const keys = [...named, ...PHONE_TABS.map((tab) => tab.labelKey), ...COMPUTER_ONLY_PAGES.map((page) => page.nameKey), ...COMPUTER_TOOL_KEYS];
        for (const key of keys) {
            expect(translations.en[key], key).toBeTruthy();
            expect(translations.ar[key], key).toBeTruthy();
        }
    });
});

describe("a part of a page that is a screen of its own", () => {
    const view = (address: string) => phoneView(address.split("?")[0], new URLSearchParams(address.split("?")[1]));

    it("has its own name, and the way back to the page's front", () => {
        expect(view("/finances?tab=expenses")).toBe("fin.tab.expenses");
        expect(view("/settings?section=label&focus=label-fragile")).toBe("settings.print.label");
        // An address from before the sections were renamed.
        expect(view("/settings?section=printing")).toBe("settings.print.label");
        expect(phonePlace("/settings", view("/settings?section=label"))).toEqual({ tab: null, nameKey: "settings.print.label", parent: "/settings" });
    });

    it("is not the front, an unknown part, or the computer's page", () => {
        for (const address of ["/finances", "/finances?tab=summary", "/finances?tab=nothing", "/finances?full=1&tab=expenses", "/settings", "/settings?section=overview", "/orders?tab=expenses"]) {
            expect(view(address), address).toBeNull();
        }
    });
});
