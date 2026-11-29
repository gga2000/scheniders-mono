import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/lib/env")>();
    return { ...real, env: { ...real.env, SUPABASE_SERVICE_ROLE_KEY: "test-service-key" } };
});
const limiter = vi.hoisted(() => ({ counts: new Map<string, number>(), down: false, keys: [] as [string, number, number][] }));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: async (key: string, limit: number, windowSeconds: number) => {
        limiter.keys.push([key, limit, windowSeconds]);
        if (limiter.down) return { allowed: true, remaining: limit, resetAt: null, retryAfterSeconds: 0, error: "db down" };
        const used = (limiter.counts.get(key) ?? 0) + 1;
        limiter.counts.set(key, used);
        return { allowed: used <= limit, remaining: Math.max(0, limit - used), resetAt: null, retryAfterSeconds: 0 };
    },
}));

import { issuePriceConfirmToken, PRICE_CONFIRM_TTL_SECONDS, redeemPriceConfirmToken, type PriceChange } from "./price-confirm";

const CHANGE: PriceChange = { tenantId: "tenant-a", userId: "u1", productId: "p1", variantId: null, patch: { price: 9000, compare_at_price: null } };
const NOW = Date.parse("2026-11-29T12:00:00Z");

beforeEach(() => {
    limiter.counts.clear();
    limiter.keys = [];
    limiter.down = false;
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("price confirm token", () => {
    it("confirms the change it was made for, once", async () => {
        const token = issuePriceConfirmToken(CHANGE, NOW);
        expect(await redeemPriceConfirmToken(token, CHANGE, NOW + 1000)).toEqual({ ok: true });
        expect(await redeemPriceConfirmToken(token, CHANGE, NOW + 2000)).toEqual({ ok: false, reason: "used" });
        const nonce = token.split(".")[2];
        expect(limiter.keys[0]).toEqual([`mcp-price-confirm:${nonce}`, 1, PRICE_CONFIRM_TTL_SECONDS]);
    });

    it("is refused for another store, person, product, variant, or any other change", async () => {
        const token = issuePriceConfirmToken(CHANGE, NOW);
        for (const other of [
            { ...CHANGE, tenantId: "tenant-b" },
            { ...CHANGE, userId: "u2" },
            { ...CHANGE, productId: "p2" },
            { ...CHANGE, variantId: "v1" },
            { ...CHANGE, patch: { price: 1000, compare_at_price: null } },
            // Audit H#10 round 2: a token for a price change was good for a website price added to it.
            { ...CHANGE, patch: { ...CHANGE.patch, website_price: 1000 } },
            { ...CHANGE, patch: { price: 9000 } },
            { ...CHANGE, patch: { price: 9000, compare_at_price: 0 } },
            { ...CHANGE, patch: { ...CHANGE.patch, is_visible: false } },
        ]) {
            expect(await redeemPriceConfirmToken(token, other, NOW)).toEqual({ ok: false, reason: "mismatch" });
        }
        // None of those spent it.
        expect(limiter.keys).toEqual([]);
        expect(await redeemPriceConfirmToken(token, CHANGE, NOW)).toEqual({ ok: true });
    });

    it("reads the same change the same way whatever order its fields come in", async () => {
        const token = issuePriceConfirmToken(CHANGE, NOW);
        expect(await redeemPriceConfirmToken(token, { ...CHANGE, patch: { compare_at_price: null, price: 9000 } }, NOW)).toEqual({ ok: true });
    });

    it("expires after ten minutes", async () => {
        const token = issuePriceConfirmToken(CHANGE, NOW);
        expect(await redeemPriceConfirmToken(token, CHANGE, NOW + PRICE_CONFIRM_TTL_SECONDS * 1000)).toEqual({ ok: false, reason: "expired" });
    });

    it("cannot be made up or edited by the agent", async () => {
        const token = issuePriceConfirmToken(CHANGE, NOW);
        const [version, expires, nonce, signature] = token.split(".");
        const later = [version, String(Number(expires) + 3600), nonce, signature].join(".");
        expect(await redeemPriceConfirmToken(later, CHANGE, NOW)).toEqual({ ok: false, reason: "mismatch" });
        for (const made of ["true", "confirm", "pc1.1.AAAAAAAAAAAAAAAA.AAAA", `${token}.x`, ""]) {
            expect(await redeemPriceConfirmToken(made, CHANGE, NOW)).toEqual({ ok: false, reason: "mismatch" });
        }
    });

    it("fails closed when its use cannot be recorded", async () => {
        limiter.down = true;
        const token = issuePriceConfirmToken(CHANGE, NOW);
        expect(await redeemPriceConfirmToken(token, CHANGE, NOW)).toEqual({ ok: false, reason: "unavailable" });
    });
});
