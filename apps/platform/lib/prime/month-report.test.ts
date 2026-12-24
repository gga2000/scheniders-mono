import { describe, expect, it } from "vitest";
import { primeMonthKey, primeMonthOutcome, primeMonthPayments, primeMonthRange, primeMonthReport, primeRecentMonths, type PrimeMonthParcel } from "./month-report";

const parcel = (orderStatus: string, collected: number | null = 12500, fee: number | null = 5000): PrimeMonthParcel => ({
    orderNumber: "1",
    customerName: "زبون",
    city: "الكوت",
    sentAt: "2026-11-02T08:00:00.000Z",
    orderStatus,
    collected,
    fee,
    primeStatus: null,
    shipmentStatus: null,
    stepCode: null,
    primeCancelled: false,
});

describe("primeMonthReport", () => {
    it("counts each outcome and sums cash and fees only on delivered parcels", () => {
        const report = primeMonthReport([
            parcel("delivered", 18000, 5000),
            parcel("completed", 12000, 5000),
            parcel("rejected"),
            parcel("return_pending"),
            parcel("cancelled"),
            parcel("in_transit"),
            parcel("confirmed"),
            parcel("new"),
        ]);
        expect(report).toEqual({ sent: 8, delivered: 2, returned: 2, cancelled: 1, open: 2, collected: 30000, fees: 10000 });
    });

    it("treats unknown cash and fee as zero", () => {
        expect(primeMonthReport([parcel("delivered", null, null)])).toMatchObject({ delivered: 1, collected: 0, fees: 0 });
    });

    it("reports an empty month", () => {
        expect(primeMonthReport([])).toEqual({ sent: 0, delivered: 0, returned: 0, cancelled: 0, open: 0, collected: 0, fees: 0 });
    });
});

describe("primeMonthOutcome", () => {
    it("files a parcel Prime has not finished under its order's status", () => {
        expect(primeMonthOutcome(parcel("delivered"))).toBe("delivered");
        expect(primeMonthOutcome(parcel("rejected"))).toBe("returned");
        expect(primeMonthOutcome(parcel("cancelled"))).toBe("cancelled");
        expect(primeMonthOutcome({ ...parcel("in_transit"), shipmentStatus: "ONWAY", stepCode: "ONWAY" })).toBe("open");
        expect(primeMonthOutcome(parcel("suspended"))).toBe("other");
    });

    it("takes Prime's word for a parcel it finished, though the order still says in transit (PG-16)", () => {
        const onTheWay = parcel("in_transit");
        expect(primeMonthOutcome({ ...onTheWay, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER", stepCode: "RTN_INSTORE" })).toBe("returned");
        expect(primeMonthOutcome({ ...onTheWay, shipmentStatus: "PART_DELIVERED", stepCode: "PART_SUCC" })).toBe("delivered");
        expect(primeMonthOutcome({ ...onTheWay, primeCancelled: true })).toBe("cancelled");
        expect(primeMonthReport([{ ...onTheWay, shipmentStatus: "FAILED_DELIVER_RETURNED_TO_SENDER" }])).toMatchObject({ returned: 1, open: 0 });
    });
});

describe("Baghdad months", () => {
    it("names a month by Baghdad time, so 22:00 UTC on the last day is already next month", () => {
        expect(primeMonthKey(Date.parse("2026-10-31T21:30:00Z"))).toBe("2026-11");
        expect(primeMonthKey(Date.parse("2026-10-31T20:59:00Z"))).toBe("2026-10");
    });

    it("gives the exact range of a month, end exclusive", () => {
        expect(primeMonthRange("2026-11")).toEqual({ from: "2026-10-31T21:00:00.000Z", to: "2026-11-30T21:00:00.000Z" });
        expect(primeMonthRange("2026-12")?.to).toBe("2026-12-31T21:00:00.000Z");
        expect(primeMonthRange("2026-13")).toBeNull();
        expect(primeMonthRange("nope")).toBeNull();
    });

    it("lists recent months newest first across a year end", () => {
        expect(primeRecentMonths(Date.parse("2027-01-10T10:00:00Z"), 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
    });
});

describe("primeMonthPayments", () => {
    const pay = (id: number, at: string | null) => ({ id, at, amount: 1 });

    it("takes the Baghdad month's payments, oldest first", () => {
        const list = [pay(3, "2026-12-16T09:00:00Z"), pay(2, "2026-11-30T21:30:00Z"), pay(1, "2026-11-30T20:30:00Z")];
        // 21:30Z on 30 Nov is already 1 Dec in Baghdad.
        expect(primeMonthPayments(list, "2026-12", 3)?.map((p) => p.id)).toEqual([2, 3]);
    });

    it("says nothing when the list does not reach back to the month's start", () => {
        const list = [pay(3, "2026-12-16T09:00:00Z"), pay(2, "2026-12-10T09:00:00Z")];
        expect(primeMonthPayments(list, "2026-12", 2)).toBeNull();
        // A shorter list than Prime's page is all there is.
        expect(primeMonthPayments(list, "2026-12", 20)?.map((p) => p.id)).toEqual([2, 3]);
    });
});
