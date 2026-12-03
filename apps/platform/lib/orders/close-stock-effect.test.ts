import { describe, expect, it } from "vitest";
import type { OrderItem } from "@/types/order";
import { closeStockEffect, stockPhase } from "./close-stock-effect";

const P1 = "11111111-1111-4111-8111-111111111111";
const V1 = "22222222-2222-4222-8222-222222222222";

function item(over: Partial<OrderItem>): OrderItem {
    return { id: "line", name: "عطر", quantity: 1, price: 10000, ...over } as OrderItem;
}

describe("stockPhase mirrors public.inv_phase", () => {
    it("confirmed holds reserved stock", () => {
        expect(stockPhase("confirmed")).toBe("RESERVED");
    });
    it("in transit, delivered and completed hold fulfilled stock", () => {
        expect(stockPhase("in_transit")).toBe("FULFILLED");
        expect(stockPhase("delivered")).toBe("FULFILLED");
        expect(stockPhase("completed")).toBe("FULFILLED");
    });
    it("every other status holds nothing", () => {
        for (const s of ["new", "contacted", "no_response", "cancelled", "rejected", "pending_checkout"] as const) {
            expect(stockPhase(s)).toBe("CLOSED");
        }
    });
});

describe("closeStockEffect", () => {
    it("a new order holds no stock, so closing it moves none", () => {
        const effect = closeStockEffect({ status: "new", items: [item({ product_id: P1, quantity: 2 })], is_return: false });
        expect(effect).toEqual({ kind: "none", why: "not_held" });
    });

    it("a confirmed order frees its reserved pieces", () => {
        const effect = closeStockEffect({
            status: "confirmed",
            items: [item({ product_id: P1, quantity: 2 }), item({ variant_id: V1, quantity: 1 })],
            is_return: false,
        });
        expect(effect).toEqual({ kind: "release", pieces: 3 });
    });

    it("an order with the courier puts its pieces back on the shelf", () => {
        const effect = closeStockEffect({ status: "in_transit", items: [item({ product_id: P1, quantity: 1 })], is_return: false });
        expect(effect).toEqual({ kind: "restock", pieces: 1 });
    });

    it("counts only lines linked to a product, as inv_apply does", () => {
        const effect = closeStockEffect({
            status: "confirmed",
            items: [
                item({ product_id: P1, quantity: 1 }),
                item({ product_id: "custom-line", quantity: 5 }),
                item({ quantity: 4 }),
                item({ product_id: P1, quantity: 0 }),
            ],
            is_return: false,
        });
        expect(effect).toEqual({ kind: "release", pieces: 1 });
    });

    it("says nothing is linked when no line is a stocked product", () => {
        const effect = closeStockEffect({ status: "confirmed", items: [item({ quantity: 2 })], is_return: false });
        expect(effect).toEqual({ kind: "none", why: "not_linked" });
    });

    it("refund orders and guide practice orders never move stock", () => {
        const items = [item({ product_id: P1, quantity: 1 })];
        expect(closeStockEffect({ status: "confirmed", items, is_return: true })).toEqual({ kind: "none", why: "not_held" });
        expect(closeStockEffect({ status: "confirmed", items, is_return: false, guide_practice: true })).toEqual({
            kind: "none",
            why: "not_held",
        });
    });
});
