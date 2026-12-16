import { describe, expect, it } from "vitest";
import { labelBrandFromSettings } from "./use-label-brand";

const store = { name: "متجر شنايدرز", whatsappNumber: "07700000000" };
const linked = { primeLinked: true, shopLogo: "data:image/png;base64,AAAA", store };

describe("labelBrandFromSettings", () => {
    it("prints the shop's line and the packing slip, nothing else, for a shop that switched nothing on", () => {
        expect(labelBrandFromSettings({}, { primeLinked: false, shopLogo: null, store })).toEqual({
            primeLogo: false,
            shopLogo: null,
            shop: { name: "متجر شنايدرز", phone: "07700000000" },
            warnings: [],
            ownWarning: "",
            rule: null,
            customerNote: "",
            packingSlip: true,
        });
    });

    it("leaves the packing slip off when the shop turned it off", () => {
        expect(labelBrandFromSettings({ packing_slip: false }, linked).packingSlip).toBe(false);
    });

    it("leaves the shop's line off, or its number, when the shop says so", () => {
        expect(labelBrandFromSettings({ shop_line: false }, linked).shop).toBeNull();
        expect(labelBrandFromSettings({ shop_phone: false }, linked).shop).toEqual({ name: "متجر شنايدرز", phone: "" });
        expect(labelBrandFromSettings({ shop_phone_number: " 07811112222 " }, linked).shop?.phone).toBe("07811112222");
        expect(labelBrandFromSettings({}, { ...linked, store: null }).shop).toBeNull();
    });

    it("reads the old fragile switch as glass until warnings are picked", () => {
        expect(labelBrandFromSettings({ fragile_warning: true }, linked).warnings).toEqual(["glass"]);
        expect(labelBrandFromSettings({ fragile_warning: true, label_warnings: ["cool"] }, linked).warnings).toEqual(["cool"]);
    });

    it("keeps known warnings only, once each, at most three", () => {
        expect(labelBrandFromSettings({ label_warnings: ["glass", "nope", "glass", "cool", "up", "dry"] }, linked).warnings).toEqual(["glass", "cool", "up"]);
    });

    it("uses the rule's own words until the shop types its own", () => {
        expect(labelBrandFromSettings({ no_open_warning: true }, linked).rule).toEqual({ kind: "noopen", text: "يمنع فتح الطرد منعاً باتاً", subtext: "" });
        expect(labelBrandFromSettings({ no_open_warning: true, no_open_kind: "tryon" }, linked).rule).toEqual({
            kind: "tryon",
            text: "يُسمح بالقياس",
            subtext: "القياس قدام المندوب، وإذا ما ناسب يرجع وياه",
        });
        expect(labelBrandFromSettings({ no_open_warning: true, no_open_kind: "tryon", no_open_subtext: "" }, linked).rule?.subtext).toBe("");
        expect(
            labelBrandFromSettings({ no_open_warning: true, no_open_text: "  يمنع فتح العطر ", no_open_subtext: "الفحص بالعينة" }, linked).rule,
        ).toEqual({ kind: "noopen", text: "يمنع فتح العطر", subtext: "الفحص بالعينة" });
        expect(labelBrandFromSettings({ no_open_warning: false, no_open_text: "x" }, linked).rule).toBeNull();
        expect(labelBrandFromSettings({ no_open_warning: true, no_open_kind: "bogus" }, linked).rule?.kind).toBe("noopen");
    });

    it("cuts saved text to what Settings allows, so the label keeps its lines", () => {
        const brand = labelBrandFromSettings(
            { customer_note: "ب".repeat(200), no_open_warning: true, no_open_text: "ا".repeat(80), own_warning: "ت".repeat(40) },
            linked,
        );
        expect(brand.customerNote).toHaveLength(55);
        expect(brand.rule?.text).toHaveLength(40);
        expect(brand.ownWarning).toHaveLength(18);
    });

    it("prints the shop logo only when the shop switched it on", () => {
        expect(labelBrandFromSettings({ shop_logo: true }, linked).shopLogo).toBe(linked.shopLogo);
        expect(labelBrandFromSettings({ shop_logo: false }, linked).shopLogo).toBeNull();
    });
});
