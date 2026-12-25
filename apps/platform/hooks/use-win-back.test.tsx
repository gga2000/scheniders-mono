import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc } }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: {}, clientReady: true, tenantId: "t1" }) }));

import { useWinBackContacts, useWinBackStop } from "./use-win-back";

const PERSON = { phone: "7711770099", name: "سارة محمد", at: "2026-12-20T09:00:00Z" };
const BEFORE = { messaged: [PERSON], stopped: [], stopped_total: 0 };
const AFTER = { messaged: [], stopped: [PERSON], stopped_total: 1 };

it("shows a stop even when a first search asked before it answers after it", async () => {
    const answers: ((value: unknown) => void)[] = [];
    rpc.mockImplementation((name: string) =>
        name === "win_back_contacts" ? new Promise((resolve) => answers.push(resolve)) : Promise.resolve({ data: null, error: null }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => ({ list: useWinBackContacts("ساره"), stop: useWinBackStop() }), { wrapper });
    await waitFor(() => expect(answers).toHaveLength(1));

    act(() => result.current.stop.mutate({ phone: PERSON.phone, stop: true }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("win_back_mark", { p_phone: PERSON.phone, p_action: "stop" }));
    // Let the stop finish and the lists be asked for again, then the early answer lands.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    await act(async () => {
        answers[0]({ data: BEFORE, error: null });
        answers[1]?.({ data: AFTER, error: null });
    });

    await waitFor(() => expect(result.current.list.data).toEqual(AFTER));
});
