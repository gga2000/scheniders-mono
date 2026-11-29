import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";

/**
 * The confirm step of a large price change through Claude (audit H#10).
 *
 * A `confirm: true` flag was something the agent could set on its own, in
 * the same call, so text a shopper typed into an order could talk it into a
 * price drop in one step. Now the preview hands out a token the server signs,
 * bound to who asked, in which store, which product (or variant) and which
 * new price; the change only applies when a second call brings it back,
 * within a few minutes, once. The token is checked with HMAC (nothing to
 * store until it is used) and spent on the same atomic counter the rate
 * limits use, so a second use is refused.
 */

/** How long a preview's token may be brought back. */
export const PRICE_CONFIRM_TTL_SECONDS = 10 * 60;

const VERSION = "pc1";
const KEY_PURPOSE = "scheniders/platform/mcp-price-confirm/v1";
const NONCE = /^[A-Za-z0-9_-]{16}$/;

export interface PriceChange {
    tenantId: string;
    userId: string;
    productId: string;
    /** Null for the product's own price. */
    variantId: string | null;
    price: number;
}

/**
 * A key for these tokens only, derived one-way from the service-role key the
 * server already holds (like the storefront's order proofs), so nothing new
 * has to be configured and the root key is never used directly.
 */
function signingKey(): Buffer {
    const root = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!root) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
    return Buffer.from(hkdfSync("sha256", root, Buffer.alloc(0), KEY_PURPOSE, 32));
}

function signature(change: PriceChange, expiresAt: number, nonce: string): Buffer {
    const message = [VERSION, change.tenantId, change.userId, change.productId, change.variantId ?? "", String(change.price), String(expiresAt), nonce].join("|");
    return createHmac("sha256", signingKey()).update(message).digest();
}

/** A token for this one change, good once for PRICE_CONFIRM_TTL_SECONDS. */
export function issuePriceConfirmToken(change: PriceChange, now: number = Date.now()): string {
    const expiresAt = Math.floor(now / 1000) + PRICE_CONFIRM_TTL_SECONDS;
    const nonce = randomBytes(12).toString("base64url");
    return [VERSION, expiresAt, nonce, signature(change, expiresAt, nonce).toString("base64url")].join(".");
}

export type PriceConfirmRefusal = "mismatch" | "expired" | "used" | "unavailable";
export type PriceConfirmCheck = { ok: true } | { ok: false; reason: PriceConfirmRefusal };

/**
 * Whether `token` confirms exactly this change, spending it if so. Refused
 * when it was made for another store, person, product or price, has expired,
 * was used before, or (failing closed) when its use cannot be recorded.
 */
export async function redeemPriceConfirmToken(token: string, change: PriceChange, now: number = Date.now()): Promise<PriceConfirmCheck> {
    const [version, expiresText, nonce, sent, ...rest] = token.trim().split(".");
    if (version !== VERSION || rest.length > 0 || !/^\d{1,12}$/.test(expiresText ?? "") || !NONCE.test(nonce ?? "") || !sent) {
        return { ok: false, reason: "mismatch" };
    }
    const expiresAt = Number(expiresText);
    const expected = signature(change, expiresAt, nonce);
    const given = Buffer.from(sent, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "mismatch" };
    if (expiresAt <= Math.floor(now / 1000)) return { ok: false, reason: "expired" };

    // The window outlasts the token, so a used token is never counted fresh again.
    const use = await consumeRateLimit(`mcp-price-confirm:${nonce}`, 1, PRICE_CONFIRM_TTL_SECONDS);
    if (use.error) {
        console.error(`[mcp-price-confirm] could not record the token's use: ${use.error}`);
        return { ok: false, reason: "unavailable" };
    }
    if (!use.allowed) return { ok: false, reason: "used" };
    return { ok: true };
}
