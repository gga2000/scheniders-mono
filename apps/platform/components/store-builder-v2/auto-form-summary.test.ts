import { describe, expect, it } from "vitest";
import { summarizeArrayItem } from "./auto-form-fields";

describe("summarizeArrayItem — repeater row titles", () => {
    it("a live proof slot names the figure it counts", () => {
        expect(summarizeArrayItem({ metric: "completed_orders", label_i18n: { ar: "طلب وصل" } }, "ar")).toBe("طلب وصل · الطلبات المسلّمة");
    });

    it("a stat reads as its number and caption together", () => {
        expect(summarizeArrayItem({ value: "+3,000", label_i18n: { ar: "طلب وصل" } }, "ar")).toBe("+3,000 طلب وصل");
    });

    it("uses the merchant's own words", () => {
        expect(summarizeArrayItem({ title_i18n: { ar: "عطور رجالية", en: "Men" } }, "ar")).toBe("عطور رجالية");
        expect(summarizeArrayItem({ author_name: "Ali" }, "ar")).toBe("Ali");
    });

    it("never shows links, paths or slugs as a row title", () => {
        expect(summarizeArrayItem("https://cdn.example.com/a.jpg", "ar")).toBeNull();
        expect(summarizeArrayItem("summer-sale", "ar")).toBeNull();
        expect(summarizeArrayItem({ label: "/collections/men" }, "ar")).toBeNull();
        expect(summarizeArrayItem({ name: "best_sellers" }, "ar")).toBeNull();
        expect(summarizeArrayItem({ label: "work" }, "ar")).toBeNull();
    });

    it("never names a row by a colour code", () => {
        expect(summarizeArrayItem({ tone: "#f23a12", match: "خضرة، فواكه" }, "ar")).toBe("خضرة، فواكه");
        expect(summarizeArrayItem({ tone: "#fff" }, "ar")).toBeNull();
    });

    it("names a row by its big word before the line under it", () => {
        expect(summarizeArrayItem({ line_i18n: { ar: "وردة تسبق الكيكة." }, word_i18n: { ar: "ميلاد" } }, "ar")).toBe("ميلاد");
    });

    it("reads an item that is itself a translated string", () => {
        expect(summarizeArrayItem({ ar: "كل طلب يجيك وياه تيستر", en: "Every order ships with a tester" }, "ar")).toBe("كل طلب يجيك وياه تيستر");
    });

    it("falls back to any other text the merchant wrote", () => {
        expect(summarizeArrayItem({ slug: "work", caption_i18n: { ar: "للدوام" } }, "ar")).toBe("للدوام");
    });

    it("skips a slug key and keeps looking for readable text", () => {
        expect(summarizeArrayItem({ title_i18n: { en: "men-perfume" }, name: "Men perfume" }, "en")).toBe("Men perfume");
    });
});
