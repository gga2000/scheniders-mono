import { describe, expect, it } from "vitest";
import { COMPUTER_ONLY_PAGES, COMPUTER_TOOL_KEYS, PHONE_TABS, computerOnlyPage, hidesPhoneTabBar, phoneTabFor } from "@/lib/phone-app";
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
        expect(hidesPhoneTabBar("/products")).toBe(false);
        expect(hidesPhoneTabBar("/orders")).toBe(false);
    });

    it("has every name in both languages", () => {
        const keys = [...PHONE_TABS.map((tab) => tab.labelKey), ...COMPUTER_ONLY_PAGES.map((page) => page.nameKey), ...COMPUTER_TOOL_KEYS];
        for (const key of keys) {
            expect(translations.en[key], key).toBeTruthy();
            expect(translations.ar[key], key).toBeTruthy();
        }
    });
});
