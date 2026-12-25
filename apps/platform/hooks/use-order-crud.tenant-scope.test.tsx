import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Order } from "@/types/order";
import {
    recorded,
    respond,
    resetRecording,
    hasEq,
    queriesOn,
} from "@/lib/__fixtures__/recording-supabase";

/*
 * Two order writes/reads in the CRUD hook used to run with RLS as their only
 * scope: "mark customer verified" updated every visible order with the phone
 * (so, for a user in two tenants, both tenants' customers), and the archive
 * fetch pulled every archived row with every column and threw the result away.
 */

const TENANT = "22222222-2222-4222-8222-222222222222";
const H = vi.hoisted(() => ({
    tenantId: "22222222-2222-4222-8222-222222222222" as string | null,
    checkOrderIdExists: vi.fn(),
    createOrder: vi.fn(),
}));

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({
        user: { id: "u1" },
        profile: { display_name: "Staff" },
        session: { access_token: "t" },
        clientReady: true,
        tenantId: H.tenantId,
    }),
}));
vi.mock("@/app/actions/orders", () => ({
    createOrderAction: H.createOrder,
    splitOrderAction: vi.fn(),
    unsplitOrderAction: vi.fn(),
    checkOrderIdExists: H.checkOrderIdExists,
}));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log: vi.fn(), logOrderCreate: vi.fn() } }));
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

import { useOrderCrud } from "./use-order-crud";
import { orderKeys } from "./use-orders-query";

const order = {
    id: "o1",
    tenant_id: TENANT,
    order_id: "7309",
    phone: "07701234567",
    status: "new",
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

beforeEach(() => {
    resetRecording();
    H.tenantId = TENANT;
    H.checkOrderIdExists.mockReset();
});

describe("useOrderCrud tenant scope", () => {
    it("markAsVerifiedCustomer updates only the active tenant's orders for the phone", async () => {
        respond(() => ({ data: [{ id: "o1" }], error: null }));
        const { result } = setup();

        let outcome: { success: boolean } | undefined;
        await act(async () => {
            outcome = await result.current.markAsVerifiedCustomer("o1");
        });

        expect(outcome?.success).toBe(true);
        const [update] = queriesOn("orders");
        expect(update.ops[0]).toEqual({ op: "update", args: [{ is_verified_customer: true }] });
        expect(hasEq(update, "tenant_id", TENANT)).toBe(true);
        expect(hasEq(update, "phone", order.phone)).toBe(true);
    });

    it("markAsVerifiedCustomer writes nothing without a tenant", async () => {
        H.tenantId = null;
        const { result } = setup();

        let outcome: { success: boolean } | undefined;
        await act(async () => {
            outcome = await result.current.markAsVerifiedCustomer("o1");
        });

        expect(outcome?.success).toBe(false);
        expect(queriesOn("orders")).toEqual([]);
    });

    it("fetchArchivedOrders reads the tenant's archive through the repository into the archive cache", async () => {
        const archivedRow = { id: "a1", tenant_id: TENANT, phone: "07700000000", is_archived: true, items: [] };
        respond((q) => {
            if (q.target === "customer_trust") return { data: [], error: null };
            return { data: [archivedRow], error: null };
        });
        const { result, client } = setup();

        let outcome: { success: boolean; count?: number } | undefined;
        await act(async () => {
            outcome = await result.current.fetchArchivedOrders();
        });

        expect(outcome).toMatchObject({ success: true, count: 1 });
        const reads = recorded.filter((q) => q.target === "orders");
        expect(reads.length).toBeGreaterThan(0);
        for (const q of reads) {
            expect(hasEq(q, "tenant_id", TENANT)).toBe(true);
            expect(hasEq(q, "is_archived", true)).toBe(true);
            // LIST_COLUMNS, never `*`: the table does not mask margin columns.
            expect(q.ops.find((o) => o.op === "select")?.args[0]).not.toBe("*");
        }
        expect(client.getQueryData<Order[]>(orderKeys.archived())?.map((o) => o.id)).toEqual(["a1"]);
    });

    it("checkOrderIdExists asks the server, which sees every store's numbers", async () => {
        // Order numbers are unique across tenants; the browser under RLS sees
        // only its own store, so a number another store took looked free.
        H.checkOrderIdExists.mockResolvedValue(true);
        const { result } = setup();

        let taken: boolean | undefined;
        await act(async () => {
            taken = await result.current.checkOrderIdExists("7309", "o1");
        });

        expect(taken).toBe(true);
        expect(H.checkOrderIdExists).toHaveBeenCalledWith("7309", "o1", "t");
        expect(queriesOn("orders")).toEqual([]);
    });

    it("checkOrderIdExists rejects when the server cannot check, never answering free", async () => {
        H.checkOrderIdExists.mockRejectedValue(new Error("Unauthorized"));
        const { result } = setup();

        await expect(result.current.checkOrderIdExists("7309")).rejects.toThrow("Unauthorized");
    });
});

describe("useOrderCrud cloneOrder", () => {
    const original = {
        ...order, customer_name: "Zahraa", city: "بغداد", address_details: "Karrada", price: 36_000, discount_amount: 4_000, delivery_fee: 5_000, payment_status: "prepaid",
        items: [{ product_id: "p1", name: "Serum", quantity: 1, price: 40_000 }],
    } as unknown as Order;

    /** What the copy is saved with, when the original took `taken` of sorry credit and `waiting` is on the number now. */
    async function copyOf(was: Order, { taken = 0, waiting = 0 } = {}) {
        respond((q) => {
            if (q.target === "customer_credit_uses") return { data: taken > 0 ? [{ amount_iqd: taken }] : [], error: null };
            if (q.target === "customer_credit_card") return { data: { left_iqd: waiting, days: 60, can_give: true, room_iqd: null, credits: [] }, error: null };
            return { data: [], error: null };
        });
        H.createOrder.mockReset();
        H.createOrder.mockResolvedValue({ success: true, data: { ...was, id: "o2" } });
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        client.setQueryData(orderKeys.lists(), [was]);
        const { result } = renderHook(() => useOrderCrud({ orders: [was] }), {
            wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
        });
        await act(async () => { await result.current.cloneOrder("o1"); });
        expect(H.createOrder).toHaveBeenCalledTimes(1);
        return H.createOrder.mock.calls[0][0] as Record<string, unknown>;
    }

    it("copies the discount and delivery, and leaves the copy unpaid (audit OR-7)", async () => {
        const copy = await copyOf(original);
        expect(copy).toMatchObject({ price: 36_000, discount_amount: 4_000, delivery_fee: 5_000, payment_status: "cod" });
        expect(copy.credit_iqd).toBeUndefined();
        expect(hasEq(queriesOn("customer_credit_uses")[0], "tenant_id", TENANT)).toBe(true);
    });

    it("does not give the original's sorry credit a second time", async () => {
        expect(await copyOf(original, { taken: 3_000 })).toMatchObject({ price: 39_000, discount_amount: 1_000 });
    });

    it("takes the credit that waits on the number now", async () => {
        // The original was cancelled: its 3,000 waits again.
        expect(await copyOf(original, { taken: 3_000, waiting: 3_000 })).toMatchObject({ price: 36_000, discount_amount: 4_000, credit_iqd: 3_000 });
        expect(await copyOf(original, { waiting: 50_000 })).toMatchObject({ price: 0, discount_amount: 40_000, credit_iqd: 36_000 });
    });

    it("sells a refund's lines as a plain sale", async () => {
        const refund = { ...original, is_return: true, price: -36_000 } as Order;
        expect(await copyOf(refund, { waiting: 5_000 })).toMatchObject({ price: 35_000, discount_amount: 5_000, credit_iqd: 5_000, is_return: false });
    });
});
