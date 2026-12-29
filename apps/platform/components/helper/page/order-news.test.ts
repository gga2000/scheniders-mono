import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Order, OrderStatus } from "@/types/order";
import { OrderNews } from "./order-news";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOW - minutes * MINUTE).toISOString();
const order = (id: string, status: OrderStatus, more: Partial<Order> = {}) => ({ id, status, order_id: id, created_at: ago(90), is_return: false, ...more }) as Order;

/** The merchant has just pressed something, on the page with all its orders. */
const PRESSED = { now: NOW, sincePress: 500, isList: true };
const NOBODY = { now: NOW, sincePress: Infinity, isList: true };
/** One order goes from one status to another. */
const told = (before: OrderStatus, after: OrderStatus, how = PRESSED, more: Partial<Order> = {}) =>
    new OrderNews([order("a", before), order("waits", "new")], NOW).hears([order("a", after, more), order("waits", "new")], how).map(({ what }) => what);

beforeEach(() => void vi.useFakeTimers({ now: NOW }));
afterEach(() => void vi.useRealTimers());

describe("what Bimo hears about the orders", () => {
    it("is nothing while nothing changes", () => {
        const orders = [order("a", "new"), order("b", "completed")];
        expect(new OrderNews(orders, NOW).hears(orders, PRESSED)).toEqual([]);
    });

    it("is every step of an order the merchant takes", () => {
        expect(told("new", "confirmed")).toEqual(["confirmed"]);
        expect(told("contacted", "confirmed")).toEqual(["confirmed"]);
        expect(told("new", "no_response")).toEqual(["unanswered"]);
        expect(told("confirmed", "in_transit")).toEqual(["sent"]);
        expect(told("in_transit", "completed")).toEqual(["paid"]);
        expect(told("in_transit", "rejected")).toEqual(["lost"]);
        expect(told("new", "cancelled")).toEqual(["lost"]);
    });

    it("is not what somebody else confirms, but it is their money and their loss too", () => {
        expect(told("new", "confirmed", NOBODY)).toEqual([]);
        expect(told("new", "no_response", NOBODY)).toEqual([]);
        expect(told("confirmed", "in_transit", NOBODY)).toEqual([]);
        expect(told("in_transit", "completed", NOBODY)).toEqual(["paid"]);
        expect(told("in_transit", "rejected", NOBODY)).toEqual(["lost"]);
    });

    it("waits for the courier's answer", () => {
        expect(told("confirmed", "in_transit", { ...PRESSED, sincePress: 20_000 })).toEqual(["sent"]);
        expect(told("new", "confirmed", { ...PRESSED, sincePress: 20_000 })).toEqual([]);
    });

    it("does not take a step back for good news", () => {
        expect(told("completed", "in_transit")).toEqual([]);
        expect(told("in_transit", "confirmed")).toEqual([]);
        expect(told("cancelled", "confirmed")).toEqual([]);
        expect(told("cancelled", "rejected")).toEqual([]);
    });

    it("counts money only when it is the shop's", () => {
        expect(told("in_transit", "delivered")).toEqual([]);
        expect(told("in_transit", "completed", PRESSED, { is_test: true })).toEqual([]);
        expect(told("in_transit", "completed", PRESSED, { is_return: true })).toEqual([]);
        expect(told("in_transit", "completed", PRESSED, { is_replacement: true })).toEqual([]);
    });

    it("is an order that comes in, on its own card", () => {
        const news = new OrderNews([order("a", "confirmed")], NOW);
        const comes = [order("b", "new", { created_at: ago(-2) }), order("a", "confirmed")];
        expect(news.hears(comes, NOBODY)).toEqual([{ what: "new", ledge: "b", count: 1 }]);
        expect(news.hears(comes, NOBODY)).toEqual([]);
    });

    it("is not an older order that another date in the filter brings", () => {
        const news = new OrderNews([order("a", "new")], NOW);
        expect(news.hears([order("old", "new", { created_at: ago(60 * 30) }), order("done", "completed")], PRESSED)).toEqual([]);
        // But he knows it from now on.
        expect(news.hears([order("old", "confirmed", { created_at: ago(60 * 30) })], PRESSED)).toEqual([{ what: "confirmed", ledge: "old", count: 1 }]);
    });

    it("is one thing when many orders change at once", () => {
        const all = (status: OrderStatus) => ["a", "b", "c"].map((id) => order(id, status));
        expect(new OrderNews(all("confirmed"), NOW).hears(all("in_transit"), PRESSED)).toEqual([{ what: "sent", ledge: "a", count: 3 }]);
    });

    it("is sad only once in a minute", () => {
        const news = new OrderNews([order("a", "new"), order("b", "new"), order("c", "new")], NOW);
        const lost = (id: string, later: number) => news.hears([order(id, "cancelled")], { ...PRESSED, now: NOW + later, isList: false }).length;
        expect([lost("a", 0), lost("b", 20_000), lost("c", 61_000)]).toEqual([1, 0, 1]);
    });

    it("is a dance when the merchant is through with the new ones", () => {
        const statuses: Record<string, OrderStatus> = { a: "new", b: "new", c: "new", d: "delivered" };
        const list = () => Object.entries(statuses).map(([id, status]) => order(id, status));
        const news = new OrderNews(list(), NOW);
        const confirms = (id: string, now = NOW) => {
            statuses[id] = "confirmed";
            return news.hears(list(), { ...PRESSED, now }).map(({ what }) => what);
        };
        expect([confirms("a"), confirms("b"), confirms("c")]).toEqual([["confirmed"], ["confirmed"], ["confirmed", "cleared"]]);
        // Three more a little later are no second dance.
        for (const id of ["e", "f", "g"]) statuses[id] = "new";
        news.hears(list(), NOBODY);
        expect([confirms("e", NOW + MINUTE), confirms("f", NOW + MINUTE), confirms("g", NOW + MINUTE)].flat()).not.toContain("cleared");
    });

    it("is no dance for one order, nor for another date without new ones", () => {
        const news = new OrderNews([order("a", "new")], NOW);
        expect(news.hears([order("a", "confirmed")], PRESSED).map(({ what }) => what)).toEqual(["confirmed"]);
        expect(new OrderNews([order("a", "new"), order("b", "new"), order("c", "new")], NOW).hears([order("d", "completed")], PRESSED)).toEqual([]);
    });
});

describe("the order that waits too long", () => {
    const waits = order("waits", "new", { created_at: ago(180) });
    const late = (orders: Order[], shown = orders.map(({ id }) => id)) => new OrderNews(orders, NOW).late(orders, shown, NOW);

    it("is one the merchant sees and nobody has touched", () => {
        expect(late([order("fresh", "new", { created_at: ago(30) }), waits])).toEqual({ what: "late", ledge: "waits" });
        expect(late([waits], [])).toBeNull();
        expect(late([order("done", "confirmed", { created_at: ago(180) })])).toBeNull();
    });

    it("is not one that is parked for a later day, nor one from last week", () => {
        expect(late([{ ...waits, scheduled_date: "2026-12-28" }])).toBeNull();
        expect(late([{ ...waits, created_at: ago(60 * 24 * 7) }])).toBeNull();
    });

    it("is told once, and never two in a row", () => {
        const orders = [waits, order("too", "new", { created_at: ago(200) })];
        const news = new OrderNews(orders, NOW);
        const told = (minutes: number) => news.late(orders, ["waits", "too"], NOW + minutes * MINUTE)?.ledge;
        expect([told(0), told(1), told(6), told(12)]).toEqual(["waits", undefined, "too", undefined]);
    });
});
