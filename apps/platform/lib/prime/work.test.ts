import { describe, expect, it } from "vitest";
import type { PrimeShipmentView } from "./chip-state";
import { postponedByDay, primeCalls } from "./calls";
import { primeFailedTwice, primeNextStep } from "./next-step";
import { primeNotBack } from "./not-back";
import { PRIME_TICKET_MAX_CHARS, PRIME_TICKET_SUBJECT, primeNotBackDraft } from "./ticket-drafts";
import { primeNudgeDays, primeTicketTurn } from "./ticket-turn";
import { primeLateAfterMs, primeWork } from "./work";

const NOW = Date.parse("2026-12-24T09:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

const view = (over: Partial<PrimeShipmentView> = {}): PrimeShipmentView => ({
    caseId: 1, status: "ONWAY", stepCode: "ONWAY", stepName: "x", sentAt: ago(0.2), receiptAmountIqd: 40_000, shipmentCharge: 5_000, checkedAt: null, statusChangedAt: ago(0.1),
    pending: false, pushError: null, cancelledAt: null, cancelRefusedAt: null, resentAt: null, returnReason: null, postponeReason: null, postponedTo: null,
    problemCheckedAt: null, problemCheckedBy: null, problemNote: null, warnedAt: null, warnedBy: null,
    ...over,
});
const failed = (reason: string, over: Partial<PrimeShipmentView> = {}) => view({ status: "CNCL", stepCode: "RTN_WITHAGENT", returnReason: reason, ...over });
const data = (views: Record<string, PrimeShipmentView>, order: Partial<{ status: string; governorate_code: string; phone: string }> = {}) => ({
    views: new Map(Object.entries(views)),
    orders: new Map(Object.keys(views).map((id) => [id, { status: "in_transit", governorate_code: "BGD", phone: "0770", ...order }])),
    readAt: NOW,
});
const fast = new Map([["BGD", { delivered: 40, days: 0.6 }]]);

describe("primeNextStep", () => {
    const step = (reason: string, over: Partial<PrimeShipmentView> = {}, can = { canResend: true, hasPhone: true }) => primeNextStep("failed", failed(reason, over), { ...can, today: "2026-12-24" });

    it("follows Prime's reason", () => {
        expect(step("DENIED")).toEqual({ action: "letback", why: "refused" });
        expect(step("NO_ANSWER")).toEqual({ action: "call", why: "noAnswer" });
        expect(step("RCV_DIFFERENT_FDE")).toEqual({ action: "whatsapp", why: "address" });
        expect(step("ITMS_RCV_ALREADY")).toEqual({ action: "ask", why: "already" });
        expect(step("")).toEqual({ action: "resend", why: "again" });
    });

    it("writes to a phone that is off, then sends again once the message went out", () => {
        expect(step("CLS")).toEqual({ action: "whatsapp", why: "phoneOff" });
        expect(step("CLS", { warnedAt: ago(0.05) })).toEqual({ action: "resend", why: "messaged" });
        // A message from before this failure says nothing about it.
        expect(step("CLS", { warnedAt: ago(1) })).toEqual({ action: "whatsapp", why: "phoneOff" });
    });

    it("waits for the customer's day, and calls when it came", () => {
        expect(step("WILL_RCV_LATERFROMSNDR", { postponedTo: "2026-12-26 00:00:00" }).why).toBe("dayLater");
        expect(step("WILL_RCV_LATERFROMSNDR", { postponedTo: "2026-12-24" })).toEqual({ action: "call", why: "dayCame" });
        expect(step("WILL_RCV_LATERFROMSNDR").why).toBe("dayUnknown");
    });

    it("never offers a step that cannot be done", () => {
        expect(step("NO_ANSWER", {}, { canResend: true, hasPhone: false })).toEqual({ action: "resend", why: "again" });
        expect(step("CLS", {}, { canResend: false, hasPhone: false })).toEqual({ action: "ask", why: "ask" });
    });

    it("asks for a call when a second trip failed too", () => {
        const again = failed("CLS", { resentAt: ago(1), statusChangedAt: ago(0.1) });
        expect(primeFailedTwice(again, "failed")).toBe(true);
        expect(step("CLS", { resentAt: ago(1), statusChangedAt: ago(0.1) })).toEqual({ action: "call", why: "twice" });
        expect(primeFailedTwice(failed("CLS", { resentAt: ago(0.05) }), "failed")).toBe(false);
    });
});

describe("primeWork", () => {
    it("calls a parcel late by its governorate, never before two days", () => {
        expect(primeLateAfterMs({ delivered: 40, days: 0.6 })).toBe(2 * DAY);
        expect(primeLateAfterMs({ delivered: 40, days: 1.1 })).toBeCloseTo(3.3 * DAY);
        // Too few parcels to know what is usual there.
        expect(primeLateAfterMs({ delivered: 3, days: 0.6 })).toBe(4 * DAY);
        const parcels = data({ slow: view({ sentAt: ago(2.5) }), fine: view({ sentAt: ago(1.5) }) });
        expect(primeWork(parcels, fast).map((w) => [w.orderId, w.kind])).toEqual([["slow", "late"]]);
        expect(primeWork(parcels, new Map())).toEqual([]);
    });

    it("lists a parcel Prime has not collected a day after it was sent, also once it is stuck", () => {
        const waiting = { status: "ONWAY", stepCode: "READYTOPICKUP", statusChangedAt: null };
        const work = primeWork(data({ new: view({ ...waiting, sentAt: ago(0.5) }), day: view({ ...waiting, sentAt: ago(1.2) }), week: view({ ...waiting, sentAt: ago(7) }) }), fast);
        expect(work.map((w) => [w.orderId, w.kind])).toEqual([["week", "not_picked"], ["day", "not_picked"]]);
    });

    it("keeps an order Prime delivered in part or at another price until it is closed", () => {
        const parts = { a: view({ status: "PART_DELIVERED", stepCode: "PART_SUCC", statusChangedAt: ago(9) }), b: view({ status: "DELIVERED_CHANGE_PRICE", stepCode: "SUCC_CHANGEPRICE" }) };
        expect(primeWork(data(parts), fast)).toMatchObject([{ orderId: "a", kind: "settle", since: ago(9) }, { orderId: "b", kind: "settle" }]);
        expect(primeWork(data(parts, { status: "delivered" }), fast)).toEqual([]);
        const can = { canResend: false, hasPhone: true, today: "2026-12-24" };
        expect(primeNextStep("settle", parts.a, { ...can, amountAgrees: true }).action).toBe("close");
        expect(primeNextStep("settle", parts.a, can).action).toBe("fix");
    });

    it("lists an order opened again after Prime closed its parcel", () => {
        expect(primeWork(data({ a: view({ status: "DELIVERED", stepCode: "DLEIVERD", statusChangedAt: ago(10) }) }), fast)).toMatchObject([{ orderId: "a", kind: "settle" }]);
        const deleted = { a: view({ cancelledAt: ago(3) }) };
        expect(primeWork(data(deleted), fast)).toMatchObject([{ orderId: "a", kind: "cancelled_by_prime" }]);
        expect(primeWork(data(deleted, { status: "confirmed" }), fast)).toEqual([]);
    });

    it("counts a resend as a new trip and leaves closed orders alone", () => {
        expect(primeWork(data({ a: view({ sentAt: ago(6), resentAt: ago(1) }) }), fast)).toEqual([]);
        expect(primeWork(data({ a: view({ sentAt: ago(6) }) }, { status: "completed" }), fast)).toEqual([]);
    });
});

describe("the call list and the postponed days", () => {
    const views = {
        noAnswer: failed("NO_ANSWER"),
        refused: failed("DENIED"),
        today: view({ status: "POSTPONED", stepCode: "POSTPONED", postponedTo: "2026-12-24" }),
        later: view({ status: "POSTPONED", stepCode: "POSTPONED", postponedTo: "2026-12-27" }),
        noDay: view({ status: "POSTPONED", stepCode: "POSTPONED" }),
    };

    it("calls the ones whose day came first, and nobody who refused or waits for another day", () => {
        const parcels = data(views);
        expect(primeCalls(primeWork(parcels, fast), parcels).map((c) => c.orderId)).toEqual(["today", "noAnswer"]);
    });

    it("groups the postponed by their day, without a day last", () => {
        const parcels = data(views);
        const work = primeWork(parcels, fast).filter((w) => w.kind === "postponed");
        expect(postponedByDay(work, parcels).map((g) => g.day)).toEqual(["2026-12-24", "2026-12-27", null]);
    });
});

describe("primeNotBack", () => {
    it("lists returns waiting three days, and ones Prime says were handed back a day ago", () => {
        const back = { status: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_WITH_PICKUPAGENT" };
        const rows = primeNotBack(data({ new: view({ ...back, statusChangedAt: ago(1) }), old: view({ ...back, statusChangedAt: ago(9) }), filed: view({ ...back, stepCode: "RTNARCHV", statusChangedAt: ago(1.5) }) }));
        expect(rows).toEqual([{ orderId: "old", days: 9, primeSaysBack: false }, { orderId: "filed", days: 1, primeSaysBack: true }]);
    });

    it("asks about all of them in one ticket Prime takes", () => {
        const t = (key: string, vars?: Record<string, string | number>) => `${key} ${JSON.stringify(vars ?? {})}`;
        const draft = primeNotBackDraft(Array.from({ length: 50 }, (_, i) => ({ orderNumber: `42612${i}`, caseId: i, days: 5 })), t);
        expect(draft.text.length).toBeLessThanOrEqual(PRIME_TICKET_MAX_CHARS);
        expect(draft.subject).toBe(PRIME_TICKET_SUBJECT.returnLate);
    });
});

describe("ticket turns", () => {
    it("waits on whoever did not write last, and reminds Prime after two days", () => {
        const from = (fromPrime: boolean, days: number) => primeTicketTurn({ open: true, messages: [{ at: ago(days), fromPrime }] });
        expect(from(true, 5)?.waitsOn).toBe("shop");
        expect(primeNudgeDays(from(true, 5) ?? undefined, NOW)).toBeNull();
        expect(primeNudgeDays(from(false, 1) ?? undefined, NOW)).toBeNull();
        expect(primeNudgeDays(from(false, 3) ?? undefined, NOW)).toBe(3);
        expect(primeTicketTurn({ open: false, messages: [] })).toBeNull();
    });
});
