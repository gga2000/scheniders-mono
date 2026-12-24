import { describe, expect, it } from "vitest";
import { openSpans, quietForecast, quietHeatmap, quietMonths, quietStageTimes, quietWeeks, rejectionRows } from "./dashboard-quiet";

const week = (current: number | null, previous: number | null) => ({ label: "Orders", current, previous, delta: null, deltaPct: null, isFinancial: false });

describe("quiet dashboard cards", () => {
    it("a card is quiet only when every number in it is empty", () => {
        const cell = (count: number) => ({ dayOfWeek: 0, hour: 1, count, intensity: 0 });
        expect(quietHeatmap([cell(0), cell(0)])).toBe(true);
        expect(quietHeatmap([cell(0), cell(1)])).toBe(false);
        const stage = (sampleSize: number) => ({ label: "x", avgHours: 0, sampleSize });
        expect(quietStageTimes([stage(0), stage(0)])).toBe(true);
        expect(quietStageTimes([stage(0), stage(3)])).toBe(false);
        expect(quietForecast({ ordersThisMonth: 0 })).toBe(true);
        expect(quietForecast({ ordersThisMonth: 1 })).toBe(false);
        expect(quietMonths([{ orders: 0 }, { orders: 2 }])).toBe(false);
        expect(quietMonths([])).toBe(true);
    });

    it("a week that fell to zero still shows", () => {
        expect(quietWeeks([week(0, 0), week(null, null)])).toBe(true);
        expect(quietWeeks([week(0, 12)])).toBe(false);
    });

    it("lists a city from 5 orders with a refusal, worst first", () => {
        const s = (total: number, rejected: number) => ({ total, rejected, rate: Math.round((rejected / total) * 100) });
        expect(rejectionRows({ بغداد: s(20, 2), البصرة: s(4, 4), كربلاء: s(5, 2), بابل: s(9, 0) }).map(([city]) => city)).toEqual(["كربلاء", "بغداد"]);
    });
});

describe("openSpans", () => {
    it("keeps the design when every card has data", () => {
        expect(openSpans([5, 7], [true, true])).toEqual([5, 7]);
    });
    it("shares the room of the quiet ones", () => {
        expect(openSpans([5, 7], [false, true])).toEqual([0, 12]);
        expect(openSpans([5, 4, 3], [true, false, true])).toEqual([6, 0, 6]);
        expect(openSpans([5, 7], [false, false])).toEqual([0, 0]);
    });
});
