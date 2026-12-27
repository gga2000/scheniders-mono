import { describe, expect, it } from "vitest";
import {
    ORDER_PAGE_MAX_ORDERS,
    ORDER_PAGE_TTL_MS,
    PLACED_ORDER_TTL_MS,
    addToOrderPageCookie,
    forgetInOrderPageCookie,
    readOrderPageCookie,
    signOrderPageToken,
    verifyOrderPageToken,
} from "./order-page-token";

const SECRET = "service-role-key";
const TENANT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const NOW = Date.UTC(2026, 11, 24);
const order = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const token = (n: number, level: "full" | "view" = "full", at = NOW) => signOrderPageToken({ tenantId: TENANT, orderId: order(n), level }, SECRET, at);
const placedToken = (n: number, level: "full" | "view" = "full", at = NOW) => signOrderPageToken({ tenantId: TENANT, orderId: order(n), level, placed: true }, SECRET, at);

describe("order page token", () => {
    it("gives back the shop, the order and the level it was signed for", () => {
        expect(verifyOrderPageToken(token(1), SECRET, NOW)).toEqual({ tenantId: TENANT, orderId: order(1), level: "full", placed: false, exp: NOW + ORDER_PAGE_TTL_MS });
        expect(verifyOrderPageToken(token(1, "view"), SECRET, NOW)?.level).toBe("view");
    });

    it("knows the phone that placed the order for longer than one that only opened its link", () => {
        expect(verifyOrderPageToken(placedToken(1, "view"), SECRET, NOW)).toEqual({ tenantId: TENANT, orderId: order(1), level: "view", placed: true, exp: NOW + PLACED_ORDER_TTL_MS });
        expect(verifyOrderPageToken(placedToken(1), SECRET, NOW + ORDER_PAGE_TTL_MS)?.placed).toBe(true);
        expect(verifyOrderPageToken(placedToken(1), SECRET, NOW + PLACED_ORDER_TTL_MS)).toBeNull();
    });

    it("refuses another key, an expired token and junk", () => {
        expect(verifyOrderPageToken(token(1), "another key", NOW)).toBeNull();
        expect(verifyOrderPageToken(token(1), SECRET, NOW + ORDER_PAGE_TTL_MS)).toBeNull();
        for (const junk of [null, undefined, "", "v1", "v1~a~b", `${token(1)}~x`]) expect(verifyOrderPageToken(junk, SECRET, NOW)).toBeNull();
    });

    it("refuses a view token edited into a full one, into another order, or into one placed here", () => {
        const [version, payload, signature] = token(1, "view").split("~");
        const claims = JSON.parse(Buffer.from(payload ?? "", "base64url").toString("utf8")) as Record<string, unknown>;
        for (const change of [{ l: "f" }, { o: order(2) }, { p: 1 }]) {
            const forged = Buffer.from(JSON.stringify({ ...claims, ...change })).toString("base64url");
            expect(verifyOrderPageToken(`${version}~${forged}~${signature}`, SECRET, NOW)).toBeNull();
        }
    });

    it("is safe in a store path: no dot, slash or percent", () => {
        expect(token(1)).toMatch(/^[\w~-]+$/);
    });
});

describe("order page cookie", () => {
    const ids = (cookie: string) => readOrderPageCookie(cookie, SECRET, NOW).map((g) => g.orderId);

    it("keeps the latest orders, newest first", () => {
        let cookie = "";
        for (let n = 1; n <= ORDER_PAGE_MAX_ORDERS + 1; n++) cookie = addToOrderPageCookie(cookie, token(n), SECRET, NOW);
        expect(ids(cookie)).toEqual([order(4), order(3), order(2)]);
    });

    it("never lowers an order held in full, and raises one held to view", () => {
        const level = (cookie: string) => readOrderPageCookie(cookie, SECRET, NOW).map((g) => g.level);
        expect(level(addToOrderPageCookie(token(1), token(1, "view"), SECRET, NOW))).toEqual(["full"]);
        expect(level(addToOrderPageCookie(token(1, "view"), token(1), SECRET, NOW))).toEqual(["full"]);
    });

    it("remembers that this phone placed an order when its link is opened here, and the other way round", () => {
        const only = (cookie: string) => readOrderPageCookie(cookie, SECRET, NOW).map((g) => [g.level, g.placed]);
        // Ordered from a basket whose name the team typed, then the shop sent the order's link.
        expect(only(addToOrderPageCookie(placedToken(1, "view"), token(1), SECRET, NOW))).toEqual([["full", true]]);
        expect(only(addToOrderPageCookie(token(1), placedToken(1, "view"), SECRET, NOW))).toEqual([["full", true]]);
        expect(only(addToOrderPageCookie(placedToken(1), token(1, "view"), SECRET, NOW))).toEqual([["full", true]]);
    });

    it("forgets one shop's orders and keeps another's", () => {
        const other = "b1b2c3d4-e5f6-4789-ab12-cd34ef567890";
        const theirs = signOrderPageToken({ tenantId: other, orderId: order(9), level: "full" }, SECRET, NOW);
        expect(forgetInOrderPageCookie([placedToken(1), theirs, token(2), "junk"].join("."), TENANT, SECRET, NOW)).toBe(theirs);
        expect(forgetInOrderPageCookie(token(1), TENANT, SECRET, NOW)).toBe("");
        expect(forgetInOrderPageCookie(undefined, TENANT, SECRET, NOW)).toBe("");
    });

    it("drops forged and expired entries and ignores a bad new one", () => {
        const old = token(2, "full", NOW - ORDER_PAGE_TTL_MS);
        expect(ids(addToOrderPageCookie(`junk.${old}.${token(1)}`, token(3), SECRET, NOW))).toEqual([order(3), order(1)]);
        expect(ids(addToOrderPageCookie(token(1), "junk", SECRET, NOW))).toEqual([order(1)]);
    });
});
