import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { Order } from "@/types/order";
import type { RoadParcel } from "@/lib/finance/cash-on-the-road";
import { useCashPosition } from "./use-cash-position";
import { withOnTheRoad } from "./use-finance-orders";

// 2026-10-31 12:00 Baghdad.
const NOW = new Date("2026-10-31T09:00:00.000Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

const order = (over: Partial<Order>): Order =>
    ({ id: "o", order_id: "SCH-1", status: "in_transit", price: 10000, items: [], created_at: ago(40), updated_at: ago(1), ...over }) as Order;

/**
 * The road get_cash_on_the_road would answer for these rows when every
 * in-transit sale is out for delivery: its price (0 when prepaid), aged from
 * its updated_at. The tests below that need another answer pass their own.
 */
function roadOf(orders: Order[]): Map<string, RoadParcel> {
    return new Map(
        orders
            .filter((o) => o.status === "in_transit" && !o.is_return && !o.is_test)
            .map((o) => [o.id, { id: o.id, amount: o.payment_status === "prepaid" ? 0 : o.price, since: o.updated_at ?? o.created_at }]),
    );
}

const run = (orders: Order[], road: ReadonlyMap<string, RoadParcel> = roadOf(orders)) =>
    renderHook(() => useCashPosition(orders, road)).result.current;

describe("useCashPosition", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });
    afterEach(() => vi.useRealTimers());

    it("buckets in-transit orders by days since the status last changed", () => {
        const result = run([
            order({ id: "d3", updated_at: ago(3) }),
            order({ id: "d4", updated_at: ago(4) }),
            order({ id: "d7", updated_at: ago(7) }),
            order({ id: "d8", updated_at: ago(8) }),
            order({ id: "d14", updated_at: ago(14) }),
            order({ id: "d15", updated_at: ago(15) }),
        ]);
        const count = Object.fromEntries(result.aging.map((b) => [b.id, b.count]));
        expect(count).toEqual({ fresh: 1, aging: 2, stale: 2, stuck: 1 });
        expect(result.inTransitCount).toBe(6);
        expect(result.cashInTransit).toBe(60000);
    });

    it("lists only stale and stuck orders, oldest first, and counts only 15+ days as cash at risk", () => {
        const result = run([
            order({ id: "d8", price: 1000, updated_at: ago(8) }),
            order({ id: "d20", price: 5000, updated_at: ago(20) }),
            order({ id: "d2", price: 9000, updated_at: ago(2) }),
        ]);
        expect(result.stuckOrders.map((o) => o.id)).toEqual(["d20", "d8"]);
        expect(result.oldestStuckDays).toBe(20);
        expect(result.cashAtRisk).toBe(5000);
        expect(result.stuckCount).toBe(1);
    });

    it("never counts a test order as cash on the road or at risk", () => {
        const result = run([
            order({ id: "real", price: 4000, updated_at: ago(20) }),
            order({ id: "test", price: 9000, updated_at: ago(20), is_test: true }),
            order({ id: "test-confirmed", status: "confirmed", price: 9000, is_test: true }),
        ]);
        expect(result.cashInTransit).toBe(4000);
        expect(result.cashAtRisk).toBe(4000);
        expect(result.cashConfirmed).toBe(0);
    });

    it("collects delivered and completed alike, and holds confirmed back as not shipped", () => {
        const result = run([
            order({ id: "a", status: "delivered", price: 4000, delivered_at: ago(2) }),
            order({ id: "b", status: "completed", price: 6000, delivered_at: ago(3) }),
            order({ id: "c", status: "confirmed", price: 7000 }),
        ]);
        expect(result.cashCollected).toBe(10000);
        expect(result.cashConfirmed).toBe(7000);
        expect(result.confirmedCount).toBe(1);
    });

    it("projects in-transit cash at the historical delivery rate (delivered / delivered + rejected + no response)", () => {
        const result = run([
            order({ id: "d1", status: "delivered", price: 10000, delivered_at: ago(2) }),
            order({ id: "d2", status: "completed", price: 10000, delivered_at: ago(2) }),
            order({ id: "d3", status: "completed", price: 10000, delivered_at: ago(2) }),
            order({ id: "r", status: "rejected", price: 10000 }),
            order({ id: "t", status: "in_transit", price: 8000, updated_at: ago(1) }),
        ]);
        expect(result.historicalDeliveryRate).toBe(75);
        expect(result.netProjection).toBe(30000 + 8000 * 0.75);
    });

    it("leaves refund and return rows out of every figure: they are money going back, not sales in flight", () => {
        const result = run([
            order({ id: "sale", status: "in_transit", price: 10000, updated_at: ago(1) }),
            order({ id: "ret-transit", status: "in_transit", is_return: true, price: -44750, updated_at: ago(20) }),
            order({ id: "ret-rejected", status: "rejected", is_return: true, price: 36750 }),
            order({ id: "ret-confirmed", status: "confirmed", is_return: true, price: -1000 }),
        ]);
        expect(result.cashInTransit).toBe(10000);
        expect(result.inTransitCount).toBe(1);
        expect(result.stuckOrders).toEqual([]);
        expect(result.cashConfirmed).toBe(0);
        expect(result.confirmedCount).toBe(0);
        // The rejected return must not read as a failed delivery.
        expect(result.historicalDeliveryRate).toBe(0);
        expect(result.byGovernorate).toEqual([]);
    });

    it("files daily cash on the Baghdad day it landed and spans the last 30 days", () => {
        // 00:30 Baghdad on 30 Oct is 21:30 UTC on 29 Oct.
        const result = run([order({ id: "late", status: "completed", price: 5000, delivered_at: "2026-10-29T21:30:00.000Z" })]);
        expect(result.cashSeries).toHaveLength(30);
        expect(result.cashSeries.at(-1)?.date).toBe("2026-10-31");
        const day = result.cashSeries.find((s) => s.date === "2026-10-30");
        expect(day?.collected).toBe(5000);
        expect(result.cashSeries.find((s) => s.date === "2026-10-29")?.collected).toBe(0);
    });

    it("ages a parcel from when the road says it went out, not from a later edit", () => {
        // Edited yesterday (updated_at), but it entered transit 20 days ago.
        const edited = order({ id: "e", updated_at: ago(1) });
        const plain = order({ id: "p", updated_at: ago(2) });
        const road = new Map<string, RoadParcel>([
            ["e", { id: "e", amount: 10000, since: ago(20) }],
            ["p", { id: "p", amount: 10000, since: ago(2) }],
        ]);
        const result = run([edited, plain], road);
        expect(result.stuckOrders.map((o) => [o.id, o.days_in_transit, o.shipped_at])).toEqual([["e", 20, ago(20)]]);
        expect(result.aging.find((b) => b.id === "fresh")?.count).toBe(1);
    });

    it("counts only the parcels on the road: one Prime delivered or is bringing back, or a courier paid, is not cash on the road (E-01)", () => {
        // The audit's worked example: 3 parcels out at 40,000, one Prime delivered
        // (50,000), one Prime is bringing back (30,000, out 20 days), and two
        // «confirmed» orders from August that never shipped (25,000 each).
        const orders = [
            order({ id: "a", price: 40000, updated_at: ago(1) }),
            order({ id: "b", price: 40000, updated_at: ago(2) }),
            order({ id: "c", price: 40000, updated_at: ago(3) }),
            order({ id: "prime-delivered", price: 50000, updated_at: ago(1) }),
            order({ id: "prime-returning", price: 30000, updated_at: ago(20) }),
        ];
        const road = new Map<string, RoadParcel>(
            ["a", "b", "c"].map((id, i) => [id, { id, amount: 40000, since: ago(i + 1) }]),
        );
        const result = run(orders, road);
        expect(result.cashInTransit).toBe(120000);
        expect(result.inTransitCount).toBe(3);
        // The parcel coming back is not money at risk, nor stuck.
        expect(result.cashAtRisk).toBe(0);
        expect(result.stuckOrders).toEqual([]);
        expect(result.netProjection).toBe(0);
    });

    it("counts a prepaid parcel on the road with nothing left to collect (E-10)", () => {
        const orders = [
            order({ id: "cod", price: 40000, payment_status: "cod", updated_at: ago(20) }),
            order({ id: "prepaid", price: 60000, payment_status: "prepaid", updated_at: ago(20) }),
        ];
        const result = run(orders, new Map<string, RoadParcel>([
            ["cod", { id: "cod", amount: 40000, since: ago(20) }],
            ["prepaid", { id: "prepaid", amount: 0, since: ago(20) }],
        ]));
        expect(result.inTransitCount).toBe(2);
        expect(result.cashInTransit).toBe(40000);
        expect(result.cashAtRisk).toBe(40000);
        expect(result.stuckCount).toBe(2);
        expect(result.stuckOrders.find((o) => o.id === "prepaid")?.price).toBe(0);
    });

    it("holds back nothing to collect on a confirmed order the customer already paid (E-10)", () => {
        const result = run([
            order({ id: "cod", status: "confirmed", price: 7000, payment_status: "cod" }),
            order({ id: "prepaid", status: "confirmed", price: 9000, payment_status: "prepaid" }),
            order({ id: "paid", status: "confirmed", price: 9000, payment_status: "paid" }),
        ]);
        expect(result.cashConfirmed).toBe(7000);
        expect(result.confirmedCount).toBe(3);
    });

    it("counts only cash that landed inside the window when one is given", () => {
        const orders = [
            order({ id: "in", status: "delivered", price: 4000, delivered_at: "2026-10-20T09:00:00.000Z" }),
            order({ id: "before", status: "delivered", price: 6000, delivered_at: "2026-09-10T09:00:00.000Z" }),
        ];
        const window = { start: new Date("2026-09-30T21:00:00.000Z"), end: new Date("2026-10-31T20:59:59.999Z") };
        const road = new Map<string, RoadParcel>();
        expect(renderHook(() => useCashPosition(orders, road)).result.current.cashCollected).toBe(10000);
        const scoped = renderHook(() => useCashPosition(orders, road, window)).result.current;
        expect(scoped.cashCollected).toBe(4000);
        // The live in-transit position never depends on the window.
        expect(scoped.cashInTransit).toBe(0);
    });

    it("counts a confirmed order 40 days old under a 7-day period: the wait to ship is the shop's, not the period's (#1653)", () => {
        // The 7-day period read holds only this week's orders.
        const period = [order({ id: "recent", status: "confirmed", price: 7000, created_at: ago(2) })];
        // The whole-shop read (useOnTheRoadOrders) holds every confirmed order.
        const shop = [period[0], order({ id: "old", status: "confirmed", price: 25000, created_at: ago(40) })];
        const window = { start: new Date(NOW.getTime() - 7 * DAY), end: NOW };
        const result = renderHook(() => useCashPosition(withOnTheRoad(period, shop), new Map(), window)).result.current;
        expect(result.cashConfirmed).toBe(32000);
        expect(result.confirmedCount).toBe(2);
    });
});
