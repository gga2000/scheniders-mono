import { describe, expect, it } from "vitest";
import type { PrimeShipmentView } from "./chip-state";
import { primeBoard } from "./board";
import { primeDayClose } from "./day-close";
import { primeMonthRates } from "./months";
import { primePickupMessage, primeWaitingPickup } from "./pickup";
import { primeCountedReason } from "./reasons";
import { primeReturnTone } from "./return-tone";
import { primeProductReturns, type PrimeProductGroup } from "./returns-products";
import { primeInboxOrder } from "./ticket-turn";

const NOW = Date.parse("2026-12-24T15:00:00Z");
const group = (productId: string, parcels: number, came: "delivered" | "returned" | "moving", reason: string | null = null): PrimeProductGroup => ({
    productId,
    name: productId.toUpperCase(),
    imageUrl: null,
    shipmentStatus: { delivered: "DELIVERED", returned: "FAILED_DELIVER_RETURNED_TO_SENDER", moving: "ONWAY" }[came],
    stepCode: { delivered: "DLEIVERD", returned: "RTN_INSTORE", moving: "ONWAY" }[came],
    cancelled: false,
    reason,
    parcels,
});
const view = (over: Partial<PrimeShipmentView>): PrimeShipmentView => ({
    caseId: 1, status: "ONWAY", stepCode: "ONWAY", stepName: null, sentAt: "2026-12-20T09:00:00Z", receiptAmountIqd: 35000, shipmentCharge: 5000, checkedAt: null,
    statusChangedAt: "2026-12-24T09:00:00Z", pending: false, pushError: null, cancelledAt: null, cancelRefusedAt: null, resentAt: null, returnReason: null, postponeReason: null,
    postponedTo: null, problemCheckedAt: null, problemCheckedBy: null, problemNote: null, warnedAt: null, warnedBy: null, ...over,
});

describe("primeCountedReason", () => {
    it("counts Prime's code and the team's words for the same thing as one", () => {
        expect(primeCountedReason("DENIED")).toBe("رفض الطلب");
        expect(primeCountedReason("رفض العميل")).toBe("رفض الطلب");
        expect(primeCountedReason("NO_ANSWER")).toBe(primeCountedReason("لم يرد"));
        expect(primeCountedReason("SOME_NEW_CODE")).toBeNull();
    });
});

describe("primeProductReturns", () => {
    it("marks a product far above the store's rate, puts it first, and ignores parcels still moving", () => {
        const rows = primeProductReturns(
            [group("envoy", 160, "delivered"), group("envoy", 40, "returned", "NO_ANSWER"), group("envoy", 30, "moving"), group("pers", 40, "delivered"), group("pers", 11, "returned", "DENIED"), group("pers", 8, "returned", "رفض العميل"), group("pers", 1, "returned", "CLS")],
            21,
        );
        expect(rows.map((r) => [r.productId, r.finished, r.returned, r.rate, r.high])).toEqual([["pers", 60, 20, 33.3, true], ["envoy", 200, 40, 20, false]]);
        expect(rows[0].topReason).toEqual({ reason: "رفض الطلب", parcels: 19 });
    });

    it("says nothing about a product with only a few parcels", () => {
        expect(primeProductReturns([group("new", 3, "returned")], 10)[0]).toMatchObject({ rate: 100, high: false });
    });
});

describe("primeMonthRates", () => {
    it("keeps six months in order, the empty ones without a rate", () => {
        const { shipmentStatus, stepCode } = group("a", 1, "delivered");
        const back = group("a", 1, "returned");
        const months = primeMonthRates(
            [{ month: "2026-12", shipmentStatus, stepCode, cancelled: false, parcels: 90 }, { month: "2026-12", shipmentStatus: back.shipmentStatus, stepCode: back.stepCode, cancelled: false, parcels: 10 }],
            NOW,
        );
        expect(months.map((m) => m.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
        expect(months.at(-1)).toMatchObject({ delivered: 90, returned: 10, deliveredRate: 90 });
        expect(months[0].deliveredRate).toBeNull();
    });
});

describe("primeReturnTone", () => {
    it("follows the legend's edges", () => {
        expect([7, 7.1, 15, 20].map(primeReturnTone)).toEqual(["good", "ok", "warn", "bad"]);
    });
});

describe("the day and the pickup", () => {
    const views = new Map([
        ["d", view({ status: "DELIVERED", stepCode: "DLEIVERD" })],
        ["rep", view({ status: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITH_PICKUPAGENT" })],
        ["old", view({ status: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITH_PICKUPAGENT", statusChangedAt: "2026-12-20T09:00:00Z" })],
        ["w1", view({ stepCode: "READYTOPICKUP" })],
        ["w2", view({ stepCode: "READYTOPICKUP", cancelledAt: "2026-12-24T09:00:00Z" })],
    ]);
    const orders = new Map([...views.keys()].map((id) => [id, { status: "in_transit" }]));

    it("closes the Baghdad day in five numbers", () => {
        const board = primeBoard([...views].map(([orderId, v]) => ({ orderId, orderStatus: "in_transit", view: v, cash: 35000 })), NOW);
        expect(primeDayClose({ board, views, readAt: NOW }, 3)).toEqual({ handed: 0, delivered: 1, back: 1, cash: 35000, left: 3 });
    });

    it("counts only the parcels Prime still has to take, and fills the message", () => {
        const waiting = primeWaitingPickup({ views, orders, cash: new Map([["w1", 35000], ["w2", 1]]) });
        expect(waiting).toEqual({ parcels: 1, cash: 35000 });
        expect(primePickupMessage("{count} · {cash} · {shop} · {other}", { count: "1", cash: "35,000", shop: "$& shop" })).toBe("1 · 35,000 · $& shop · {other}");
    });
});

describe("primeInboxOrder", () => {
    it("puts the tickets waiting on the shop first, then the newest", () => {
        const tickets = [{ ticketId: 1, at: "2026-12-24" }, { ticketId: 2, at: "2026-12-20" }, { ticketId: 3, at: "2026-12-23" }];
        expect(primeInboxOrder(tickets, new Map([[2, { waitsOn: "shop", since: null }]])).map((t) => t.ticketId)).toEqual([2, 1, 3]);
    });
});
