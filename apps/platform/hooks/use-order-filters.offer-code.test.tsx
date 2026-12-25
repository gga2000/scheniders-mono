import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { Order, OrderFilters } from "@/types/order";
import { ANY_CODE, codeMarksById, type CodeMark, type CodeMarks } from "@/lib/orders/code-marks";
import { ORDER_CHIP_IDS } from "@/lib/orders/order-chips";

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: null }) }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn() } }));

import { useOrderFilters } from "./use-order-filters";

const order = (id: string, status: Order["status"]) => ({
    id, order_id: id, customer_name: "x", phone: "07700000000", items: [], price: 10000, status, priority: "normal",
    payment_status: "cod", created_at: "2026-10-12T08:00:00.000Z", is_return: false, is_archived: false,
}) as unknown as Order;
const ORDERS = [order("1", "new"), order("2", "new"), order("3", "confirmed"), order("4", "in_transit")];
const LATER = [order("5", "in_transit"), order("6", "in_transit")];
const mark = (order_id: string, partner_id: string): CodeMark => ({
    order_id, code_id: `c-${partner_id}`, code: partner_id, label: null, kind: "code", batch_id: null,
    partner_id, partner_name: partner_id, outcome: "open", own_order: false, commission: 2000,
});
const MARKS = codeMarksById([mark("1", "sara"), mark("3", "sara"), mark("4", "omar"), mark("5", "sara")]);

function run(filters: OrderFilters, codeMarks: CodeMarks | null = MARKS) {
    return renderHook(() =>
        useOrderFilters({
            orders: ORDERS, searchResults: null, filters, setFilters: vi.fn(), clearFilters: vi.fn(), codeMarks,
            inTransit: { extras: LATER, loaded: true, scope: "any" },
        }),
    ).result.current;
}

describe("useOrderFilters: code or creator", () => {
    it("the list and every status count start from the picked creator's orders", () => {
        const all = run({ status: "all", offerCode: "partner:sara" });
        expect(all.filteredOrders.map((o) => o.id).sort()).toEqual(["1", "3"]);
        for (const status of ORDER_CHIP_IDS) {
            expect({ status, n: all.statusCounts[status] }).toEqual({ status, n: run({ status, offerCode: "partner:sara" }).filteredOrders.length });
        }
        expect(all.statusCounts.in_transit).toBe(1);
    });

    it("keeps the other creators in the menu, each count the length of its list", () => {
        for (const status of ["all", "in_transit"] as const) {
            const { codeSummary } = run({ status, offerCode: "partner:sara" });
            expect(codeSummary?.partners.map((p) => p.name).sort()).toEqual(["omar", "sara"]);
            for (const p of codeSummary?.partners ?? []) expect(run({ status, offerCode: p.key }).filteredOrders).toHaveLength(p.orders);
            expect(run({ status, offerCode: ANY_CODE }).filteredOrders).toHaveLength(codeSummary?.withCode ?? -1);
        }
    });

    it("offers no menu to a shop without codes", () => {
        expect(run({ status: "all" }, codeMarksById([])).codeSummary).toBeNull();
        expect(run({ status: "all" }, null).filteredOrders).toHaveLength(ORDERS.length);
    });

    it("does not call the list complete while the picked code is still being read", () => {
        expect(run({ status: "all", offerCode: "partner:sara" }, null).countViewFacts.covered).toBe(false);
        expect(run({ status: "all", offerCode: "partner:sara" }).countViewFacts.covered).toBe(true);
    });
});
