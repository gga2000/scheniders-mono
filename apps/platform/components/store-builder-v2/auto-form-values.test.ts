// What the store editor writes must be something the section takes. A value
// its schema refuses hides the whole section from the store, so "Add" on a
// list used to take the section away until every required field of the new
// item was filled.

import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { SECTIONS_MANIFEST } from "@/lib/sections-manifest";
import { defaultValueForField } from "./auto-form-fields";
import { inferField } from "./auto-form-schema";

/** Settings the platform fills, not the merchant: ids and keys that must
 *  point at something real. */
const WIRED_BY_THE_PLATFORM = [
    "product_reviews.theme_words",
    "product_reviews.review_curation",
    "faq_contact_split.product_faq",
    "pdp_direct_order.scent_journey",
    "pdp_direct_order.scent_card",
];

/** Every list a merchant can add to, with a fresh item. */
function freshItems(): { path: string; element: z.ZodType<unknown>; item: unknown }[] {
    const out: { path: string; element: z.ZodType<unknown>; item: unknown }[] = [];
    const walk = (path: string, schema: z.ZodType<unknown>): void => {
        if (WIRED_BY_THE_PLATFORM.includes(path)) return;
        const { field } = inferField(schema);
        if (field.kind === "object") {
            for (const [key, inner] of Object.entries(field.shape)) walk(`${path}.${key}`, inner);
        } else if (field.kind === "array") {
            out.push({ path, element: field.element, item: defaultValueForField(inferField(field.element).field) });
            walk(`${path}[]`, field.element);
        }
    };
    for (const entry of SECTIONS_MANIFEST) walk(entry.type, entry.schema);
    return out;
}

describe("defaultValueForField", () => {
    it("gives every list of every section a new item the section takes", () => {
        const items = freshItems();
        expect(items.length).toBeGreaterThan(60);
        const refused = items.filter(({ element, item }) => !element.safeParse(item).success).map((i) => i.path);
        expect(refused).toEqual([]);
    });
});
