import { describe, it, expect, vi, beforeEach } from "vitest";

// The billing lock (Fermi A1) is read from the database: the store is not
// locked unless a test locks it.
const lockState = vi.hoisted(() => ({ locked: false }));
vi.mock("@/lib/billing/lock-refusal", async () => {
    const { NextResponse } = await import("next/server");
    return {
        billingLockRefusal: async () =>
            lockState.locked ? NextResponse.json({ code: "billing_locked" }, { status: 402 }) : null,
    };
});
import { CONTENT_PACKS } from "@/lib/store-templates/content-packs";
import { starterTaxonomy } from "@/lib/starter-store";

/* ─────────────────────────────────────────────────────────────────── */
/* The seed route's starter-taxonomy path: what it accepts, what it      */
/* writes, and what it reports when a write fails.                       */
/* ─────────────────────────────────────────────────────────────────── */

interface Upsert {
    table: string;
    rows: Array<Record<string, unknown>>;
    options: unknown;
}

const state = {
    user: { id: "user-1" } as { id: string } | null,
    seeded: true,
    failTable: null as string | null,
    upserts: [] as Upsert[],
    /** The pack of the default store published at sign-up. */
    signupPack: null as string | null,
    moves: [] as Array<Record<string, unknown>>,
};

function makeFakeSupabase() {
    return {
        auth: { getUser: async () => ({ data: { user: state.user } }) },
        rpc: async () => ({ data: state.seeded, error: null }),
        from(table: string) {
            return {
                select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { pack_id: state.signupPack }, error: null }) }) }),
                update(row: Record<string, unknown>) {
                    const move = { ...row };
                    const chain = {
                        error: null,
                        eq(column: string, value: unknown) {
                            move[column] = value;
                            return chain;
                        },
                    };
                    state.moves.push(move);
                    return chain;
                },
                upsert(rows: Array<Record<string, unknown>>, options: unknown) {
                    state.upserts.push({ table, rows, options });
                    return {
                        select: async () =>
                            state.failTable === table
                                ? { data: null, error: { message: "boom" } }
                                : { data: rows.map((_, i) => ({ id: `${table}-${i}` })), error: null },
                    };
                },
            };
        },
    };
}

vi.mock("@/lib/supabase-server", () => ({ createSupabaseServerClient: async () => makeFakeSupabase() }));

import { POST } from "./route";

const TENANT = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

function post(body: unknown): Promise<Response> {
    return POST(
        new Request("http://localhost/api/store-config-v2/seed", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "http://localhost", "sec-fetch-site": "same-origin" },
            body: JSON.stringify(body),
        }),
    );
}

function bodyFor(packId: string, templateId?: string) {
    const taxonomy = starterTaxonomy(packId, templateId);
    return {
        tenant_id: TENANT,
        config: { schema_version: 2 },
        categories: taxonomy.categories,
        attribute_defs: taxonomy.attribute_defs,
    };
}

beforeEach(() => {
    state.user = { id: "user-1" };
    state.seeded = true;
    state.failTable = null;
    state.upserts = [];
    state.signupPack = null;
    state.moves = [];
    vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/store-config-v2/seed — starter taxonomy", () => {
    it.each(CONTENT_PACKS.map((p) => p.id))("accepts the %s pack's categories and attributes", async (id) => {
        const res = await post(bodyFor(id));
        expect(res.status).toBe(200);
    });

    it("writes the taxonomy under the seeded tenant, skipping rows that already exist", async () => {
        const body = bodyFor("coffee");
        const res = await post(body);
        const json = (await res.json()) as { taxonomy: { categories: number; attribute_defs: number; errors: string[] } };

        const cats = state.upserts.find((u) => u.table === "categories");
        const attrs = state.upserts.find((u) => u.table === "product_attribute_defs");
        expect(cats?.rows.every((r) => r.tenant_id === TENANT)).toBe(true);
        expect(attrs?.rows.every((r) => r.tenant_id === TENANT)).toBe(true);
        expect(cats?.options).toEqual({ onConflict: "tenant_id,slug", ignoreDuplicates: true });
        // A left-out key takes the column default, not NULL (SCHENIDERS-2V).
        expect(attrs?.options).toEqual({ onConflict: "tenant_id,key", ignoreDuplicates: true, defaultToNull: false });
        expect(json.taxonomy).toEqual({
            categories: body.categories.length,
            attribute_defs: body.attribute_defs.length,
            errors: [],
        });
    });

    it("moves the sign-up store's own categories behind the chosen template's", async () => {
        state.signupPack = "electronics";
        const body = bodyFor("electronics", "t2_nightdesk");
        await post(body);
        const { length } = body.categories;
        expect(body.categories.map((c) => c.slug)).toContain("gaming-pcs");
        expect(state.moves[0]).toEqual({ display_order: length, tenant_id: TENANT, slug: "phones", name: "موبايلات" });
        expect(state.moves.map((m) => m.display_order)).toEqual(state.moves.map((_, i) => length + i));
    });

    it("moves nothing when the template keeps the same categories", async () => {
        state.signupPack = "coffee";
        await post(bodyFor("coffee", "souq"));
        expect(state.moves).toEqual([]);
    });

    it("writes no taxonomy when the store already existed", async () => {
        state.seeded = false;
        const res = await post(bodyFor("coffee"));
        expect(res.status).toBe(200);
        expect(state.upserts).toHaveLength(0);
    });

    it("reports a failed write instead of hiding it, and still seeds the store", async () => {
        state.failTable = "product_attribute_defs";
        const res = await post(bodyFor("coffee"));
        const json = (await res.json()) as { seeded: boolean; taxonomy: { errors: string[] } };
        expect(res.status).toBe(200);
        expect(json.seeded).toBe(true);
        expect(json.taxonomy.errors).toEqual(["attribute_defs"]);
    });

    it("refuses an attribute key the table's CHECK would reject", async () => {
        const body = bodyFor("coffee");
        body.attribute_defs = [{ ...body.attribute_defs[0], key: "1roast" }];
        const res = await post(body);
        expect(res.status).toBe(400);
    });
});
