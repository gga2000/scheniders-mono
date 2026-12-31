import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { schenidersSignatureTemplate } from "@/lib/store-templates/scheniders-signature";
import { oneProductTemplate } from "@/lib/store-templates/one-product";
import { souqTemplate } from "@/lib/store-templates/souq";
import { beautyTemplate } from "@/lib/store-templates/beauty";
import { boutiqueTemplate } from "@/lib/store-templates/boutique";
import { menuTemplate } from "@/lib/store-templates/menu";
import { showroomTemplate } from "@/lib/store-templates/showroom";
import { giftsTemplate } from "@/lib/store-templates/gifts";
import { kidsTemplate } from "@/lib/store-templates/kids";
import { bookingTemplate } from "@/lib/store-templates/booking";
import { LOOK_TEMPLATES, OWN_SHOP_TEMPLATES } from "@/lib/store-templates";
import { LOOK_SECTION_FIELDS } from "@/lib/look-field-labels";
import {
    humanizeFieldKey,
    resolveEnumValueLabel,
    resolveFieldHelp,
    resolveFieldLabel,
} from "@/lib/section-field-meta";

/** Keys of a localized-text object; the form shows them as locale tabs, not labels. */
const LOCALE_KEYS = new Set(["en", "ar", "ku"]);

/** Wrappers the form sees through to reach a field's real shape. */
const WRAPPERS = new Set([
    "optional",
    "nullable",
    "default",
    "catch",
    "readonly",
    "pipe",
    "prefault",
    "nonoptional",
]);

interface ZodDefLike {
    type: string;
    innerType?: unknown;
    in?: unknown;
    shape?: Record<string, unknown>;
    element?: unknown;
    entries?: Record<string, string>;
}

function defOf(schema: unknown): ZodDefLike | undefined {
    const s = schema as { _zod?: { def?: ZodDefLike } } | undefined;
    return s?._zod?.def;
}

function unwrap(schema: unknown): ZodDefLike | undefined {
    let d = defOf(schema);
    while (d && WRAPPERS.has(d.type)) d = defOf(d.innerType ?? d.in);
    return d;
}

function collect(schema: unknown, fields: Set<string>, options: Set<string>): void {
    const d = unwrap(schema);
    if (!d) return;
    if (d.type === "object" && d.shape) {
        for (const [key, child] of Object.entries(d.shape)) {
            if (!LOCALE_KEYS.has(key)) fields.add(key);
            collect(child, fields, options);
        }
    } else if (d.type === "array") {
        collect(d.element, fields, options);
    } else if (d.type === "enum" && d.entries) {
        for (const v of Object.values(d.entries)) options.add(v);
    }
}

function templateSectionTypes(): string[] {
    const types = new Set<string>();
    for (const tpl of [schenidersSignatureTemplate, oneProductTemplate, souqTemplate, beautyTemplate, boutiqueTemplate, menuTemplate, showroomTemplate, giftsTemplate, kidsTemplate, bookingTemplate, ...LOOK_TEMPLATES, ...OWN_SHOP_TEMPLATES]) {
        for (const sections of Object.values(tpl.pages)) {
            for (const s of sections ?? []) types.add(s.type);
        }
        for (const g of Object.values(tpl.globals)) if (g) types.add(g.type);
    }
    return [...types].sort();
}

describe("section field labels — signature, one-product, souq, beauty, boutique, menu, showroom and gifts template sections", () => {
    const fields = new Set<string>();
    const options = new Set<string>();
    for (const type of templateSectionTypes()) {
        const def = getSection(type as never) as { schema?: unknown } | undefined;
        collect(def?.schema, fields, options);
    }

    it("finds the template's fields (guards the schema walk itself)", () => {
        expect(fields.size).toBeGreaterThan(100);
        expect(options.size).toBeGreaterThan(30);
    });

    it("every field has a real Arabic label, not the English key", () => {
        const missing = [...fields].filter(
            (k) => resolveFieldLabel(undefined, k, "ar") === humanizeFieldKey(k),
        );
        expect(missing).toEqual([]);
    });

    it("every option has a real Arabic label, not the English value", () => {
        const missing = [...options].filter(
            (v) => resolveEnumValueLabel(v, "ar") === humanizeFieldKey(v),
        );
        expect(missing).toEqual([]);
    });
});

describe("the looks' own words for a section's fields", () => {
    const fieldsOf = (type: string): string[] => {
        const fields = new Set<string>();
        collect(getSection(type)?.schema, fields, new Set());
        return [...fields].map((key) => key.replace(/_i18n$/, ""));
    };

    it.each(Object.entries(LOOK_SECTION_FIELDS))("%s: only for fields it has, in every language", (type, words) => {
        expect(Object.keys(words).filter((key) => !fieldsOf(type).includes(key))).toEqual([]);
        for (const { label, help } of Object.values(words)) {
            for (const said of [label, help]) if (said) expect(Object.values(said).filter((s) => s.trim())).toHaveLength(3);
        }
    });

    it("tells a merchant where an empty list or photo gets its content from", () => {
        expect(resolveFieldLabel("setup_builder", "items", "ar")).toBe("القطع");
        expect(resolveFieldHelp("setup_builder", "items", "ar")).toContain("تصنيفات متجرك");
        expect(resolveFieldHelp("bento_links", "label_i18n", "en")).toContain("name of the category");
    });
});
