import { describe, expect, it, vi } from "vitest";

const calls: unknown[][] = [];
vi.mock("@/lib/supabase", () => {
    const chain = {
        upsert: (rows: unknown, opts: unknown) => (calls.push(["upsert", rows, opts]), Promise.resolve({ error: null })),
        delete: () => ({
            eq: (col: string, v: unknown) => ({
                in: (col2: string, ids: unknown) => (calls.push(["delete", col, v, col2, ids]), Promise.resolve({ error: null })),
            }),
        }),
    };
    return { supabase: { from: () => chain } };
});
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({}) }));

import { saveProductAttributeValues } from "./use-product-attribute-values";

describe("saveProductAttributeValues", () => {
    it("sets values in one upsert and takes cleared specs off in one delete", async () => {
        await saveProductAttributeValues("p1", "t1", { season: "summer", family: null, meters: 8 });
        expect(calls).toEqual([
            [
                "upsert",
                [
                    { product_id: "p1", attribute_def_id: "season", tenant_id: "t1", value: "summer" },
                    { product_id: "p1", attribute_def_id: "meters", tenant_id: "t1", value: 8 },
                ],
                { onConflict: "product_id,attribute_def_id" },
            ],
            ["delete", "product_id", "p1", "attribute_def_id", ["family"]],
        ]);
    });
});
