// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/lib/authed-fetch", () => ({ freshAccessToken: async () => "token" }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/report-error", () => ({ reportError }));
const log = vi.hoisted(() => vi.fn());
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log } }));
const makeReal = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/test-order", () => ({ makeTestOrderRealAction: makeReal }));

import { DISPATCH_QUEUE_KEY } from "@/hooks/use-dispatch-queue";
import { orderKeys } from "@/hooks/use-orders-query";
import { ORDERS_AGGREGATES_KEY } from "@/lib/orders/aggregates-read";
import { useMakeOrderReal } from "./use-make-order-real";

const row = (over: Partial<Order> = {}) => ({ id: "o1", order_id: "4261225001", status: "new", is_test: true, version: 3, ...over }) as Order;

function setup() {
    const queryClient = new QueryClient();
    queryClient.setQueryData(orderKeys.lists(), [row(), row({ id: "o2" })]);
    const invalidated = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useMakeOrderReal("o1"), { wrapper });
    const press = async () => {
        act(() => result.current.mutate());
        await waitFor(() => expect(result.current.isIdle || result.current.isPending).toBe(false));
    };
    const marks = () => queryClient.getQueryData<Order[]>(orderKeys.lists())?.map((o) => o.is_test);
    return { press, marks, invalidated };
}

beforeEach(() => vi.clearAllMocks());

describe("«لا، هذا طلب حقيقي»", () => {
    it("takes the mark off that order at once, and has everything that counts it read again", async () => {
        makeReal.mockResolvedValue({ success: true, order: row({ is_test: false, version: 4 }) });
        const { press, marks, invalidated } = setup();
        await press();
        expect(makeReal).toHaveBeenCalledWith("o1", "token");
        expect(marks()).toEqual([false, true]);
        expect(invalidated).toHaveBeenCalledWith({ queryKey: ORDERS_AGGREGATES_KEY });
        expect(invalidated).toHaveBeenCalledWith({ queryKey: DISPATCH_QUEUE_KEY });
        expect(toast.success).toHaveBeenCalledWith("orders.ownTest.madeReal", "orders.ownTest.madeRealBody");
        expect(log).toHaveBeenCalledWith(expect.objectContaining({ action: "order.edit", entityId: "o1" }), "t1");
    });

    it.each([
        ["refuses", () => makeReal.mockResolvedValue({ success: false })],
        ["does not answer", () => makeReal.mockRejectedValue(new Error("offline"))],
    ])("says so and leaves the order a test when the server %s", async (_what, answer) => {
        answer();
        const { press, marks } = setup();
        await press();
        expect(marks()).toEqual([true, true]);
        expect(toast.error).toHaveBeenCalledWith("orders.ownTest.failed", "orders.ownTest.failedBody");
        expect(toast.success).not.toHaveBeenCalled();
        expect(log).not.toHaveBeenCalled();
        expect(reportError).toHaveBeenCalledTimes(1);
    });
});
