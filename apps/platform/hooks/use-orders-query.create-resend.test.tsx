import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { CreateOrderInput } from "@/types/order";

/*
 * A new order whose answer was lost may already be in the database. Every try
 * carries the same key, which is what makes the server answer the resend with
 * the first order instead of making a second one.
 */

const H = vi.hoisted(() => ({ kept: [] as unknown[], released: 0, create: vi.fn() }));
vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/app/actions/orders", () => ({ createOrderAction: H.create }));
vi.mock("@/lib/authed-fetch", () => ({ freshAccessToken: async () => "token" }));
// The real one starts Sentry, whose repeating timer never ends under fake time.
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));
vi.mock("@/lib/outbox", () => ({ keepChange: (change: unknown) => { H.kept.push(change); return () => { H.released += 1; }; } }));
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

import { useCreateOrderMutation } from "./use-orders-query";

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const input = { customer_name: "زبون", phone: "07701234567", items: [], idempotency_key: "form-key" } as unknown as CreateOrderInput & { idempotency_key: string };

async function create(over: Partial<CreateOrderInput> = {}) {
    const { result } = renderHook(() => useCreateOrderMutation(), { wrapper });
    let settled: PromiseSettledResult<unknown>[] = [];
    await act(async () => {
        const saving = Promise.allSettled([result.current.mutateAsync({ ...input, ...over })]);
        await vi.runAllTimersAsync();
        settled = await saving;
    });
    return settled[0];
}

beforeEach(() => {
    vi.useFakeTimers();
    H.create.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("creating an order on a weak line", () => {
    it("sends the same order again, under one key, until it is answered", async () => {
        H.create
            .mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockResolvedValue({ success: true, data: { id: "o1", order_id: "1" } });
        expect(await create()).toMatchObject({ status: "fulfilled", value: { id: "o1" } });
        const keys = H.create.mock.calls.map(([order]) => (order as CreateOrderInput).idempotency_key);
        expect(keys).toEqual(["form-key", "form-key", "form-key"]);
    });

    it("is kept on the device, its date included, until it is answered", async () => {
        H.kept = [];
        H.released = 0;
        H.create.mockImplementation(async (order: object) => {
            expect(H.released).toBe(0);
            expect(order).not.toHaveProperty("custom_created_at");
            return { success: true, data: { id: "o1", order_id: "1" } };
        });
        expect(await create({ custom_created_at: "2026-12-20" })).toMatchObject({ status: "fulfilled" });
        expect(H.kept).toEqual([{ kind: "orderCreate", order: { ...input, custom_created_at: "2026-12-20" } }]);
        expect(H.released).toBe(1);
    });

    it("does not repeat an order the server refused", async () => {
        H.create.mockResolvedValue({ success: false, error: "Order limit reached" });
        expect(await create()).toMatchObject({ status: "rejected", reason: { message: "Order limit reached" } });
        expect(H.create).toHaveBeenCalledTimes(1);
    });
});
