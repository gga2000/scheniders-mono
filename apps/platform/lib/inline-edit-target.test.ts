import { describe, expect, it } from "vitest";
import { setAtPath, type EditTarget, type StoreConfigV2 } from "@scheniders/shared";
import { formFieldOf, inlineEditTarget, putBackPatch, typedLinePatch } from "./inline-edit-target";

const hero = { title_i18n: { ar: "عنوان", en: "Title" }, subtitle_i18n: { ar: "سطر" }, cta_href: "/products" };
const cards = {
    items: [{ icon: "star", title_i18n: { ar: "أول" }, body_i18n: { ar: "نص" } }],
    columns: 2,
};
// A hero still holding words the platform has since replaced.
const seeded = { headline_i18n: { ar: "طازج، يوصل اليوم", en: "Fresh, delivered today" }, sub_i18n: { ar: "سطر" } };

const config = {
    globals: {
        footer: { id: "foot", type: "site_footer", enabled: true, base: { newsletter: { show: true }, tagline_i18n: { ar: "هلا" } } },
    },
    pages: [
        { page_id: "product", sections: [] },
        {
            page_id: "home",
            sections: [
                { id: "hero", type: "hero_image", enabled: true, base: hero },
                { id: "cards", type: "feature_grid", enabled: true, base: cards },
                { id: "old", type: "hero_card_float", enabled: true, base: seeded },
                {
                    id: "ab",
                    type: "hero_image",
                    enabled: true,
                    base: hero,
                    variants: [{ id: "v", override: { title_i18n: { ar: "للجمهور" } } }],
                },
            ],
        },
    ],
    custom_pages: [
        { id: "c1", slug: "about", sections: [{ id: "mine", type: "hero_image", enabled: true, base: hero }] },
    ],
} as unknown as StoreConfigV2;
const home: EditTarget = { kind: "system", page_id: "home" };

const words = (section_id: string, field_path: string, target: EditTarget = home) =>
    inlineEditTarget(config, target, section_id, field_path)?.values;
const typed = (section_id: string, field_path: string, values: { ar?: string; en?: string }, target: EditTarget = home) =>
    typedLinePatch(config, target, { section_id, field_path, values });

describe("inlineEditTarget", () => {
    it("finds a line, a line inside a list item, a footer line and one on the shop's own page", () => {
        expect(words("hero", "title_i18n")).toEqual({ ar: "عنوان", en: "Title" });
        expect(words("cards", "items[0].title_i18n")).toEqual({ ar: "أول" });
        expect(words("foot", "tagline_i18n")).toEqual({ ar: "هلا" });
        expect(words("mine", "title_i18n", { kind: "custom", id: "c1" })).toEqual({ ar: "عنوان", en: "Title" });
    });

    it("opens a line nobody wrote yet as empty, and an old one with the words the page shows", () => {
        expect(words("hero", "eyebrow_i18n")).toEqual({});
        expect(words("foot", "newsletter.copy_i18n")).toEqual({});
        expect(words("old", "headline_i18n")).toEqual({ ar: "كل شي لسفرتك", en: "Everything for your table" });
    });

    it("refuses what cannot be typed on the page", () => {
        // Words one audience sees; the rest of that section can be typed.
        expect(words("ab", "title_i18n")).toBeUndefined();
        expect(words("ab", "subtitle_i18n")).toEqual({ ar: "سطر" });
        // A list, a link, a field the section does not have, and items and sections that are gone.
        expect(words("cards", "items")).toBeUndefined();
        expect(words("hero", "cta_href")).toBeUndefined();
        expect(words("hero", "heading_i18n")).toBeUndefined();
        expect(words("cards", "items[4].title_i18n")).toBeUndefined();
        expect(words("gone", "title_i18n")).toBeUndefined();
        expect(words("hero", "")).toBeUndefined();
    });
});

describe("typedLinePatch", () => {
    it("writes the line's own text, and keeps the languages nobody typed in", () => {
        expect(typed("hero", "title_i18n", { ar: "جديد" })).toEqual({
            path: ["pages", 1, "sections", 0, "base", "title_i18n"],
            value: { ar: "جديد", en: "Title" },
        });
        expect(typed("foot", "tagline_i18n", { ar: "أهلا", en: "Hello" })).toEqual({
            path: ["globals", "footer", "base", "tagline_i18n"],
            value: { ar: "أهلا", en: "Hello" },
        });
        expect(typed("mine", "title_i18n", { en: "New" }, { kind: "custom", id: "c1" })?.path).toEqual([
            "custom_pages", 0, "sections", 0, "base", "title_i18n",
        ]);
    });

    it("writes a line nobody wrote yet as a whole text", () => {
        expect(typed("hero", "eyebrow_i18n", { ar: "جديد" })).toEqual({
            path: ["pages", 1, "sections", 0, "base", "eyebrow_i18n"],
            value: { ar: "جديد" },
        });
    });

    it("saves an old section on top of the words the merchant saw", () => {
        const patch = typed("old", "sub_i18n", { ar: "جديد" });
        expect(patch).toEqual({
            path: ["pages", 1, "sections", 2, "base"],
            value: { headline_i18n: { ar: "كل شي لسفرتك", en: "Everything for your table" }, sub_i18n: { ar: "جديد" } },
        });
    });

    it("writes nothing for a line that is gone", () => {
        expect(typed("cards", "items[4].title_i18n", { ar: "جديد" })).toBeNull();
        expect(typed("gone", "title_i18n", { ar: "جديد" })).toBeNull();
    });
});

describe("putBackPatch", () => {
    it("puts the section back as it was stored, old words and unset fields included", () => {
        for (const [id, field] of [["old", "sub_i18n"], ["hero", "eyebrow_i18n"]] as const) {
            const stored = inlineEditTarget(config, home, id, field)!.stored;
            const typing = typed(id, field, { ar: "جديد" })!;
            const after = setAtPath(config, typing.path, typing.value);
            const back = putBackPatch(after, home, id, stored)!;
            expect(setAtPath(after, back.path, back.value)).toEqual(config);
        }
        expect(putBackPatch(config, home, "gone", {})).toBeNull();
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
