// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { resetRecording, respond, hasEq } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());

import { usePracticeOrders } from "./use-merchant-guide-data";
import { orderKeys } from "@/hooks/use-orders-query";
import { DISPATCH_QUEUE_KEY } from "@/hooks/use-dispatch-queue";
import { ORDERS_LIST_MUTATION_KEY } from "@/hooks/orders-list-coverage";

// New-merchant test, 29 Nov: the confirm stop ticked about 8 s after the
// click, on the guide's own re-read. It now follows the Orders page's copy.

const practice = { id: "p1", status: "new", print_count: 0, source: "manual", version: 3 };

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
    resetRecording();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    respond((q) => ({ data: hasEq(q, "guide_practice", true) ? [practice] : [], error: null }));
});

describe("usePracticeOrders", () => {
    it("ticks on the Orders page's saved row without waiting for its own re-read", async () => {
        const { result } = renderHook(() => usePracticeOrders("tenant-1", "2026-11-29T07:00:00.000Z"), { wrapper });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data?.[0].status).toBe("new");

        // The click's optimistic status: same version, no tick yet.
        act(() => client.setQueryData(orderKeys.lists(), [{ ...practice, status: "confirmed" }]));
        expect(result.current.data?.[0].status).toBe("new");

        // The save comes back with the server's row.
        act(() => client.setQueryData(orderKeys.lists(), [{ ...practice, status: "confirmed", version: 4 }]));
        expect(result.current.data?.[0].status).toBe("confirmed");
    });

    it("takes the desk's newer print count", async () => {
        const { result } = renderHook(() => usePracticeOrders("tenant-1", "2026-11-29T07:00:00.000Z"), { wrapper });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        act(() => client.setQueryData([...DISPATCH_QUEUE_KEY, "tenant-1"], [{ ...practice, status: "confirmed", print_count: 1, version: 7 }]));
        expect(result.current.data?.[0].print_count).toBe(1);
    });
});

describe("usePracticeOrders while a confirm is being saved", () => {
    it("never ticks on the optimistic status, even over a guide read that is behind", async () => {
        let settle: (ok: boolean) => void = () => {};
        const { result } = renderHook(
            () => {
                const practiceQ = usePracticeOrders("tenant-1", "2026-11-29T07:00:00.000Z");
                const save = useMutation<void, Error, { orderId: string }>({
                    mutationKey: [...ORDERS_LIST_MUTATION_KEY, "status"],
                    mutationFn: () =>
                        new Promise<void>((resolve, reject) => {
                            settle = (ok) => (ok ? resolve() : reject(new Error("refused")));
                        }),
                    onMutate: () => client.setQueryData(orderKeys.lists(), [{ ...practice, status: "confirmed", version: 5 }]),
                    onError: () => client.setQueryData(orderKeys.lists(), [{ ...practice, status: "contacted", version: 5 }]),
                });
                return { practiceQ, save };
            },
            { wrapper },
        );
        await waitFor(() => expect(result.current.practiceQ.isSuccess).toBe(true));
        // Contacted was saved a moment ago (v5); the guide's read still holds v3.
        act(() => client.setQueryData(orderKeys.lists(), [{ ...practice, status: "contacted", version: 5 }]));
        expect(result.current.practiceQ.data?.[0].status).toBe("contacted");

        act(() => result.current.save.mutate({ orderId: "p1" }));
        await waitFor(() => expect(result.current.save.isPending).toBe(true));
        // While it saves, the guide keeps to its own read: not confirmed yet.
        expect(result.current.practiceQ.data?.[0].status).not.toBe("confirmed");

        await act(async () => {
            settle(false);
            await Promise.resolve();
        });
        await waitFor(() => expect(result.current.save.isError).toBe(true));
        expect(result.current.practiceQ.data?.[0].status).toBe("contacted");
    });
});
