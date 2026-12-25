import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasEq, recorded, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

/*
 * Order audit E4: Prime's label shows the first sale's number on a refund and
 * on a swap, so the returns desk opened the old sale and rejected it.
 */

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());

import { findScannedOrders } from "./find-scanned";

const TENANT = "11111111-1111-4111-8111-111111111111";
type Row = { id: string; order_id: string; status: string; is_return?: boolean; is_replacement?: boolean; original_order_id?: string; waiting?: boolean; split?: boolean };

const base = { tenant_id: TENANT, phone: "07701234567", items: [], created_at: "2026-12-20T10:00:00.000Z" };
const sale: Row = { id: "sale", order_id: "4898", status: "delivered" };
const refund: Row = { id: "refund", order_id: "RTN-4898-1", status: "return_pending", is_return: true, original_order_id: "sale", waiting: true };
const swap: Row = { id: "swap", order_id: "RPL-4898-1", status: "in_transit", is_replacement: true, original_order_id: "sale", waiting: true };

function shop(rows: Row[]) {
    respond((q) => {
        const eq = (column: string) => q.ops.find((o) => o.op === "eq" && o.args[0] === column)?.args[1];
        const ids = q.ops.find((o) => o.op === "in")?.args[1] as string[] | undefined;
        if (q.target === "after_sale_items") {
            const wantsWaiting = q.ops.some((o) => o.op === "is" && o.args[0] === "disposition");
            const lines = rows.filter((r) => ids?.includes(r.id) && (r.is_return || r.is_replacement) && !r.split && (!wantsWaiting || r.waiting));
            return { data: lines.map((r) => ({ order_id: r.id })), error: null };
        }
        if (q.target !== "orders" && q.target !== "v_orders_with_risk") return { data: null, error: null };
        if (eq("original_order_id")) return { data: rows.filter((r) => r.original_order_id === eq("original_order_id")).map((r) => ({ id: r.id })), error: null };
        if (ids) return { data: rows.filter((r) => ids.includes(r.id)).map((r) => ({ ...base, ...r })), error: null };
        const one = rows.find((r) => r.order_id === eq("order_id"));
        return { data: one ? { ...base, ...one } : null, error: null };
    });
}

const numbers = async (ref: string, options?: { exact?: boolean }) => (await findScannedOrders(TENANT, ref, options)).map((f) => f.order.order_id);

beforeEach(resetRecording);

describe("findScannedOrders", () => {
    it("opens the refund or the swap, not the sale its label is numbered after", async () => {
        shop([sale, refund]);
        expect(await numbers("4898")).toEqual(["RTN-4898-1"]);
        shop([sale, swap]);
        expect(await findScannedOrders(TENANT, "4898")).toMatchObject([{ order: { id: "swap" }, afterSaleLines: true }]);
        expect(recorded.every((q) => hasEq(q, "tenant_id", TENANT))).toBe(true);
    });

    it("keeps a refund open after its money went out, until its piece is taken in", async () => {
        shop([sale, { ...refund, status: "refund_delivered" }]);
        expect(await numbers("4898")).toEqual(["RTN-4898-1"]);
        shop([sale, { ...refund, status: "refund_delivered", waiting: false }]);
        expect(await numbers("4898")).toEqual(["4898"]);
    });

    it("answers with every order still open when the number fits more than one", async () => {
        shop([sale, refund, swap]);
        expect((await numbers("4898")).sort()).toEqual(["RPL-4898-1", "RTN-4898-1"]);
        shop([{ ...sale, status: "in_transit" }, swap]);
        expect(await numbers("4898")).toEqual(["RPL-4898-1", "4898"]);
    });

    it("opens the sale when nothing of it is open, and the half of a split stays an ordinary parcel", async () => {
        shop([sale, { ...refund, status: "cancelled" }]);
        expect(await numbers("4898")).toEqual(["4898"]);
        shop([sale, { ...refund, split: true }]);
        expect(await numbers("4898")).toEqual(["4898"]);
    });

    it("opens the very order the app names, and the one a full label names", async () => {
        shop([sale, refund, swap]);
        expect(await numbers("4898", { exact: true })).toEqual(["4898"]);
        expect(await numbers("RTN-4898-1")).toEqual(["RTN-4898-1"]);
        expect(await numbers("9999")).toEqual([]);
    });
});
