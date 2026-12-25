import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "@/lib/mcp/__fixtures__/fake-db";
import type { McpCaller } from "@/lib/mcp/caller";
import type { HelperChange } from "./protocol";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/env", async (original) => {
    const real = await original<typeof import("@/lib/env")>();
    return { ...real, env: { ...real.env, SUPABASE_SERVICE_ROLE_KEY: "test-service-key" } };
});
const can = vi.fn();
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission: (_m: unknown, p: string) => Promise.resolve(can(p)) }));
const spent = new Set<string>();
const limiter = vi.fn(async (key: string) => {
    const allowed = !spent.has(key);
    spent.add(key);
    return { allowed, remaining: 0, resetAt: null, retryAfterSeconds: 0 } as { allowed: boolean; error?: string };
});
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: (key: string) => limiter(key) }));

import { issueProposal, PROPOSAL_TTL_SECONDS } from "./proposal";
import { runChange } from "./run-change";

const SHOP = "shop-a";
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const V1 = "33333333-3333-4333-8333-333333333333";
let world: ReturnType<typeof fakeDb>;
let rpcs: [string, Record<string, unknown>][];

const me = (over: Partial<McpCaller> = {}): McpCaller =>
    ({ userId: "u1", email: "a@b.c", displayName: "A", tenantId: SHOP, role: "admin", clientId: "fermi-helper", db: world.db, token: "t", appUrl: "", billingLocked: false, ...over }) as McpCaller;

const price = (over: Partial<Extract<HelperChange, { kind: "price" }>> = {}): HelperChange => ({
    kind: "price", productId: P1, variantId: null, name: "Envoy", from: 30000, to: 29000, website: null, ownSizes: 0, followedProduct: false, ...over,
});
const stock = (over: Partial<Extract<HelperChange, { kind: "stock" }>> = {}): HelperChange => ({
    kind: "stock", productId: P1, variantId: null, name: "Envoy", from: 4, to: 14, held: 0, reason: "received", ...over,
});
const expense: HelperChange = { kind: "expense", date: "2026-12-24", category: "shipping", amount: 25000, description: "توصيل" };
const tokenFor = (change: HelperChange, owner: { tenantId: string; userId: string } = me()) => issueProposal(owner, change).token;

beforeEach(() => {
    vi.clearAllMocks();
    spent.clear();
    can.mockReturnValue(true);
    rpcs = [];
    const record = (name: string) => (args: Record<string, unknown>) => (rpcs.push([name, args]), []);
    world = fakeDb(
        {
            products: [
                { id: P1, tenant_id: SHOP, is_archived: false, price: 30000, stock_quantity: 4 },
                { id: P2, tenant_id: "shop-b", is_archived: false, price: 30000, stock_quantity: 4 },
            ],
            product_variants: [{ id: V1, tenant_id: SHOP, product_id: P1, price: null, stock_quantity: 4 }],
            expenses: [],
            activity_logs: [],
        },
        { set_counted_stock: record("set_counted_stock"), adjust_product_stock: record("adjust_product_stock") },
    );
});

describe("a tapped card", () => {
    it("changes the price, logs it under the person, and can put it back once", async () => {
        const reply = await runChange(me(), tokenFor(price()));
        expect(reply.ok).toBe(true);
        expect(world.tables.products[0].price).toBe(29000);
        expect(world.tables.activity_logs[0]).toMatchObject({ user_id: "u1", tenant_id: SHOP, action: "helper.change", details: { from: 30000, to: 29000 } });
        if (!reply.ok || !reply.undo) throw new Error("no undo");
        expect((await runChange(me(), reply.undo)).ok).toBe(true);
        expect(world.tables.products[0].price).toBe(30000);
    });

    it("runs once", async () => {
        const token = tokenFor(stock());
        expect((await runChange(me(), token)).ok).toBe(true);
        expect(await runChange(me(), token)).toEqual({ ok: false, error: "used" });
        expect(rpcs).toEqual([["adjust_product_stock", expect.objectContaining({ p_product_id: P1, p_delta: 10, p_reason: "received" })]]);
    });

    it("sets a counted number as a count", async () => {
        await runChange(me(), tokenFor(stock({ to: 9, reason: "count" })));
        expect(rpcs).toEqual([["set_counted_stock", expect.objectContaining({ p_counted: 9 })]]);
    });

    it("offers no way back for a size that followed the product's price", async () => {
        expect(await runChange(me(), tokenFor(price({ variantId: V1, followedProduct: true })))).toEqual({ ok: true });
        expect(world.tables.product_variants[0].price).toBe(29000);
        expect(world.tables.products[0].price).toBe(30000);
    });

    it("does nothing when the number moved since", async () => {
        world.tables.products[0].price = 31000;
        expect(await runChange(me(), tokenFor(price()))).toEqual({ ok: false, error: "stale" });
        expect(world.tables.products[0].price).toBe(31000);
    });

    it("refuses another person's card, another shop's card, and a changed one", async () => {
        const token = tokenFor(price());
        expect(await runChange(me({ userId: "u2" }), token)).toEqual({ ok: false, error: "failed" });
        expect(await runChange(me({ tenantId: "shop-b" }), token)).toEqual({ ok: false, error: "failed" });
        const [body, signature] = token.split(".");
        const payload = JSON.parse(Buffer.from(body, "base64url").toString());
        payload.change.to = 1;
        const forged = `${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${signature}`;
        expect(await runChange(me(), forged)).toEqual({ ok: false, error: "failed" });
        expect(await runChange(me(), "nonsense")).toEqual({ ok: false, error: "failed" });
        expect(world.tables.products[0].price).toBe(30000);
    });

    it("never reaches another shop's product", async () => {
        expect(await runChange(me(), tokenFor(price({ productId: P2 })))).toEqual({ ok: false, error: "stale" });
        expect(world.tables.products[1].price).toBe(30000);
    });

    it("writes nothing over a price that moved in the same second", async () => {
        const from = world.db.from.bind(world.db);
        let reads = 0;
        world.db.from = ((table: string) => {
            // The check has read 30,000; another person's 31,000 lands before the write.
            if (table === "products" && ++reads === 2) world.tables.products[0].price = 31000;
            return from(table);
        }) as typeof world.db.from;
        expect(await runChange(me(), tokenFor(price()))).toEqual({ ok: false, error: "stale" });
        expect(world.tables.products[0].price).toBe(31000);
        expect(world.tables.activity_logs).toHaveLength(0);
    });

    it("offers no way back to a number no card may set", async () => {
        world.tables.products[0].stock_quantity = -3;
        expect(await runChange(me(), tokenFor(stock({ from: -3, to: 5, reason: "count" })))).toEqual({ ok: true });
    });

    it("asks again for a card an older version of the app drew", async () => {
        const old = { kind: "price", productId: P1, variantId: null, name: "Envoy", from: 30000, to: 29000, websitePrice: null, followedProduct: false };
        expect(await runChange(me(), tokenFor(old as unknown as HelperChange))).toEqual({ ok: false, error: "expired" });
    });

    it("dies after ten minutes", async () => {
        const old = issueProposal(me(), price(), Date.now() - (PROPOSAL_TTL_SECONDS + 1) * 1000).token;
        expect(await runChange(me(), old)).toEqual({ ok: false, error: "expired" });
    });

    it("checks the person's rights when tapped, not when drawn", async () => {
        const token = tokenFor(price());
        can.mockReturnValue(false);
        expect(await runChange(me(), token)).toEqual({ ok: false, error: "not_allowed" });
    });

    it("keeps expenses to people who may see money, even with the finance permission", async () => {
        expect(await runChange(me({ role: "employee" as McpCaller["role"] }), tokenFor(expense))).toEqual({ ok: false, error: "not_allowed" });
        expect(world.tables.expenses).toHaveLength(0);
    });

    it("does not book the same expense twice", async () => {
        expect(await runChange(me(), tokenFor(expense))).toEqual({ ok: true });
        expect(await runChange(me(), tokenFor(expense))).toEqual({ ok: false, error: "duplicate" });
        expect(world.tables.expenses).toHaveLength(1);
    });

    it("changes nothing when the card's use cannot be recorded", async () => {
        limiter.mockResolvedValueOnce({ allowed: true, error: "down" });
        expect(await runChange(me(), tokenFor(price()))).toEqual({ ok: false, error: "failed" });
        expect(world.tables.products[0].price).toBe(30000);
    });
});
