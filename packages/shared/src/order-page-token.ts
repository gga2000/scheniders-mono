// =====================================================================
// order-page-token — who may open a shopper's private order page
// =====================================================================
// The page shows an order's items, total and address and lets the shopper
// change them, so neither the phone (anyone may know it) nor the order number
// (sequential) opens it. A signed token does. It says which shop, which
// order, how much it unlocks and until when:
//
//   v1~<base64url(JSON {t, o, l, p?, exp})>~<base64url(HMAC-SHA256)>
//
//   level "full"  this phone placed the order, or the shop sent its link:
//                 everything on the page.
//   level "view"  phone + order number matched on the tracking page. Both are
//                 printed on the parcel, so this shows the order with the
//                 phone and address masked and changes nothing.
//   placed        the order was made on this phone, at either level: the
//                 store may offer the same order again here. A link that was
//                 opened never says so.
//
// The tenant and the order come FROM the token, never from the request. The
// separator is "~", which is unreserved in URLs and cookies: a dot in a store
// path would be taken for a static file by the storefront proxy.
//
// The browser holds tokens in one HttpOnly cookie, so no script on the store
// page (a merchant's own tag, an ad pixel) can read them, and the page's
// address carries none.
//
// Server-only: node:crypto and a server env var. Never import it from a
// client component or the package barrel. The storefront and the merchant
// app sign with the same key, derived from the service-role key they both
// hold (as preview-token does), under its own label.
// =====================================================================

import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

export type OrderPageLevel = "full" | "view";

export interface OrderPageGrant {
    tenantId: string;
    orderId: string;
    level: OrderPageLevel;
    /** This phone made the order itself. */
    placed: boolean;
    /** Expiry, epoch milliseconds. */
    exp: number;
}
export type NewOrderPageGrant = Pick<OrderPageGrant, "tenantId" | "orderId" | "level"> & Partial<Pick<OrderPageGrant, "placed">>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Long enough for the delivery and the exchange window after it. */
export const ORDER_PAGE_TTL_MS = 60 * DAY_MS;
/** On the phone that placed it: as long as the store remembers its customer there (customer-memory.ts in @scheniders/sections). */
export const PLACED_ORDER_TTL_MS = 180 * DAY_MS;

export const ORDER_PAGE_COOKIE = "fm_orders";
/** Latest orders one browser keeps; the oldest falls off. */
export const ORDER_PAGE_MAX_ORDERS = 3;

const VERSION = "v1";
const KEY_PURPOSE = "scheniders/order-page/v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Null when the server holds no service-role key: callers fail closed. */
export function orderPageSecret(env: Record<string, string | undefined> = process.env): string | null {
    return env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
}

function sign(message: string, secret: string): Buffer {
    const key = Buffer.from(hkdfSync("sha256", secret, Buffer.alloc(0), KEY_PURPOSE, 32));
    return createHmac("sha256", key).update(message).digest();
}

export function signOrderPageToken({ tenantId, orderId, level, placed = false }: NewOrderPageGrant, secret: string, nowMs: number = Date.now()): string {
    const claims = {
        t: tenantId,
        o: orderId,
        l: level === "full" ? "f" : "v",
        ...(placed ? { p: 1 } : {}),
        exp: nowMs + (placed ? PLACED_ORDER_TTL_MS : ORDER_PAGE_TTL_MS),
    };
    const message = `${VERSION}~${Buffer.from(JSON.stringify(claims), "utf8").toString("base64url")}`;
    return `${message}~${sign(message, secret).toString("base64url")}`;
}

/** What the token grants, or null for anything malformed, forged or expired. */
export function verifyOrderPageToken(token: string | null | undefined, secret: string, nowMs: number = Date.now()): OrderPageGrant | null {
    const parts = token?.split("~") ?? [];
    const [version, payload, signature] = parts;
    if (parts.length !== 3 || version !== VERSION || !payload || !signature) return null;
    const expected = sign(`${version}~${payload}`, secret);
    const given = Buffer.from(signature, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

    let claims: unknown;
    try {
        claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
        return null;
    }
    if (typeof claims !== "object" || claims === null) return null;
    const { t, o, l, p, exp } = claims as Record<string, unknown>;
    if (typeof t !== "string" || !UUID.test(t) || typeof o !== "string" || !UUID.test(o)) return null;
    if ((l !== "f" && l !== "v") || typeof exp !== "number" || exp <= nowMs) return null;
    return { tenantId: t, orderId: o, level: l === "f" ? "full" : "view", placed: p === 1, exp };
}

/** The valid grants in the cookie, latest first. */
export function readOrderPageCookie(value: string | null | undefined, secret: string, nowMs: number = Date.now()): OrderPageGrant[] {
    return (value ?? "").split(".").flatMap((token) => verifyOrderPageToken(token, secret, nowMs) ?? []);
}

/**
 * The cookie with this order added at the front. An order this browser holds
 * already keeps what it could do: finding it again on the tracking page never
 * takes the shopper's own access away, and opening the shop's link to it does
 * not make the phone forget that it placed it.
 */
export function addToOrderPageCookie(value: string | null | undefined, token: string, secret: string, nowMs: number = Date.now()): string {
    const held = (value ?? "").split(".").flatMap((kept) => {
        const grant = verifyOrderPageToken(kept, secret, nowMs);
        return grant ? [{ kept, grant }] : [];
    });
    const added = verifyOrderPageToken(token, secret, nowMs);
    if (!added) return held.map((h) => h.kept).join(".");
    const same = held.find((h) => h.grant.orderId === added.orderId)?.grant;
    const level = same?.level === "full" ? "full" : added.level;
    const placed = added.placed || same?.placed === true;
    const first = level === added.level && placed === added.placed ? token : signOrderPageToken({ ...added, level, placed }, secret, nowMs);
    return [first, ...held.filter((h) => h.grant.orderId !== added.orderId).map((h) => h.kept)].slice(0, ORDER_PAGE_MAX_ORDERS).join(".");
}

/** The cookie without this shop's orders. */
export function forgetInOrderPageCookie(value: string | null | undefined, tenantId: string, secret: string, nowMs: number = Date.now()): string {
    return (value ?? "")
        .split(".")
        .filter((token) => {
            const grant = verifyOrderPageToken(token, secret, nowMs);
            return grant !== null && grant.tenantId !== tenantId;
        })
        .join(".");
}

/** Cookie attributes, the same wherever it is set. */
export const orderPageCookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // The longest a token in it lives; each still ends on its own day.
    maxAge: PLACED_ORDER_TTL_MS / 1000,
} as const;
