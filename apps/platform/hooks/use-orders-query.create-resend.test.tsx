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

const H = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/app/actions/orders", () => ({ createOrderAction: H.create }));
vi.mock("@/lib/authed-fetch", () => ({ freshAccessToken: async () => "token" }));
// The real one starts Sentry, whose repeating timer never ends under fake time.
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

import { useCreateOrderMutation } from "./use-orders-query";

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const input = { customer_name: "زبون", phone: "07701234567", items: [] } as unknown as CreateOrderInput;

async function create() {
    const { result } = renderHook(() => useCreateOrderMutation(), { wrapper });
    let settled: PromiseSettledResult<unknown>[] = [];
    await act(async () => {
        const saving = Promise.allSettled([result.current.mutateAsync(input)]);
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
        expect(keys).toHaveLength(3);
        expect(keys[0]).toBeTruthy();
        expect(new Set(keys).size).toBe(1);
    });

    it("does not repeat an order the server refused", async () => {
        H.create.mockResolvedValue({ success: false, error: "Order limit reached" });
        expect(await create()).toMatchObject({ status: "rejected", reason: { message: "Order limit reached" } });
        expect(H.create).toHaveBeenCalledTimes(1);
    });
});
