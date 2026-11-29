import { beforeEach, describe, expect, it, vi } from "vitest";
import type { McpServer } from "@modelcontextprotocol/server";
import { fakeDb } from "@/lib/mcp/__fixtures__/fake-db";
import type { McpCaller } from "@/lib/mcp/caller";

const resolveMcpCaller = vi.fn();
vi.mock("@/lib/mcp/caller", () => ({ resolveMcpCaller: (...a: unknown[]) => resolveMcpCaller(...a) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
// The price confirm token is signed with a key derived from the service key.
vi.mock("@/lib/env", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/lib/env")>();
    return { ...real, env: { ...real.env, SUPABASE_SERVICE_ROLE_KEY: "test-service-key" } };
});
// A token is spent on the rate-limit counter: one use per token.
const counts = vi.hoisted(() => new Map<string, number>());
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: async (key: string, limit: number) => {
        const used = (counts.get(key) ?? 0) + 1;
        counts.set(key, used);
        return { allowed: used <= limit, remaining: Math.max(0, limit - used), resetAt: null, retryAfterSeconds: 0 };
    },
}));
// The store's permission rule (member_has_permission): role defaults, unless a
// test switches a permission off for the caller.
const memberHasPermission = vi.fn(async (member: { role: string }) => member.role !== "viewer");
vi.mock("@/lib/auth/member-has-permission", () => ({
    memberHasPermission: (...a: [{ role: string }]) => memberHasPermission(...a),
}));

import { registerCatalogWriteTools } from "./catalog-write";

type Handler = (args: Record<string, unknown>, ctx: unknown) => Promise<{ content: { text: string }[]; isError?: boolean }>;

const STORE = "tenant-a";
const OTHER = "tenant-b";
const SERUM = "11111111-1111-4111-8111-111111111111";
const FOREIGN = "22222222-2222-4222-8222-222222222222";
const TEE = "33333333-3333-4333-8333-333333333333";

let env: ReturnType<typeof fakeDb>;
const rpcCalls: { name: string; args: Record<string, unknown> }[] = [];

function tools(): Record<string, Handler> {
    const registered: Record<string, Handler> = {};
    const server = { registerTool: (name: string, _c: unknown, cb: Handler) => void (registered[name] = cb) } as unknown as McpServer;
    registerCatalogWriteTools(server);
    return registered;
}

function asCaller(role: McpCaller["role"] = "admin", userId = "u1") {
    resolveMcpCaller.mockResolvedValue({
        ok: true,
        caller: { userId, email: null, displayName: "Ali", tenantId: STORE, role, clientId: "c", db: env.db, token: "t" },
    });
}

const call = async (name: string, args: Record<string, unknown>) => {
    const res = await tools()[name](args, {});
    return { text: res.content[0].text, isError: res.isError === true };
};

const product = (id: string, tenant: string, name: string, extra: Record<string, unknown> = {}) => ({
    id, tenant_id: tenant, name, sku: null, price: 25000, compare_at_price: null, stock_quantity: 10, reserved_quantity: 2, open_box_quantity: 4,
    website_price: null, is_visible: true, is_archived: false, is_supply: false, ...extra,
});

beforeEach(() => {
    vi.clearAllMocks();
    counts.clear();
    rpcCalls.length = 0;
    const stockRpc = (name: string) => (args: Record<string, unknown>) => {
        rpcCalls.push({ name, args });
        if (name === "set_counted_stock") return args.p_counted as never;
        // One open box sits on a confirmed order, so one less is left to sell.
        if (name === "set_counted_open_box") return ((args.p_counted as number) - 1) as never;
        return 15 as never;
    };
    env = fakeDb(
        {
            products: [
                product(SERUM, STORE, "Vitamin C Serum", { sku: "SR-1" }),
                product(FOREIGN, OTHER, "Vitamin C Serum"),
                product(TEE, STORE, "T-shirt"),
            ],
            product_variants: [
                { id: "v-red", product_id: TEE, tenant_id: STORE, name: "Red", sku: null, price: null, compare_at_price: null, stock_quantity: 3, reserved_quantity: 0, is_enabled: true },
            ],
            product_price_history: [],
            product_activity_log: [],
            blacklist: [],
            activity_logs: [],
        },
        {
            adjust_product_stock: stockRpc("adjust_product_stock"),
            set_counted_stock: stockRpc("set_counted_stock"),
            set_counted_open_box: stockRpc("set_counted_open_box"),
        },
    );
    asCaller();
});

describe("update_product", () => {
    it("changes the price by name in the caller's store only, writing no history or activity rows itself (the DB does)", async () => {
        const res = await call("update_product", { product: "vitamin c serum", price: 30000 });
        expect(res.isError).toBe(false);
        expect(env.tables.products[0].price).toBe(30000);
        expect(env.tables.products[1].price).toBe(25000);
        const patch = env.calls.find((c) => c.table === "products" && c.op === "update");
        expect(patch?.filters).toEqual(expect.arrayContaining([`tenant_id=${STORE}`, `id=${SERUM}`]));
        expect(env.calls.some((c) => c.table === "product_price_history")).toBe(false);
        expect(env.calls.some((c) => c.table === "product_activity_log")).toBe(false);
    });

    /**
     * Audit H#10: `confirm: true` was a flag the agent could set itself, in one
     * call, so text a shopper typed could talk it into a price drop. Now only
     * the token the preview handed out applies it: for this change, once.
     */
    it("previews a price that drops below half, and applies it only with the preview's token", async () => {
        const preview = await call("update_product", { product: "SR-1", price: 9000 });
        expect(preview.text).toMatch(/^Preview/);
        const token = /confirm_token: "([^"]+)"/.exec(preview.text)?.[1] ?? "";
        expect(token).toMatch(/^pc1\./);
        expect(env.tables.products[0].price).toBe(25000);

        // A flag the agent sets itself does nothing: it is a new preview.
        const flagged = await call("update_product", { product: "SR-1", price: 9000, confirm: true });
        expect(flagged.text).toMatch(/^Preview/);
        expect(env.tables.products[0].price).toBe(25000);

        // The token is for 9,000 only.
        const other = await call("update_product", { product: "SR-1", price: 1000, confirm_token: token });
        expect(other).toMatchObject({ isError: true, text: expect.stringContaining("not for this exact change") });
        expect(env.tables.products[0].price).toBe(25000);

        const applied = await call("update_product", { product: "SR-1", price: 9000, confirm_token: token });
        expect(applied.text).toMatch(/^Updated Vitamin C Serum/);
        expect(env.tables.products[0].price).toBe(9000);

        // Once only.
        env.tables.products[0].price = 25000;
        const again = await call("update_product", { product: "SR-1", price: 9000, confirm_token: token });
        expect(again).toMatchObject({ isError: true, text: expect.stringContaining("already used") });
        expect(env.tables.products[0].price).toBe(25000);
    });

    it("refuses a token made for another product, variant or person", async () => {
        const preview = await call("update_product", { product: "SR-1", price: 9000 });
        const token = /confirm_token: "([^"]+)"/.exec(preview.text)?.[1] ?? "";
        const otherProduct = await call("update_product", { product: "T-shirt", price: 9000, confirm_token: token });
        expect(otherProduct.text).toContain("not for this exact change");
        const variant = await call("update_product", { product: "T-shirt", variant: "Red", price: 9000, confirm_token: token });
        expect(variant.text).toContain("not for this exact change");
        asCaller("admin", "u2");
        const otherPerson = await call("update_product", { product: "SR-1", price: 9000, confirm_token: token });
        expect(otherPerson.text).toContain("not for this exact change");
        expect(env.tables.products.map((p) => p.price)).toEqual([25000, 25000, 25000]);
    });

    /**
     * Audit H#10 round 2: the website charges website_price over price
     * (apps/storefront/lib/catalogue-line.ts), so a large move of the website
     * price went through with no preview.
     */
    it("previews a website price that drops below half, and applies it only with the preview's token", async () => {
        const preview = await call("update_product", { product: "SR-1", website_price: 1000 });
        expect(preview.text).toMatch(/^Preview/);
        expect(preview.text).toContain("website price: none → 1,000 IQD");
        expect(env.tables.products[0].website_price).toBeNull();
        expect(env.calls.some((c) => c.table === "products" && c.op === "update")).toBe(false);

        const token = /confirm_token: "([^"]+)"/.exec(preview.text)?.[1] ?? "";
        const applied = await call("update_product", { product: "SR-1", website_price: 1000, confirm_token: token });
        expect(applied.text).toMatch(/^Updated Vitamin C Serum/);
        expect(env.tables.products[0].website_price).toBe(1000);
    });

    it("previews clearing a website price far above the price, since the website then charges the price", async () => {
        env.tables.products[0].website_price = 80000;
        const preview = await call("update_product", { product: "SR-1", website_price: null });
        expect(preview.text).toMatch(/^Preview/);
        expect(env.tables.products[0].website_price).toBe(80000);
    });

    it("previews a variant's own price that moves far from what the website charges for it", async () => {
        env.tables.products[2].website_price = 60000;
        const preview = await call("update_product", { product: "T-shirt", variant: "Red", price: 26000 });
        expect(preview.text).toMatch(/^Preview/);
        expect(env.tables.product_variants[0].price).toBeNull();
    });

    /** Audit H#10 round 2: a token for a price change was good for any other field added to the confirming call. */
    it("refuses a price change's token when the confirming call adds a website price", async () => {
        const preview = await call("update_product", { product: "SR-1", price: 9000 });
        const token = /confirm_token: "([^"]+)"/.exec(preview.text)?.[1] ?? "";
        const widened = await call("update_product", { product: "SR-1", price: 9000, website_price: 9500, confirm_token: token });
        expect(widened).toMatchObject({ isError: true, text: expect.stringContaining("not for this exact change") });
        expect(env.tables.products[0]).toMatchObject({ price: 25000, website_price: null });
        // Refused unspent: the change it was made for still applies with it.
        const applied = await call("update_product", { product: "SR-1", price: 9000, confirm_token: token });
        expect(applied.text).toMatch(/^Updated Vitamin C Serum/);
    });

    it("keeps the confirm_token out of the activity log", async () => {
        const preview = await call("update_product", { product: "SR-1", price: 9000 });
        const token = /confirm_token: "([^"]+)"/.exec(preview.text)?.[1] ?? "";
        await call("update_product", { product: "SR-1", price: 9000, confirm_token: token });
        const logged = env.tables.activity_logs.map((row) => (row.details as { input: Record<string, unknown> }).input);
        expect(logged).toEqual([
            { product: "SR-1", price: 9000 },
            { product: "SR-1", price: 9000, confirm_token: "[redacted]" },
        ]);
        expect(JSON.stringify(env.tables.activity_logs)).not.toContain(token);
    });

    it("says when the website keeps charging its own price, and can clear it", async () => {
        env.tables.products[0].website_price = 29000;
        const res = await call("update_product", { product: "SR-1", price: 30000 });
        expect(res.text).toContain("website still charges its own price, 29,000 IQD");
        const cleared = await call("update_product", { product: "SR-1", website_price: null });
        expect(cleared.isError).toBe(false);
        expect(env.tables.products[0].website_price).toBeNull();
        expect(cleared.text).not.toContain("website still charges");
    });

    it("refuses a compare-at price that is not above the price", async () => {
        const res = await call("update_product", { product: "SR-1", compare_at_price: 20000 });
        expect(res.isError).toBe(true);
        expect(res.text).toContain("must be higher than the price");
    });

    it("cannot reach another store's product by id", async () => {
        const res = await call("update_product", { product: FOREIGN, visible: false });
        expect(res.isError).toBe(true);
        expect(res.text).toContain("No product");
        expect(env.tables.products[1].is_visible).toBe(true);
    });

    it("refuses a viewer", async () => {
        asCaller("viewer");
        const res = await call("update_product", { product: "SR-1", visible: false });
        expect(res).toEqual({ isError: true, text: "Your role in this store cannot do this." });
    });
});

describe("stock", () => {
    it("adjusts through adjust_product_stock after checking the product is in this store", async () => {
        const res = await call("adjust_stock", { product: "SR-1", change: 5, reason: "received" });
        expect(res.text).toBe("Vitamin C Serum: stock +5 (received), now 15.");
        expect(rpcCalls).toEqual([
            { name: "adjust_product_stock", args: expect.objectContaining({ p_product_id: SERUM, p_variant_id: null, p_delta: 5, p_reason: "received", p_notes: "via Claude" }) },
        ]);
    });

    it("asks which variant for a product that has variants", async () => {
        const res = await call("adjust_stock", { product: "T-shirt", change: 1, reason: "received" });
        expect(res.isError).toBe(true);
        expect(res.text).toContain("has variants; say which one: Red");
        expect(rpcCalls).toHaveLength(0);
    });

    it("refuses to take stock below zero, saying what is in stock", async () => {
        const res = await call("adjust_stock", { product: "T-shirt", variant: "red", change: -5, reason: "damaged" });
        expect(res.isError).toBe(true);
        expect(res.text).toContain("has 3 in stock, so 5 cannot be removed");
        expect(rpcCalls).toHaveLength(0);
    });

    it("never touches another store's product", async () => {
        const res = await call("set_stock_count", { product: FOREIGN, counted: 0 });
        expect(res.isError).toBe(true);
        expect(rpcCalls).toHaveLength(0);
    });

    it("sets a shelf count", async () => {
        const res = await call("set_stock_count", { product: "SR-1", counted: 7 });
        expect(res.text).toBe("Vitamin C Serum: stock 10 → 7 (counted).");
        expect(rpcCalls[0]).toMatchObject({ name: "set_counted_stock", args: { p_product_id: SERUM, p_counted: 7 } });
    });

    it("sets an open-box shelf count without touching new stock", async () => {
        const res = await call("set_stock_count", { product: "SR-1", pile: "open_box", counted: 3 });
        expect(res.text).toBe("Vitamin C Serum: open box 3 on the shelf, 1 held by confirmed orders. Open box left 4 → 2.");
        expect(rpcCalls).toEqual([
            { name: "set_counted_open_box", args: expect.objectContaining({ p_product_id: SERUM, p_variant_id: null, p_counted: 3 }) },
        ]);
    });
});

describe("blacklist_customer", () => {
    it("stamps the store and the normalized phone, once", async () => {
        const first = await call("blacklist_customer", { phone: "+964 770 123 4567", reason: "Refused 3 orders" });
        expect(first.text).toBe("Blacklisted 07701234567: Refused 3 orders.");
        expect(env.tables.blacklist).toEqual([
            expect.objectContaining({ tenant_id: STORE, phone: "07701234567", reason: "Refused 3 orders", added_by: "Ali (via Claude)" }),
        ]);
        const again = await call("blacklist_customer", { phone: "07701234567", reason: "again" });
        expect(again.text).toContain("already blacklisted");
        expect(env.tables.blacklist).toHaveLength(1);
    });
});
