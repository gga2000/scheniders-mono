import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ORDER_CATALOGUE_MAX_LINES } from "./order-catalogue";
import { loadShopCatalogue } from "./shop-catalogue";

/** A products query that records each step and answers with `rows`. */
function fakeDb(rows: unknown[], error: { message: string } | null = null) {
    const steps: unknown[][] = [];
    const query = {
        select: (columns: string) => (steps.push(["select", columns]), query),
        eq: (column: string, value: unknown) => (steps.push(["eq", column, value]), query),
        not: (column: string, operator: string, value: unknown) => (steps.push(["not", column, operator, value]), query),
        order: (column: string, options?: unknown) => (steps.push(["order", column, options]), query),
        limit: async (count: number) => (steps.push(["limit", count]), { data: rows, error }),
    };
    const db = { from: (table: string) => (steps.push(["from", table]), query) };
    return { db: db as unknown as SupabaseClient, steps };
}

describe("loadShopCatalogue", () => {
    it("reads only the store's active products for sale, newest first, never their cost", async () => {
        const { db, steps } = fakeDb([]);
        await loadShopCatalogue(db, "t1");
        expect(steps).toEqual([
            ["from", "products"],
            ["select", expect.any(String)],
            ["eq", "tenant_id", "t1"],
            ["not", "is_archived", "is", true],
            ["eq", "is_supply", false],
            ["order", "is_filler", { ascending: true }],
            ["order", "created_at", { ascending: false }],
            ["order", "id", undefined],
            ["limit", ORDER_CATALOGUE_MAX_LINES],
        ]);
        const columns = String(steps[1][1]);
        expect(columns).not.toMatch(/cost/);
        expect(columns).toContain("variants:product_variants(");
    });

    it("lists each size on sale, at its price, and drops a row it cannot read", async () => {
        const { db } = fakeDb([
            {
                id: "shirt", name: "تيشيرت", short_name: null, price: "15000", image_url: null, tag_color: null,
                is_archived: false, is_supply: false, is_filler: false,
                variants: [
                    { id: "l", name: "L", price: "17000.00", image_url: null, is_enabled: true, display_order: 1 },
                    { id: "s", name: "S", price: null, image_url: null, is_enabled: null, display_order: 0 },
                    { id: "xl", name: "XL", price: 17000, image_url: null, is_enabled: false, display_order: 2 },
                ],
            },
            { id: "broken", name: "بلا سعر", price: "غالي" },
            { id: "cap", name: "كاب", price: 8000, variants: null },
        ]);
        const lines = await loadShopCatalogue(db, "t1");
        expect(lines.map((line) => [line.label, line.variant?.price ?? line.product.price])).toEqual([
            ["تيشيرت - S", 15000],
            ["تيشيرت - L", 17000],
            ["كاب", 8000],
        ]);
    });

    it("throws when the products cannot be read", async () => {
        const { db } = fakeDb([], { message: "permission denied" });
        await expect(loadShopCatalogue(db, "t1")).rejects.toMatchObject({ message: "permission denied" });
    });
});
