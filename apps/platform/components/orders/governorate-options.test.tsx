// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, cleanup } from "@testing-library/react";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { GovernorateOptions } from "./governorate-options";
import { LanguageContext } from "@/components/providers/language-provider";
import { GOVERNORATES, getGovernorateSelectOptions, getGovernoratesInPickOrder } from "@/lib/address-validator";
import type { Locale } from "@/lib/i18n";

afterEach(cleanup);

describe("getGovernorateSelectOptions", () => {
    const options = getGovernorateSelectOptions("ar");

    it("lists all 18 governorates with no number in front of a name", () => {
        expect(options).toHaveLength(18);
        for (const option of options) expect(option.label).not.toMatch(/^\s*\d/);
    });

    it("starts every label with the governorate's own name, so typing the name jumps to it", () => {
        for (const option of options) expect(option.label.startsWith(option.value)).toBe(true);
    });

    it("keeps the capital in parentheses where people say the capital", () => {
        const label = (code: string) => options.find((o) => o.code === code)?.label;
        expect(label("NAS")).toBe("ذي قار (الناصرية)");
        expect(label("DWN")).toBe("القادسية (الديوانية)");
        expect(label("KOT")).toBe("واسط (الكوت)");
        // A governorate called by its own name has nothing in parentheses.
        expect(label("BGD")).toBe("بغداد");
        expect(label("BAS")).toBe("البصرة");
    });

    it("lists them in the shop's checkout order: Baghdad and Basra first", () => {
        expect(options.map((o) => o.code)).toEqual(IRAQ_GOVERNORATES.map((g) => g.oms_code));
        expect(options.slice(0, 2).map((o) => o.label)).toEqual(["بغداد", "البصرة"]);
    });

    it("covers exactly the governorates address detection knows", () => {
        const known = new Set(GOVERNORATES.map((g) => g.code));
        expect(new Set(options.map((o) => o.code))).toEqual(known);
        expect(getGovernoratesInPickOrder()).toHaveLength(known.size);
    });

    it("submits the bare Arabic name in every language, as orders.city stores it", () => {
        const english = getGovernorateSelectOptions("en");
        expect(english.map((o) => o.value)).toEqual(options.map((o) => o.value));
        expect(english.find((o) => o.code === "NAS")?.value).toBe("ذي قار");
        expect(new Set(options.map((o) => o.code)).size).toBe(18);
    });

    it("names them in English for the English app, capital included", () => {
        const english = getGovernorateSelectOptions("en");
        const label = (code: string) => english.find((o) => o.code === code)?.label;
        expect(label("BGD")).toBe("Baghdad");
        expect(label("NAS")).toBe("Dhi Qar (Nasiriyah)");
        expect(label("MOS")).toBe("Nineveh (Mosul)");
        for (const option of english) expect(option.label).toMatch(/^[A-Za-z]/);
    });
});

function renderOptions(language: Locale) {
    return render(
        <LanguageContext.Provider value={{ language, setLanguage: () => {}, t: (key: string) => key }}>
            <select>
                <GovernorateOptions />
            </select>
        </LanguageContext.Provider>,
    );
}

describe("GovernorateOptions", () => {
    it.each<Locale>(["ar", "en"])("renders the shared option list in %s", (language) => {
        const { container } = renderOptions(language);
        const rendered = Array.from(container.querySelectorAll("option")).map((o) => [o.value, o.textContent]);
        expect(rendered).toEqual(getGovernorateSelectOptions(language).map((o) => [o.value, o.label]));
    });
});

describe("new-order and edit-order modals share one governorate list", () => {
    // Rendering either modal needs auth/query providers; the drift we guard against is
    // a modal going back to its own inline `.map` of governorates, which is visible in source.
    const files = ["create-order/create-order-customer-section.tsx", "order-customer-card.tsx"];

    it.each(files)("%s renders <GovernorateOptions /> for the city select", (file) => {
        const source = readFileSync(path.join(__dirname, file), "utf8");
        expect(source).toContain("<GovernorateOptions />");
        expect(source).not.toMatch(/governorates\.map\(\(gov, index\)/);
        expect(source).not.toMatch(/value=\{gov\.nameAr\}/);
    });
});
