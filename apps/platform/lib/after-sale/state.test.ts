import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeDb } from "@/lib/mcp/__fixtures__/fake-db";
import type { Order } from "@/types/order";
import { loadAfterSaleState } from "./state";

const T = "tenant-a";
const line = (name: string, price: number, quantity = 1) => ({ name, price, quantity, product_id: name });
const row = (order_id: string, original_order_id: string, amount: number, qty = 1) =>
    ({ tenant_id: T, order_id, original_order_id, direction: "back", original_line_index: 0, qty, amount });
const order = (id: string, price: number, extra: Record<string, unknown> = {}) =>
    ({ id, tenant_id: T, status: "delivered", items: [line(id, Math.max(price, 0))], price, is_return: false, is_replacement: false, original_order_id: null, deleted_at: null, ...extra });
const swapOf = (first: string, extra: Record<string, unknown> = {}) => ({ is_replacement: true, original_order_id: first, ...extra });

const load = (db: SupabaseClient, o: unknown) => loadAfterSaleState(db, T, o as Order);

describe("loadAfterSaleState for a swapped piece", () => {
    const sale = order("sale", 25000);
    // 25,000 swapped for a 30,000 one: 5,000 paid at the door.
    const swap = order("swap", 5000, swapOf("sale", { items: [line("new", 30000)] }));
    const tables = (more: Record<string, Record<string, unknown>[]> = {}) => ({
        orders: [sale, swap, ...(more.orders ?? [])],
        after_sale_items: [row("swap", "sale", 25000), ...(more.after_sale_items ?? [])],
        order_split_log: more.order_split_log ?? [],
        tenants: [{ id: T, settings: { after_sale: { default_fee_kept: 5000 } } }],
    });

    it("counts the first price and the difference as paid", async () => {
        const state = await load(fakeDb(tables()).db, swap);
        expect(state).toMatchObject({ paidTotal: 30000, swap: { first: 25000, difference: 5000 }, blocked: null, hasOpenRefund: false });
        expect(state.lines).toEqual([expect.objectContaining({ paid: 30000, remainingQuantity: 1 })]);
    });

    it("keeps the swap's refund apart from the first sale", async () => {
        const db = fakeDb(tables({
            orders: [order("refund", -30000, { is_return: true, original_order_id: "sale", status: "return_pending" })],
            after_sale_items: [row("refund", "swap", 30000)],
        })).db;
        const onSwap = await load(db, swap);
        expect(onSwap.hasOpenRefund).toBe(true);
        expect(onSwap.lines[0].remainingQuantity).toBe(0);
        const onSale = await load(db, sale);
        expect(onSale.hasOpenRefund).toBe(false);
        // Taken back once, by the swap.
        expect(onSale.lines[0]).toMatchObject({ refundedQuantity: 1, refundedAmount: 25000, remainingQuantity: 0 });
    });

    it("carries the money through a second swap", async () => {
        const second = order("second", -20000, swapOf("sale", { items: [line("cheap", 10000)] }));
        const state = await load(fakeDb(tables({ orders: [second], after_sale_items: [row("second", "swap", 30000)] })).db, second);
        expect(state).toMatchObject({ paidTotal: 10000, swap: { first: 30000, difference: -20000 } });
    });

    it("blocks a swap with no lines, and one that was split", async () => {
        const old = { ...tables(), after_sale_items: [] };
        expect((await load(fakeDb(old).db, swap)).blocked).toBe("old-swap");
        const split = tables({ order_split_log: [{ id: "l", tenant_id: T, original_order_id: "swap", undone_at: null }] });
        expect((await load(fakeDb(split).db, swap)).blocked).toBe("split-swap");
    });
});
