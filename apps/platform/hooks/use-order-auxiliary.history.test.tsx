// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";
import type { Order } from "@/types/order";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { id: "u1" }, profile: null, tenantId: "tenant-1", session: { access_token: "t" }, clientReady: true }),
}));
vi.mock("@/hooks/orders-list-coverage", () => ({ useOrdersListSettledOnce: () => false }));
vi.mock("@/hooks/use-customer-order-counts", () => ({ useCustomerOrderCounts: () => undefined }));

import { useOrderAuxiliary } from "./use-order-auxiliary";

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

function order(id: string, overrides: Partial<Order>): Order {
    return {
        id,
        order_id: id,
        customer_name: "x",
        phone: "07700000002",
        items: [{ name: "Bag", quantity: 1, price: 1 }],
        price: 35000,
        status: "new",
        priority: "normal",
        payment_status: "cod",
        city: "Baghdad",
        created_at: "2026-11-29T07:00:00.000Z",
        is_return: false,
        is_replacement: false,
        is_archived: false,
        ...overrides,
    } as Order;
}

beforeEach(() => {
    resetRecording();
    respond(() => ({ data: [], error: null }));
});

describe("getCustomerHistory keeps test orders apart from real ones", () => {
    // New-merchant test, 29 Nov: a real cancelled order showed «طلب سابق #TEST-…»
    // and the practice cards showed a real order, all on 0770 000 0002.
    const real = order("1261129002", { status: "cancelled", created_at: "2026-11-29T07:05:00.000Z" });
    const olderReal = order("1261129001", { created_at: "2026-11-28T07:05:00.000Z" });
    const practice = order("TEST-B9A57-2", { is_test: true, guide_practice: true, created_at: "2026-11-29T07:10:00.000Z" });
    const storeTest = order("4261129005", { is_test: true, source: "storefront", created_at: "2026-11-29T07:08:00.000Z" });

    it("a real order's history holds only real orders", () => {
        const { result } = renderHook(() => useOrderAuxiliary({ orders: [real, olderReal, practice, storeTest], archivedOrders: [], searchOrders: null }), { wrapper });
        expect(result.current.getCustomerHistory(real).map((o) => o.id)).toEqual([real.id, olderReal.id]);
    });

    it("a test order's history holds only test orders", () => {
        const { result } = renderHook(() => useOrderAuxiliary({ orders: [real, olderReal, practice, storeTest], archivedOrders: [], searchOrders: null }), { wrapper });
        expect(result.current.getCustomerHistory(practice).map((o) => o.id)).toEqual([practice.id, storeTest.id]);
    });
});
