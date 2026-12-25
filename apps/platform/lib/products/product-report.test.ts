import { describe, expect, it } from "vitest";
import { aroundChange, curvePoints, dayPlace, groupMarks, orderCount, otherChangeNear, refusedShare, reportByUnit, reportDay, steps, type ProductReport, type ReportDay, type ReportMark } from "./product-report";

const DAY = 86_400_000;
const day = (i: number) => new Date(Date.UTC(2026, 8, 12) + i * DAY).toISOString().slice(0, 10);
const days = (n: number, orders: (i: number) => number): ReportDay[] => Array.from({ length: n }, (_, i) => ({ day: day(i), orders: orders(i) }));
const mark = (i: number, kind: ReportMark["kind"] = "price"): ReportMark => ({ at: `${day(i)}T09:00:00Z`, kind, before: null, after: null });

describe("curvePoints", () => {
    it("makes 13 whole weeks of 90 days, the last one ending today", () => {
        const points = curvePoints(days(104, () => 1), 90);
        expect(points).toHaveLength(13);
        expect(points.every((p) => p.orders === 7)).toBe(true);
        expect(points[12].to).toBe(day(103));
    });
    it("shows every day of a month and four weeks at a time over a year", () => {
        expect(curvePoints(days(44, () => 2), 30)).toHaveLength(30);
        const year = curvePoints(days(379, () => 1), 365);
        expect(year).toHaveLength(13);
        expect(year[0].orders).toBe(28);
    });
});

describe("marks", () => {
    const points = curvePoints(days(104, () => 1), 90);
    it("sit at their own day along the curve", () => {
        expect(dayPlace(day(103), points)).toBe(1);
        expect(dayPlace(day(16), points)).toBe(0);
        expect(dayPlace(points[6].from, points)).toBeCloseTo(0.464, 2);
    });
    it("close together stand as one pin", () => {
        const groups = groupMarks([mark(60), mark(30), mark(61, "photo")], points, 0.05);
        expect(groups.map((g) => g.marks.length)).toEqual([1, 2]);
    });
    it("fall on their Baghdad day", () => {
        expect(reportDay("2026-12-23T22:30:00Z")).toBe("2026-12-24");
    });
});

describe("aroundChange", () => {
    it("compares orders a day on both sides, without the day itself", () => {
        const list = days(60, (i) => (i < 30 ? 3 : i === 30 ? 50 : 6));
        expect(aroundChange(list, day(30), day(30), day(0))).toEqual({ before: 3, after: 6, beforeDays: 14, afterDays: 14, few: false });
    });
    it("uses the days there are, and says nothing under three", () => {
        const list = days(35, () => 2);
        expect(aroundChange(list, day(30), day(30), day(0))?.afterDays).toBe(4);
        expect(aroundChange(list, day(32), day(32), day(0))).toBeNull();
    });
    it("does not count days before the product was made", () => {
        const list = days(60, (i) => (i >= 25 ? 2 : 0));
        expect(aroundChange(list, day(30), day(30), day(25))).toMatchObject({ before: 2, beforeDays: 5 });
    });
    it("knows when something else changed in the same weeks", () => {
        expect(otherChangeNear([mark(30), mark(40)], day(30), day(30))).toBe(true);
        expect(otherChangeNear([mark(30), mark(50)], day(30), day(30))).toBe(false);
    });
});

describe("figures", () => {
    it("measures refusals over parcels that reached a door", () => {
        const o = { delivered: 197, returned: 33, no_answer: 43, cancelled: 33, open: 8 };
        expect(orderCount(o)).toBe(314);
        expect(refusedShare(o)).toBeCloseTo(0.143, 3);
        expect(refusedShare({ delivered: 0, returned: 0 })).toBeNull();
    });
});

describe("reportByUnit", () => {
    const at = "2026-12-01T09:00:00Z";
    const report = {
        marks: [{ at, kind: "price", before: "2000", after: "2200" }, { at, kind: "store_price", before: null, after: null }, { at, kind: "name", before: "2000", after: "2200" }],
        costs: [{ at, cost: null }, { at, cost: 1500 }],
        prices: [{ at, price: 2000 }],
    } as ProductReport;

    it("reads something sold by 100 grams as the kilo", () => {
        const kilo = reportByUnit(report, { unit: "kg", step: 0.1 });
        expect(kilo.marks.map((m) => m.after)).toEqual(["22000", null, "2200"]);
        expect(kilo.costs?.map((c) => c.cost)).toEqual([null, 15000]);
        expect(kilo.prices[0].price).toBe(20000);
    });

    it("leaves something sold by the piece as it is", () => {
        expect(reportByUnit(report, null)).toBe(report);
    });
});

describe("steps", () => {
    const at = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * DAY).toISOString();
    const ms = (i: number) => Date.parse(at(i));
    it("starts from what held before the window", () => {
        expect(steps([{ at: at(0), value: 10 }, { at: at(20), value: 12 }], ms(10), ms(30))).toEqual([{ at: ms(10), value: 10 }, { at: ms(20), value: 12 }]);
    });
    it("starts at the first value when there was none, and is empty without any", () => {
        expect(steps([{ at: at(20), value: 12 }], ms(10), ms(30))).toEqual([{ at: ms(20), value: 12 }]);
        expect(steps([], ms(10), ms(30))).toEqual([]);
    });
});
