import { describe, expect, it } from "vitest";
import { addDaysToDayKey, belongsInWindow, toBaghdadDayKey, windowFromDateFilter } from "@/lib/order-window";
import { listDayCounts, listOrdersIn, mergeListDays, OrderListDaysSchema, type OrderListDays } from "./list-days";

type ListedOrder = { created_at: string; scheduled_date: string | null; is_archived: boolean };

/**
 * get_orders_list_days's grouping, done here on plain rows: archived orders
 * out, then one pair per (Baghdad day placed, other day scheduled for).
 */
function pairsOf(orders: readonly ListedOrder[]): OrderListDays {
    const byPair = new Map<string, OrderListDays[number]>();
    for (const order of orders) {
        if (order.is_archived) continue;
        const placed = toBaghdadDayKey(order.created_at);
        if (!placed) continue;
        const scheduled = order.scheduled_date && order.scheduled_date !== placed ? order.scheduled_date : null;
        const key = `${placed}|${scheduled ?? ""}`;
        const pair = byPair.get(key);
        byPair.set(key, { placed, scheduled, n: (pair?.n ?? 0) + 1 });
    }
    return [...byPair.values()];
}

/** What the list shows for a range of days: lib/order-window's own rule. */
const listLength = (orders: readonly ListedOrder[], from: string, to: string) =>
    orders.filter((order) => belongsInWindow(order, windowFromDateFilter(from, to))).length;

// Baghdad is UTC+3: 21:30 UTC on the 9th is 00:30 on the 10th in Baghdad.
const ORDERS: ListedOrder[] = [
    { created_at: "2026-11-09T21:30:00Z", scheduled_date: null, is_archived: false },
    { created_at: "2026-11-10T08:00:00Z", scheduled_date: null, is_archived: false },
    { created_at: "2026-11-10T09:00:00Z", scheduled_date: "2026-11-12", is_archived: false },
    { created_at: "2026-11-10T10:00:00Z", scheduled_date: "2026-11-10", is_archived: false },
    { created_at: "2026-11-10T11:00:00Z", scheduled_date: null, is_archived: true },
    { created_at: "2026-11-10T20:59:00Z", scheduled_date: null, is_archived: false },
    { created_at: "2026-11-10T21:00:00Z", scheduled_date: null, is_archived: false },
    { created_at: "2026-11-11T07:00:00Z", scheduled_date: "2026-11-14", is_archived: false },
    { created_at: "2026-11-12T07:00:00Z", scheduled_date: null, is_archived: false },
    { created_at: "2026-11-01T07:00:00Z", scheduled_date: "2026-11-11", is_archived: false },
    { created_at: "2026-11-01T08:00:00Z", scheduled_date: "2026-11-12", is_archived: true },
];

describe("the date picker's counts follow the list", () => {
    const pairs = pairsOf(ORDERS);
    const days = Array.from({ length: 16 }, (_, i) => addDaysToDayKey("2026-10-31", i));

    it("gives every day the length of that day's list", () => {
        const counts = listDayCounts(pairs);
        for (const day of days) expect(counts[day] ?? 0, day).toBe(listLength(ORDERS, day, day));
    });

    it("gives every range the length of that range's list, a postponed order once", () => {
        for (const from of days) {
            for (const to of days.filter((day) => day >= from)) {
                expect(listOrdersIn(pairs, [from, to]), `${from}..${to}`).toBe(listLength(ORDERS, from, to));
            }
        }
    });

    it("does not add up the days of a range, which counts a postponed order on each of its days", () => {
        const counts = listDayCounts(pairs);
        const range = ["2026-11-10", "2026-11-12"] as const;
        const sumOfDays = (counts["2026-11-10"] ?? 0) + (counts["2026-11-11"] ?? 0) + (counts["2026-11-12"] ?? 0);
        expect(sumOfDays).toBe(listOrdersIn(pairs, range) + 1);
        expect(listOrdersIn(pairs, range)).toBe(listLength(ORDERS, ...range));
    });

    it("leaves archived orders out", () => {
        expect(listDayCounts(pairs)["2026-11-01"]).toBe(1);
    });
});

describe("mergeListDays", () => {
    it("keeps a pair both windows answered once", () => {
        const older: OrderListDays = [
            { placed: "2025-11-20", scheduled: "2025-12-02", n: 3 },
            { placed: "2025-11-21", scheduled: null, n: 4 },
        ];
        const recent: OrderListDays = [
            { placed: "2025-11-20", scheduled: "2025-12-02", n: 3 },
            { placed: "2025-12-02", scheduled: null, n: 5 },
        ];
        const merged = mergeListDays(older, recent);
        expect(merged).toHaveLength(3);
        expect(listDayCounts(merged)).toEqual({ "2025-11-20": 3, "2025-11-21": 4, "2025-12-02": 8 });
        expect(listOrdersIn(merged, ["2025-11-01", "2025-12-31"])).toBe(12);
    });

    it("reads a window not loaded yet as no orders", () => {
        expect(mergeListDays(undefined, [{ placed: "2026-11-29", scheduled: null, n: 2 }])).toEqual([
            { placed: "2026-11-29", scheduled: null, n: 2 },
        ]);
        expect(mergeListDays(undefined, undefined)).toEqual([]);
    });
});

describe("OrderListDaysSchema", () => {
    it("takes the function's answer and refuses anything else", () => {
        expect(OrderListDaysSchema.parse([{ placed: "2026-11-10", scheduled: null, n: 1 }])).toHaveLength(1);
        expect(() => OrderListDaysSchema.parse([{ placed: "2026-11-10", scheduled: null, n: 0 }])).toThrow();
        expect(() => OrderListDaysSchema.parse([{ placed: "10/11/2026", scheduled: null, n: 1 }])).toThrow();
        expect(() => OrderListDaysSchema.parse({ "2026-11-10": 3 })).toThrow();
    });
});
