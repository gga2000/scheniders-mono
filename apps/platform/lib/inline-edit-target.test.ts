import { describe, expect, it } from "vitest";
import type { EditTarget, StoreConfigV2 } from "@scheniders/shared";
import { formFieldOf, inlineEditTarget } from "./inline-edit-target";

const config = {
    globals: { header: { id: "head", type: "header", enabled: true, base: { cta_i18n: { ar: "هلا" } } } },
    pages: [
        {
            page_id: "home",
            sections: [
                {
                    id: "hero",
                    type: "hero_image",
                    enabled: true,
                    base: {
                        title_i18n: { ar: "عنوان", en: "Title" },
                        plain: "x",
                        items: [{ label_i18n: { ar: "أول" } }],
                        paragraphs_i18n: { ar: ["١", "٢"] },
                    },
                },
                {
                    id: "ab",
                    type: "hero_image",
                    enabled: true,
                    base: { title_i18n: { ar: "الأصل" }, sub_i18n: { ar: "سطر" } },
                    variants: [{ id: "v", override: { title_i18n: { ar: "للجمهور" } } }],
                },
            ],
        },
    ],
} as unknown as StoreConfigV2;
const home: EditTarget = { kind: "system", page_id: "home" };

describe("inlineEditTarget", () => {
    it("finds a line, a line inside a list item and a header line", () => {
        expect(inlineEditTarget(config, home, "hero", "title_i18n")).toEqual({
            path: ["pages", 0, "sections", 0, "base", "title_i18n"],
            values: { ar: "عنوان", en: "Title" },
        });
        expect(inlineEditTarget(config, home, "hero", "items.0.label_i18n")?.values).toEqual({ ar: "أول" });
        expect(inlineEditTarget(config, home, "head", "cta_i18n")?.path).toEqual(["globals", "header", "base", "cta_i18n"]);
    });

    it("opens a line nobody wrote yet as empty", () => {
        expect(inlineEditTarget(config, home, "hero", "sub_i18n")?.values).toEqual({});
    });

    it("refuses what cannot be typed on the page", () => {
        // Text one audience sees, a list of paragraphs, a missing item, a missing section.
        expect(inlineEditTarget(config, home, "ab", "title_i18n")).toBeNull();
        expect(inlineEditTarget(config, home, "ab", "sub_i18n")).not.toBeNull();
        expect(inlineEditTarget(config, home, "hero", "paragraphs_i18n")).toBeNull();
        expect(inlineEditTarget(config, home, "hero", "plain")).toBeNull();
        expect(inlineEditTarget(config, home, "hero", "items.4.label_i18n")).toBeNull();
        expect(inlineEditTarget(config, home, "gone", "title_i18n")).toBeNull();
    });
});

describe("formFieldOf", () => {
    it("names the form field of a tapped line, and the list for a line of its item", () => {
        expect(formFieldOf("title_i18n")).toBe("title_i18n");
        expect(formFieldOf("contact.title_i18n")).toBe("title_i18n");
        expect(formFieldOf("items[3].label_i18n")).toBe("items");
        expect(formFieldOf("columns[0].links[2].label_i18n")).toBe("columns");
        expect(formFieldOf("")).toBeNull();
    });
});
