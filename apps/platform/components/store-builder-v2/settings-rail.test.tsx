import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SettingsSectionId } from "./page-tree";
import { findSettings, SETTINGS_GROUPS, SettingsRail } from "./settings-rail";

// Record over the union: a setting added to the tree without a name here
// does not compile, and one without a group fails below.
const NAMES: Record<SettingsSectionId, string> = {
    brand_kit: "هوية العلامة", experiments: "تجارب", segments: "جمهور", scheduled: "مجدول", versions: "نسخ",
    health: "صحة المتجر", i18n: "ترجمة", shipping: "أجور التوصيل", discounts: "أكواد الخصم", bundles: "حزم",
    cart_recovery: "استرجاع السلات", pixels: "بكسل", loyalty: "نقاط الولاء", order_status: "رسائل تتبع",
    free_gift: "هدية", delivery_times: "مواعيد", kids_sizes: "قياسات", booking: "حجوزات", single_product: "منتج واحد",
    template_updates: "تحديثات", custom_pages: "صفحات", nav: "قائمة", redirects: "تحويل", finding: "مساعدة الزبون",
};
const labelOf = (id: SettingsSectionId): { en: string; ar: string; ku: string } => ({ en: id, ar: NAMES[id], ku: id });

describe("SettingsRail", () => {
    afterEach(cleanup);

    it("keeps every setting in exactly one group", () => {
        const grouped = SETTINGS_GROUPS.flatMap((g) => g.settings);
        expect([...grouped].sort()).toEqual(Object.keys(NAMES).sort());
    });

    it("finds a setting by its name in any language, and nothing for an empty search", () => {
        expect(findSettings("الولاء", labelOf)[0]).toBe("loyalty");
        expect(findSettings("LOYAL", labelOf)[0]).toBe("loyalty");
        expect(findSettings("  ", labelOf)).toEqual([]);
    });

    it.each([
        ["التخفيضات", "discounts"],
        ["كود خصم", "discounts"],
        ["كۆپۆن", "discounts"],
        ["اجورالتوصيل", "shipping"],
        ["أُجور التوصيل", "shipping"],
        ["المحافظات", "shipping"],
        ["گەیاندن", "shipping"],
        ["snapchat", "pixels"],
        ["اعلانات", "pixels"],
        ["لوكو", "brand_kit"],
        ["المقاسات", "kids_sizes"],
        ["زبائن", "segments"],
    ] as const)("finds what merchants call it: %s", (typed, id) => {
        expect(findSettings(typed, labelOf)).toContain(id);
    });

    it("needs every word typed, and leads a search for the domain to the page that has it", () => {
        expect(findSettings("كود توصيل", labelOf)).toEqual([]);
        render(<SettingsRail locale="ar" labelOf={labelOf} renderSetting={(id) => <li key={id}>{NAMES[id]}</li>} />);
        fireEvent.change(screen.getByTestId("settings-search"), { target: { value: "الدومين" } });
        expect(screen.getByTestId("settings-search-domain").getAttribute("href")).toBe("/store");
        expect(screen.queryByTestId("settings-search-empty")).toBeNull();
    });

    it("shows one group at a time, and the search looks through all of them", () => {
        render(
            <SettingsRail
                locale="ar"
                activeSettingId="shipping"
                labelOf={labelOf}
                renderSetting={(id) => <li key={id} data-testid={`row-${id}`}>{NAMES[id]}</li>}
            />,
        );
        // Opens on the group of the open screen.
        expect(screen.getByTestId("row-shipping")).toBeTruthy();
        expect(screen.queryByTestId("row-loyalty")).toBeNull();
        fireEvent.click(screen.getByTestId("settings-group-sell"));
        expect(screen.getByTestId("row-loyalty")).toBeTruthy();
        fireEvent.change(screen.getByTestId("settings-search"), { target: { value: "أجور" } });
        expect(screen.getByTestId("row-shipping")).toBeTruthy();
        expect(screen.queryByTestId("row-loyalty")).toBeNull();
        fireEvent.change(screen.getByTestId("settings-search"), { target: { value: "ققق" } });
        expect(screen.getByTestId("settings-search-empty")).toBeTruthy();
        fireEvent.click(screen.getByTestId("settings-search-clear"));
        expect(screen.getByTestId("row-loyalty")).toBeTruthy();
    });
});
