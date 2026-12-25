import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { CreateOrderInput, CreateOrderResult, Order } from "@/types/order";
import { respond, resetRecording, queriesOn } from "@/lib/__fixtures__/recording-supabase";

/*
 * F-040: the database refuses a browser write to orders.order_id. The order
 * details "edit ID" control saves through updateOrder, so a changed number
 * must go to the renameOrderNumberAction server action, and no browser
 * UPDATE may carry order_id.
 */

const TENANT = "22222222-2222-4222-8222-222222222222";
const H = vi.hoisted(() => ({ rename: vi.fn(), create: vi.fn(), logCreate: vi.fn() }));

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({
        user: { id: "u1" },
        profile: { display_name: "Staff" },
        session: { access_token: "t" },
        clientReady: true,
        role: "admin",
        tenantId: "22222222-2222-4222-8222-222222222222",
    }),
}));
vi.mock("@/app/actions/orders", () => ({
    createOrderAction: H.create,
    splitOrderAction: vi.fn(),
    unsplitOrderAction: vi.fn(),
    renameOrderNumberAction: H.rename,
}));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log: vi.fn(), logOrderCreate: H.logCreate } }));
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

import { useOrderCrud } from "./use-order-crud";
import { orderKeys } from "./use-orders-query";

const order = {
    id: "o1",
    tenant_id: TENANT,
    order_id: "7309",
    phone: "07701234567",
    status: "new",
    version: 2,
    items: [],
} as unknown as Order;

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(orderKeys.lists(), [order]);
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useOrderCrud({ orders: [order] }), { wrapper });
    return { result, client };
}

function orderUpdates(): Record<string, unknown>[] {
    return queriesOn("orders").flatMap((q) =>
        q.ops.filter((o) => o.op === "update").map((o) => o.args[0] as Record<string, unknown>));
}

beforeEach(() => {
    resetRecording();
    H.rename.mockReset();
    H.create.mockReset();
    H.logCreate.mockReset();
});

describe("useOrderCrud order number", () => {
    it("sends a changed number to the server action, never as a browser UPDATE", async () => {
        H.rename.mockResolvedValue({ success: true, data: { ...order, order_id: "7310", version: 3 } });
        const { result, client } = setup();

        let outcome: { success: boolean; data?: Order } | undefined;
        await act(async () => {
            outcome = await result.current.updateOrder("o1", { order_id: "7310" });
        });

        expect(outcome?.success).toBe(true);
        expect(outcome?.data?.order_id).toBe("7310");
        expect(H.rename).toHaveBeenCalledWith("o1", "7310", "t");
        expect(orderUpdates()).toEqual([]);
        expect(client.getQueryData<Order[]>(orderKeys.lists())?.[0].order_id).toBe("7310");
    });

    it("reports a refused rename and writes nothing else", async () => {
        H.rename.mockResolvedValue({ success: false, error: "This order number is already in use" });
        const { result } = setup();

        let outcome: { success: boolean; error?: string } | undefined;
        await act(async () => {
            outcome = await result.current.updateOrder("o1", { order_id: "7310", notes: "x" });
        });

        expect(outcome).toEqual({ success: false, error: "This order number is already in use" });
        expect(orderUpdates()).toEqual([]);
    });

    it("drops an unchanged number from an ordinary update", async () => {
        respond(() => ({ data: { ...order, notes: "x" }, error: null }));
        const { result } = setup();

        await act(async () => {
            await result.current.updateOrder("o1", { order_id: "7309", notes: "x" });
        });

        expect(H.rename).not.toHaveBeenCalled();
        const updates = orderUpdates();
        expect(updates).toHaveLength(1);
        expect(updates[0]).toEqual({ notes: "x" });
    });
});

describe("useOrderCrud updateOrder on a newer row", () => {
    it("does not retry over it when the caller holds a version: the caller decides", async () => {
        respond(() => ({ data: null, error: null }));
        const { result } = setup();
        let outcome: { success: boolean; code?: string } | undefined;
        await act(async () => { outcome = await result.current.updateOrder("o1", { notes: "x" }, 2); });
        expect(outcome).toMatchObject({ success: false, code: "ORDER_CONFLICT" });
        expect(orderUpdates()).toHaveLength(1);
    });
});

describe("useOrderCrud createOrder with a used key", () => {
    const form = {
        customer_name: "Ali", phone: "07701234567", city: "بغداد", address_details: "Karrada", price: 10000,
        items: [{ product_id: "p1", name: "Shirt", price: 10000, quantity: 1 }],
        idempotency_key: "k1",
    } as unknown as CreateOrderInput;
    const saved = { ...form, id: "o9", order_id: "7400", version: 1, status: "confirmed", idempotent_replay: true };

    it("is the success of that order when the form is the same", async () => {
        H.create.mockResolvedValue({ success: true, data: saved });
        const { result } = setup();
        let outcome: CreateOrderResult | undefined;
        await act(async () => { outcome = await result.current.createOrder(form); });
        expect(outcome).toMatchObject({ success: true, alreadySaved: true, data: { id: "o9" } });
    });

    it("hands back the saved order and writes nothing when the form was changed", async () => {
        H.create.mockResolvedValue({ success: true, data: { ...saved, address_details: "Mansour" } });
        const { result } = setup();
        let outcome: CreateOrderResult | undefined;
        await act(async () => {
            outcome = await result.current.createOrder({ ...form, custom_created_at: "2026-11-10T09:00:00.000Z" });
        });
        expect(outcome).toMatchObject({ success: false, savedEarlier: { id: "o9", order_id: "7400" } });
        expect(orderUpdates()).toEqual([]);
        expect(H.logCreate).not.toHaveBeenCalled();
    });
});
