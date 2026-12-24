import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Order } from "@/types/order";

const H = vi.hoisted(() => ({ rpc: vi.fn(), lines: vi.fn() }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        rpc: H.rpc,
        from: () => ({ select: () => ({ eq: () => ({ in: H.lines }) }) }),
    },
}));

import { useBulkTakeIn } from "./use-bulk-take-in";

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const order = (id: string, over: Partial<Order> = {}) => ({ id, order_id: id, items: [], status: "in_transit", ...over }) as unknown as Order;
const by = { name: "Ali", avatar: null };

const run = async (orders: Order[]) => {
    const hook = renderHook(() => useBulkTakeIn(), { wrapper });
    let result: Awaited<ReturnType<typeof hook.result.current.run>> | undefined;
    await act(async () => { result = await hook.result.current.run(orders.map((o) => ({ order: o, reasonLabel: "رفض" })), by); });
    return result!;
};
const ids = (orders: Order[]) => orders.map((o) => o.id);

beforeEach(() => {
    H.rpc.mockReset().mockResolvedValue({ error: null });
    H.lines.mockReset().mockResolvedValue({ data: [], error: null });
});

describe("useBulkTakeIn", () => {
    it("leaves refunds and replacements alone, and still takes in a split's returned half", async () => {
        H.lines.mockResolvedValue({ data: [{ order_id: "rtn" }], error: null });
        const result = await run([order("sale"), order("rtn", { is_return: true }), order("rpl", { is_replacement: true }), order("split", { is_return: true })]);
        expect(ids(result.afterSale)).toEqual(["rtn", "rpl"]);
        expect(ids(result.done.map((d) => d.order))).toEqual(["sale", "split"]);
        expect(H.rpc.mock.calls.map(([, args]) => args._order_id)).toEqual(["sale", "split"]);
    });

    it("reads the database's own refusal as an after-sale order, not as a failure", async () => {
        H.rpc.mockResolvedValue({ error: { code: "P0001", message: "process_return: after-sale order RTN-1" } });
        const result = await run([order("sale")]);
        expect(ids(result.afterSale)).toEqual(["sale"]);
        expect(result.failed).toEqual([]);
    });

    it("touches nothing when it cannot tell a refund from a parcel", async () => {
        H.lines.mockResolvedValue({ data: null, error: new Error("offline") });
        const result = await run([order("sale"), order("rtn", { is_return: true })]);
        expect(ids(result.failed)).toEqual(["sale", "rtn"]);
        expect(H.rpc).not.toHaveBeenCalled();
    });
});
