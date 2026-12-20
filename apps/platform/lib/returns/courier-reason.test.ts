import { describe, expect, it } from "vitest";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { courierReturnReason } from "./courier-reason";

const view = (over: Partial<PrimeShipmentView> = {}): PrimeShipmentView => ({
    caseId: 52176701,
    status: "FAILED_DELIVER_RETURNED_TO_SENDER",
    stepCode: "RTN_WITH_PICKUPAGENT",
    stepName: "راجع عند مندوب الأستلام",
    sentAt: "2026-12-10T12:00:00Z",
    receiptAmountIqd: 29_750,
    shipmentCharge: 5_000,
    checkedAt: null,
    statusChangedAt: null,
    pending: false,
    pushError: null,
    cancelledAt: null,
    cancelRefusedAt: null,
    resentAt: null,
    returnReason: "DENIED",
    postponeReason: null,
    postponedTo: null,
    problemCheckedAt: null,
    problemCheckedBy: null,
    problemNote: null,
    warnedAt: null,
    warnedBy: null,
    ...over,
});

describe("courierReturnReason", () => {
    it("gives Prime's own words for a parcel coming back", () => {
        expect(courierReturnReason(view())).toBe("رفض الطلب");
        expect(courierReturnReason(view({ returnReason: "CLS" }))).toBe("الهاتف مغلق");
    });

    it("keeps text Prime wrote out, and falls back to the put-off reason", () => {
        expect(courierReturnReason(view({ returnReason: "الزبون سافر" }))).toBe("الزبون سافر");
        expect(courierReturnReason(view({ returnReason: null, postponeReason: "CUST_NOT_AVAILABLE" }))).toBe("الزبون غير متواجد");
    });

    it("counts a failed delivery still with the driver", () => {
        expect(courierReturnReason(view({ status: "CNCL", stepCode: "RTN_WITHAGENT", returnReason: "NO_ANSWER" }))).toBe("لم يرد");
    });

    it("asks as before when there is nothing safe to file", () => {
        expect(courierReturnReason(undefined)).toBeNull();
        expect(courierReturnReason(view({ returnReason: null }))).toBeNull();
        expect(courierReturnReason(view({ returnReason: "ST_NOT_AVAILABLE" }))).toBeNull();
        expect(courierReturnReason(view({ returnReason: "  " }))).toBeNull();
    });

    it("ignores a parcel the store pulled back or one still on its way out", () => {
        expect(courierReturnReason(view({ cancelledAt: "2026-12-11T09:00:00Z" }))).toBeNull();
        expect(courierReturnReason(view({ status: "ONWAY", stepCode: "ONWAY" }))).toBeNull();
    });
});
