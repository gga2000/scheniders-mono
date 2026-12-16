import { describe, expect, it } from "vitest";
import { LABEL_NO_OPEN_TEXT, LABEL_RULES } from "@/lib/dispatch-label";
import { parcelMarks, productLabelRule, productLabelWarnings } from "@/lib/label-marks";

const shop = {
    warnings: ["glass" as const],
    ownWarning: "",
    rule: { kind: "noopen" as const, text: "يمنع فتح علبة العطر", subtext: "الفحص من خلال العينة" },
};
const perfume = { name: "انفوي", product_id: "perfume" };
const shirt = { name: "تيشيرت قطن", product_id: "shirt" };

describe("saved product marks", () => {
    it("keeps known warnings once, at most three, and null as follow the shop", () => {
        expect(productLabelWarnings(null)).toBeNull();
        expect(productLabelWarnings([])).toEqual([]);
        expect(productLabelWarnings(["cool", "x", "cool", "up", "dry", "heavy"])).toEqual(["cool", "up", "dry"]);
    });
    it("reads a known rule, none, or follow the shop", () => {
        expect(productLabelRule("tryon")).toBe("tryon");
        expect(productLabelRule("none")).toBe("none");
        expect(productLabelRule("x")).toBeNull();
        expect(productLabelRule(null)).toBeNull();
    });
});

// Ali 2026-12-16 (label board w3 + r1): marks follow the product.
describe("parcelMarks", () => {
    it("prints the shop's marks when no product sets its own", () => {
        expect(parcelMarks([perfume, shirt], {}, shop)).toEqual({ warnings: shop.warnings, rule: shop.rule });
        expect(parcelMarks([perfume], undefined, shop)).toEqual({ warnings: shop.warnings, rule: shop.rule });
    });

    it("gives a t-shirt-only parcel no tape and no rule box", () => {
        const book = { shirt: { warnings: [], rule: "none" as const } };
        expect(parcelMarks([shirt], book, shop)).toEqual({ warnings: [], rule: null });
    });

    it("a parcel with perfume and a t-shirt keeps the perfume's marks", () => {
        const book = { shirt: { warnings: [], rule: "none" as const } };
        expect(parcelMarks([perfume, shirt], book, shop)).toEqual({ warnings: ["glass"], rule: shop.rule });
    });

    it("joins the warnings of every product, shop order first, at most three", () => {
        const book = { perfume: { warnings: ["cool" as const, "glass" as const], rule: null }, shirt: { warnings: ["dry" as const, "heavy" as const], rule: null } };
        expect(parcelMarks([perfume, shirt], book, shop).warnings).toEqual(["glass", "cool", "dry"]);
    });

    it("the strictest rule wins, and the second line names the milder product", () => {
        const book = { shirt: { warnings: [], rule: "tryon" as const } };
        expect(parcelMarks([perfume, shirt], book, shop).rule).toEqual({
            kind: "noopen",
            text: "يمنع فتح علبة العطر",
            subtext: "تيشيرت قطن: يُسمح بقياسه قدام المندوب",
        });
    });

    it("a product's own rule that the shop does not use prints with its preset words", () => {
        const book = { shirt: { warnings: null, rule: "tryon" as const } };
        expect(parcelMarks([shirt], book, { ...shop, rule: null }).rule).toEqual({ kind: "tryon", text: LABEL_RULES.tryon.text, subtext: LABEL_RULES.tryon.subtext });
        const noShopRule = { perfume: { warnings: null, rule: "noopen" as const } };
        expect(parcelMarks([perfume], noShopRule, { ...shop, rule: null }).rule?.text).toBe(LABEL_NO_OPEN_TEXT);
    });

    it("drops «own» when the shop has no words for it", () => {
        const book = { perfume: { warnings: ["own" as const, "cool" as const], rule: "own" as const } };
        expect(parcelMarks([perfume], book, shop)).toEqual({ warnings: ["cool"], rule: null });
        expect(parcelMarks([perfume], book, { ...shop, ownWarning: "حار" }).warnings).toEqual(["cool", "own"]);
    });

    it("counts a line with no product id with the shop's marks", () => {
        const book = { shirt: { warnings: [], rule: "none" as const } };
        expect(parcelMarks([shirt, { name: "شي يدوي", product_id: null }], book, shop)).toEqual({ warnings: ["glass"], rule: shop.rule });
    });
});
