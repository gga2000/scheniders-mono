import { describe, expect, it } from "vitest";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import type { PrimeProblem } from "@/lib/prime/problems";
import { ageTone, returnLanes, type LaneOrder } from "./lanes";


const view = (over: Partial<PrimeShipmentView> = {}): PrimeShipmentView => ({
    caseId: 52176701,
    status: "ONWAY",
    stepCode: "READYTOPICKUP",
    stepName: "جاهز للبيك اب",
    sentAt: "2026-11-03T12:00:00Z",
    receiptAmountIqd: 36_750,
    shipmentCharge: 5_000,
    checkedAt: "2026-11-03T14:05:00Z",
    statusChangedAt: "2026-11-03T13:00:00Z",
    pending: false,
    pushError: null,
    cancelledAt: null,
    cancelRefusedAt: null,
    resentAt: null,
    returnReason: null,
    postponeReason: null,
    postponedTo: null,
    problemCheckedAt: null,
    problemCheckedBy: null,
    problemNote: null,
    warnedAt: null,
    warnedBy: null,
    ...over,
});

const NOW = Date.parse("2026-12-19T12:00:00Z");
const problem = (orderId: string, since: string): PrimeProblem => ({ orderId, kind: "returning", since, handled: false });
const order = (id: string, price: number): LaneOrder => ({ id, order_id: `N${id}`, customer_name: id, price });

describe("returnLanes", () => {
    it("splits by where the parcel is, oldest first, and sums what is still at Prime", () => {
        const views = new Map<string, PrimeShipmentView>([
            ["a", view({ status: "RTN", stepCode: "RTN_WITH_PICKUPAGENT" })],
            ["b", view({ status: "RTN", stepCode: "RTN_WITHLIAISONAGENT" })],
            ["c", view({ status: "RTN", stepCode: "RTN_WITH_PICKUPAGENT" })],
            ["d", view({ status: "RTN", stepCode: "RETURNED_TO_CUSTOMER" })],
        ]);
        const orders = new Map([["a", order("a", 30_000)], ["b", order("b", 20_000)], ["c", order("c", 10_000)], ["d", order("d", 99_000)]]);
        const lanes = returnLanes(
            [problem("a", "2026-12-17T12:00:00Z"), problem("b", "2026-12-18T12:00:00Z"), problem("c", "2026-11-10T12:00:00Z"), problem("d", "2026-12-01T00:00:00Z")],
            views, orders, NOW,
        );
        expect(lanes.ready.map((p) => p.orderId)).toEqual(["c", "a"]);
        expect(lanes.onTheWay.map((p) => p.orderId)).toEqual(["b"]);
        expect(lanes.handedBack.map((p) => p.orderId)).toEqual(["d"]);
        // The parcel already with the shop is not counted as at Prime.
        expect(lanes.atPrime).toEqual({ count: 3, value: 60_000, oldestDays: 39 });
    });

    it("leaves out a parcel with no shipment or order", () => {
        const lanes = returnLanes([problem("x", "2026-12-18T12:00:00Z")], new Map(), new Map(), NOW);
        expect(lanes.atPrime.count).toBe(0);
        expect(lanes.ready).toEqual([]);
    });
});

describe("ageTone", () => {
    it("is red past a week, amber from three days", () => {
        expect(ageTone(8)).toBe("late");
        expect(ageTone(7)).toBe("slow");
        expect(ageTone(3)).toBe("slow");
        expect(ageTone(2)).toBe("fresh");
    });
});
