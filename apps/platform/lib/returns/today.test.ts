import { describe, expect, it } from "vitest";
import { dayTotals, todayReturns, type ReturnLedgerRow } from "./today";

const row = (order: string, reason: string, at: string): ReturnLedgerRow => ({
    order_id: order,
    reason,
    created_at: at,
    orders: { order_id: `N${order}`, customer_name: `C${order}` },
});

describe("todayReturns", () => {
    it("lists today's returns newest first with where their pieces went", () => {
        const list = todayReturns([
            row("a", "return:restock", "2026-12-19T08:00:00.100Z"),
            row("a", "return:open_box", "2026-12-19T08:00:00.300Z"),
            row("b", "return:restock", "2026-12-19T09:00:00Z"),
        ]);
        expect(list.map((r) => r.orderId)).toEqual(["b", "a"]);
        expect(list[1]).toMatchObject({ orderNumber: "Na", customerName: "Ca", dests: ["restock", "open_box"] });
    });

    it("drops a return that was undone, and keeps one taken in again after the undo", () => {
        const list = todayReturns([
            row("a", "return:restock", "2026-12-19T08:00:00Z"),
            row("a", "undo_return:return:restock", "2026-12-19T08:05:00Z"),
            row("b", "return:open_box", "2026-12-19T08:00:00Z"),
            row("b", "undo_return:return:open_box", "2026-12-19T08:05:00Z"),
            row("b", "return:restock", "2026-12-19T08:10:00Z"),
        ]);
        expect(list.map((r) => r.orderId)).toEqual(["b"]);
        expect(list[0].dests).toEqual(["restock"]);
    });

    it("ignores an undo of a return from an earlier day", () => {
        expect(todayReturns([row("a", "undo_return:return:restock", "2026-12-19T08:05:00Z")])).toEqual([]);
    });
});

describe("dayTotals", () => {
    it("counts parcels by where their pieces went", () => {
        const list = todayReturns([
            row("a", "return:restock", "2026-12-19T08:00:00Z"),
            row("a", "return:write_off", "2026-12-19T08:00:00Z"),
            row("b", "return:open_box", "2026-12-19T09:00:00Z"),
        ]);
        expect(dayTotals(list)).toEqual({ parcels: 2, restock: 1, open_box: 1, write_off: 1 });
    });
});
