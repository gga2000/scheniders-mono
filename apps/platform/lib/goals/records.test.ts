import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasRecords, liveRecords, monthParts, readShopRecords, recordWins, shopRecordsSchema, yesterdayWin, type RecordWin, type ShopRecords } from "./records";
import type { ShopDay } from "./shop-day";

const zeros = (n: number) => Array.from({ length: n }, () => 0);
const at = (n: number, index: number, value: number) => zeros(n).map((zero, i) => (i === index ? value : zero));

/** Thursday 24 December 2026; `days` start on 1 October, so 23 December is the last of 84. */
const FROM = "2026-10-01";
const DAYS = 84;
const index = (day: string) => Math.round((Date.parse(day) - Date.parse(FROM)) / 86_400_000);
const daysWith = (orders: Record<string, number>): number[] => {
    const days = zeros(DAYS);
    for (const [day, n] of Object.entries(orders)) days[index(day)] = n;
    return days;
};
const records = (over: Partial<ShopRecords> = {}): ShopRecords => ({
    until: "2026-12-23", since: "2026-05-01", from: FROM, days: zeros(DAYS),
    hour: { day: "2026-05-29", hour: 16, orders: 9, hours: at(24, 16, 9) },
    day: { day: "2026-05-29", orders: 40 },
    week: { day: "2026-05-23", orders: 150, days: [10, 20, 20, 20, 20, 20, 40] },
    month: { day: "2026-06-01", orders: 500 },
    ...over,
});
const today = (over: Partial<ShopDay> = {}): ShopDay => ({
    day: "2026-12-24", goal: null, orders: 0, hours: zeros(24), before: zeros(14),
    reached_at: null, last_order_at: null, first_order: null, ...over,
});
const find = <K extends RecordWin["kind"]>(wins: RecordWin[], kind: K) => wins.find((win): win is Extract<RecordWin, { kind: K }> => win.kind === kind);

describe("yesterdayWin", () => {
    const TODAY = "2026-12-24";
    const five = { "2026-12-01": 6, "2026-12-03": 8, "2026-12-06": 30, "2026-12-09": 12, "2026-12-10": 4 };
    const yesterday = { day: "2026-12-23", orders: 41 };
    const hour = { day: "2026-12-23", hour: 21, orders: 14, hours: at(24, 21, 14) };

    it("says the rarest: the best day of all, then of its month, then the best hour", () => {
        const all = daysWith({ ...five, "2026-12-23": 41 });
        expect(yesterdayWin(records({ days: all, day: yesterday, hour }), TODAY)).toEqual({ kind: "ever" });
        const month = daysWith({ ...five, "2026-12-23": 31 });
        expect(yesterdayWin(records({ days: month, hour }), TODAY)).toEqual({ kind: "month" });
        const usual = daysWith({ ...five, "2026-12-23": 20 });
        expect(yesterdayWin(records({ days: usual, hour }), TODAY)).toEqual({ kind: "hour", hour: 21, orders: 14 });
    });

    it("is silent on an ordinary day, a day that only equals the best, a luck of one or two orders, and in a shop's first two weeks", () => {
        expect(yesterdayWin(records({ days: daysWith({ ...five, "2026-12-23": 30 }) }), TODAY)).toBeNull();
        const few = { day: { day: "2026-12-23", orders: 2 }, hour: { day: "2026-12-23", hour: 9, orders: 2, hours: at(24, 9, 2) } };
        expect(yesterdayWin(records({ days: daysWith({ "2026-12-23": 2 }), ...few }), TODAY)).toBeNull();
        expect(yesterdayWin(records({ since: "2026-12-12", days: daysWith({ "2026-12-23": 41 }), day: yesterday }), TODAY)).toBeNull();
    });

    it("is silent when the records are not up to yesterday: around midnight they can be a day behind", () => {
        expect(yesterdayWin(records({ days: daysWith({ "2026-12-23": 41 }), day: yesterday }), "2026-12-25")).toBeNull();
    });

    it("on the first of the month looks back at the whole month that ended", () => {
        const days = [...daysWith(five), ...Array.from({ length: 7 }, () => 0), 33];
        expect(yesterdayWin(records({ until: "2026-12-31", days }), "2027-01-01")).toEqual({ kind: "month" });
    });
});

describe("recordWins", () => {
    it("an hour wins only by passing the best hour there was, never by equalling it", () => {
        expect(recordWins(records(), today({ orders: 9, hours: at(24, 13, 9) }))).toEqual([]);
        const win = find(recordWins(records(), today({ orders: 10, hours: at(24, 13, 10) })), "hour");
        expect(win).toMatchObject({ hour: 13, orders: 10, before: { day: "2026-05-29", orders: 9 } });
    });

    it("one or two orders are never a rush, however quiet the shop", () => {
        const quiet = records({ hour: { day: "2026-05-29", hour: 16, orders: 1, hours: at(24, 16, 1) }, day: { day: "2026-05-29", orders: 1 } });
        expect(recordWins(quiet, today({ orders: 2, hours: at(24, 13, 2) }))).toEqual([]);
    });

    it("a day wins its month once the month has five days with orders", () => {
        const four = { "2026-12-01": 6, "2026-12-03": 8, "2026-12-06": 30, "2026-12-09": 12 };
        const day = today({ orders: 31 });
        expect(find(recordWins(records({ days: daysWith(four) }), day), "day")).toBeUndefined();
        const win = find(recordWins(records({ days: daysWith({ ...four, "2026-12-10": 4 }) }), day), "day");
        expect(win).toMatchObject({ ever: false, orders: 31, before: { day: "2026-12-06", orders: 30 } });
        expect(win?.days).toHaveLength(24);
        expect(win?.days.at(-1)).toBe(31);
        expect(find(recordWins(records({ days: daysWith({ ...four, "2026-12-10": 4 }) }), today({ orders: 30 })), "day")).toBeUndefined();
    });

    it("the best day of all is that, on any day of the month", () => {
        expect(find(recordWins(records(), today({ orders: 41 })), "day")).toMatchObject({ ever: true, before: { day: "2026-05-29", orders: 40 } });
    });

    it("tells the week that ended from Saturday to Monday, and the weekday that usually wins", () => {
        // Weeks from Saturday: 12 December is one, 19 December is this one.
        const days = daysWith({ "2026-11-19": 20, "2026-11-26": 20, "2026-12-03": 20, "2026-12-10": 20, "2026-12-12": 3, "2026-12-14": 25, "2026-12-17": 9 });
        const on = (day: string, until: string) => recordWins(records({ until, days: days.slice(0, index(day)) }), today({ day }));
        expect(find(on("2026-12-19", "2026-12-18"), "week")).toEqual({ kind: "week", week: "2026-12-12", days: [3, 0, 25, 0, 0, 9, 0], best: 2, usual: 5 });
        expect(find(on("2026-12-21", "2026-12-20"), "week")).toBeDefined();
        expect(find(on("2026-12-22", "2026-12-21"), "week")).toBeUndefined();
        expect(find(on("2026-12-18", "2026-12-17"), "week")).toBeUndefined();
    });

    it("keeps quiet in a shop's first two weeks, and when the two reads are of different days", () => {
        const rush = today({ orders: 99, hours: at(24, 13, 99) });
        expect(hasRecords(records({ since: "2026-12-11" }))).toBe(false);
        expect(recordWins(records({ since: "2026-12-11" }), rush)).toEqual([]);
        expect(hasRecords(records({ since: "2026-12-10" }))).toBe(true);
        expect(recordWins(records(), today({ ...rush, day: "2026-12-25" }))).toEqual([]);
        expect(hasRecords(records({ since: null, hour: null, day: null, week: null, month: null }))).toBe(false);
    });
});

describe("liveRecords", () => {
    it("adds today to its week and month, and to the records it beat", () => {
        const days = daysWith({ "2026-12-01": 380, "2026-12-19": 100 });
        const live = liveRecords(records({ days }), today({ orders: 130, hours: at(24, 10, 8) }));
        expect(live.day).toEqual({ day: "2026-12-24", orders: 130 });
        expect(live.hour?.day).toBe("2026-05-29");
        expect(live.week).toEqual({ day: "2026-12-19", orders: 230, days: [100, 0, 0, 0, 0, 130, 0] });
        expect(live.month).toEqual({ day: "2026-12-01", orders: 610 });
        expect(live.until).toBe("2026-12-24");
        expect(live.days).toHaveLength(DAYS + 1);
    });

    it("leaves the records alone on an ordinary day", () => {
        expect(liveRecords(records(), today({ orders: 5, hours: at(24, 10, 5) }))).toMatchObject({ hour: { orders: 9 }, day: { orders: 40 }, week: { orders: 150 }, month: { orders: 500 } });
    });
});

describe("monthParts", () => {
    const december = { year: 2026, month: 11 };

    it("cuts the days so far into four parts of one length, with the month's first best day", () => {
        const { parts, best, orders } = monthParts(records({ until: "2026-12-24", days: [...daysWith({ "2026-12-01": 6, "2026-12-06": 85, "2026-12-09": 85, "2026-11-30": 200 }), 3] }), december);
        expect(parts).toEqual([
            { from: "2026-12-01", to: "2026-12-06", orders: 91 },
            { from: "2026-12-07", to: "2026-12-12", orders: 85 },
            { from: "2026-12-13", to: "2026-12-18", orders: 0 },
            { from: "2026-12-19", to: "2026-12-24", orders: 3 },
        ]);
        expect(best).toEqual({ day: "2026-12-06", orders: 85 });
        expect(orders).toBe(179);
    });

    it("goes day by day in the month's first week", () => {
        const { parts } = monthParts(records({ until: "2026-12-02", days: daysWith({ "2026-12-02": 9 }).slice(0, -21) }), december);
        expect(parts).toEqual([{ from: "2026-12-01", to: "2026-12-01", orders: 0 }, { from: "2026-12-02", to: "2026-12-02", orders: 9 }]);
    });

    it("a month without orders has its parts and no best day", () => {
        const { parts, best, orders } = monthParts(records(), { year: 2026, month: 10 });
        expect(parts.map((part) => part.to)).toEqual(["2026-11-08", "2026-11-15", "2026-11-23", "2026-11-30"]);
        expect([best, orders]).toEqual([null, 0]);
    });
});

describe("readShopRecords", () => {
    beforeEach(() => localStorage.clear());

    it("reads once a day on a device", async () => {
        const rpc = vi.fn(async () => ({ data: records(), error: null }));
        const client = { rpc } as unknown as SupabaseClient;
        await readShopRecords(client, "a", "2026-12-24");
        expect(await readShopRecords(client, "a", "2026-12-24")).toEqual(shopRecordsSchema.parse(records()));
        expect(rpc).toHaveBeenCalledTimes(1);
        await readShopRecords(client, "a", "2026-12-25");
        await readShopRecords(client, "b", "2026-12-24");
        expect(rpc).toHaveBeenCalledTimes(3);
    });

    it("throws what the database refused", async () => {
        const client = { rpc: async () => ({ data: null, error: new Error("no") }) } as unknown as SupabaseClient;
        await expect(readShopRecords(client, "c", "2026-12-24")).rejects.toThrow("no");
    });
});
