import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import type { StoreConfigV2 } from "@scheniders/shared";
import { canonicalConfigJson, changedFields, hasUnpublishedDraft, mergeDraftConfigs } from "./store-draft";

describe("hasUnpublishedDraft", () => {
    it("is false without a draft", () => {
        expect(hasUnpublishedDraft(null, emptyStoreConfigV2())).toBe(false);
    });
    it("is true for a draft on a never-published store", () => {
        expect(hasUnpublishedDraft(emptyStoreConfigV2(), null)).toBe(true);
    });
    it("is false when the draft matches the live store", () => {
        expect(hasUnpublishedDraft(emptyStoreConfigV2(), emptyStoreConfigV2())).toBe(false);
    });
    it("is true when the draft differs", () => {
        const draft = { ...emptyStoreConfigV2(), default_locale: "en" as const };
        const live = { ...emptyStoreConfigV2(), default_locale: "ar" as const };
        expect(hasUnpublishedDraft(draft, live)).toBe(true);
    });
});

describe("sameStoreConfig", () => {
    it("treats an undone empty list as no change", () => {
        const live = emptyStoreConfigV2();
        const draft = { ...live, segments: [] } as typeof live;
        expect(hasUnpublishedDraft(draft, live)).toBe(false);
    });
    it("ignores key order", () => {
        expect(canonicalConfigJson({ a: 1, b: 2 })).toBe(canonicalConfigJson({ b: 2, a: 1 }));
    });
    it("still sees a removed list entry", () => {
        expect(canonicalConfigJson({ x: [1, 2] })).not.toBe(canonicalConfigJson({ x: [1] }));
    });
});

const cfg = (value: unknown): StoreConfigV2 => value as StoreConfigV2;

describe("mergeDraftConfigs", () => {
    const base = cfg({ default_locale: "ar", brand_kit: { identity: { name: "lm", tagline: "kept" }, colors: { primary: "#111" } }, pages: [{ page_id: "home", sections: [1] }] });

    it("takes what the server changed where the editor did not", () => {
        const theirs = cfg({ ...base, brand_kit: { ...base.brand_kit, identity: { name: "Bag House", tagline: "kept", logo_url: "https://x/l.png" } } });
        const mine = cfg({ ...base, default_locale: "en" });
        const merged = mergeDraftConfigs(base, mine, theirs);
        expect(merged.default_locale).toBe("en");
        expect(merged.brand_kit).toEqual({ identity: { name: "Bag House", tagline: "kept", logo_url: "https://x/l.png" }, colors: { primary: "#111" } });
    });

    it("keeps the editor's change next to the server's in the same object", () => {
        const theirs = cfg({ ...base, brand_kit: { ...base.brand_kit, identity: { ...base.brand_kit?.identity, name: "Bag House" } } });
        const mine = cfg({ ...base, brand_kit: { ...base.brand_kit, colors: { primary: "#222" } } });
        const merged = mergeDraftConfigs(base, mine, theirs);
        expect(merged.brand_kit).toEqual({ identity: { name: "Bag House", tagline: "kept" }, colors: { primary: "#222" } });
    });

    it("gives the editor's value when both changed the same field", () => {
        const theirs = cfg({ ...base, default_locale: "ku" });
        const mine = cfg({ ...base, default_locale: "en" });
        expect(mergeDraftConfigs(base, mine, theirs).default_locale).toBe("en");
    });

    it("takes a list whole from the side that changed it", () => {
        const theirs = cfg({ ...base, pages: [{ page_id: "home", sections: [1, 2] }] });
        const untouched = cfg({ ...base, default_locale: "en" });
        expect(mergeDraftConfigs(base, untouched, theirs).pages).toEqual([{ page_id: "home", sections: [1, 2] }]);
        const edited = cfg({ ...base, pages: [{ page_id: "home", sections: [3] }] });
        expect(mergeDraftConfigs(base, edited, theirs).pages).toEqual([{ page_id: "home", sections: [3] }]);
    });

    it("keeps a key the editor removed and one the server removed", () => {
        const noTagline = cfg({ ...base, brand_kit: { ...base.brand_kit, identity: { name: "lm" } } });
        const noColors = cfg({ ...base, brand_kit: { identity: base.brand_kit?.identity } });
        const merged = mergeDraftConfigs(base, noTagline, noColors);
        expect(merged.brand_kit).toEqual({ identity: { name: "lm" } });
    });

    it("is the editor's copy when the server did not move, and the server's when the editor did not", () => {
        const mine = cfg({ ...base, default_locale: "en" });
        expect(mergeDraftConfigs(base, mine, base)).toEqual(mine);
        expect(mergeDraftConfigs(base, base, mine)).toEqual(mine);
    });

    it("takes a look put on the store meanwhile whole, and keeps the editor's other edits", () => {
        const dressed = (look: string, colour: string, part: string) => ({
            template: { direction_id: look, version: 1 },
            brand_kit: { identity: { name: "lm" }, colors: { primary: colour } },
            pages: [{ page_id: "home", sections: [part] }],
            globals: { header: `${look} header`, footer: `${look} footer`, newsletter_popup: "off" },
        });
        const before = cfg(dressed("kids", "#111", "kids hero"));
        const theirs = cfg(dressed("t2_volt", "#222", "volt hero"));
        const mine = cfg({
            ...before,
            brand_kit: { identity: { name: "Bag House" }, colors: { primary: "#f00" } },
            pages: [{ page_id: "home", sections: ["kids hero, edited"], meta: { title: { ar: "عنوان" } } }],
            globals: { ...before.globals, footer: "kids footer, edited", newsletter_popup: "on" },
        });
        expect(mergeDraftConfigs(before, mine, theirs)).toEqual({
            template: { direction_id: "t2_volt", version: 1 },
            brand_kit: { identity: { name: "Bag House" }, colors: { primary: "#222" } },
            pages: [{ page_id: "home", sections: ["volt hero"], meta: { title: { ar: "عنوان" } } }],
            globals: { header: "t2_volt header", footer: "t2_volt footer", newsletter_popup: "on" },
        });
    });

    it("merges into a part the editor's base did not have", () => {
        const bare = cfg({ default_locale: "ar" });
        const theirs = cfg({ default_locale: "ar", brand_kit: { identity: { name: "A" } } });
        const mine = cfg({ default_locale: "ar", brand_kit: { colors: { primary: "#222" } } });
        expect(mergeDraftConfigs(bare, mine, theirs).brand_kit).toEqual({ identity: { name: "A" }, colors: { primary: "#222" } });
    });
});

describe("changedFields", () => {
    it("lists the leaves that differ, walking objects and taking lists whole", () => {
        const from = { a: { b: 1, c: [1, 2] }, d: "x" };
        const to = { a: { b: 2, c: [1, 2, 3] }, d: "x", e: { f: true } };
        expect(changedFields(from, to)).toEqual([
            { path: ["a", "b"], value: 2 },
            { path: ["a", "c"], value: [1, 2, 3] },
            { path: ["e"], value: { f: true } },
        ]);
    });
    it("says a removed key with undefined", () => {
        expect(changedFields({ a: { b: 1 } }, { a: {} })).toEqual([{ path: ["a", "b"], value: undefined }]);
    });
    it("is empty for equal values, whatever the key order", () => {
        expect(changedFields({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 })).toEqual([]);
    });
});
