import { describe, expect, it } from "vitest";
import { callOutcomesOf, phoneDockOf } from "./phone-dock";

describe("phoneDockOf: what an open order offers at the bottom of a phone", () => {
    it("starts with the call for an order nobody has spoken to yet", () => {
        for (const status of ["new", "no_response", "pending_checkout"] as const) {
            expect(phoneDockOf({ status })).toEqual({ kind: "call" });
        }
    });

    it("asks what came of the call once the customer was contacted", () => {
        expect(phoneDockOf({ status: "contacted" })).toEqual({ kind: "outcome" });
    });

    it("moves a parcel one step on", () => {
        expect(phoneDockOf({ status: "confirmed" })).toEqual({ kind: "step", next: "in_transit" });
        expect(phoneDockOf({ status: "in_transit" })).toEqual({ kind: "step", next: "delivered" });
        expect(phoneDockOf({ status: "delivered" })).toEqual({ kind: "step", next: "completed" });
    });

    it("never ships a practice order", () => {
        expect(phoneDockOf({ status: "confirmed", is_test: true })).toEqual({ kind: "rest" });
    });

    it("asks whether the refund arrived, and only on a refund order", () => {
        expect(phoneDockOf({ status: "return_pending", is_return: true })).toEqual({ kind: "refund" });
        expect(phoneDockOf({ status: "return_pending" })).toEqual({ kind: "rest" });
    });

    it("rests on an order that waits for nothing", () => {
        for (const status of ["completed", "cancelled", "rejected", "suspended", "refund_delivered", "refund_failed"] as const) {
            expect(phoneDockOf({ status })).toEqual({ kind: "rest" });
        }
    });
});

describe("callOutcomesOf", () => {
    it("leads with the yes and leaves out what the order already is", () => {
        expect(callOutcomesOf({ status: "new" })).toEqual({ main: "confirmed", others: ["contacted", "no_response", "cancelled"] });
        expect(callOutcomesOf({ status: "contacted" }).others).toEqual(["no_response", "cancelled"]);
        expect(callOutcomesOf({ status: "no_response" }).others).toEqual(["contacted", "cancelled"]);
    });
});
