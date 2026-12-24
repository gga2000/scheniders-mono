// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const H = vi.hoisted(() => ({ status: (() => {}) as (status: string) => void }));
vi.mock("@/lib/supabase", () => {
    const channel = {
        on: () => channel,
        subscribe: (onStatus: (status: string) => void) => {
            H.status = onStatus;
            return channel;
        },
        unsubscribe: async () => "ok",
    };
    return { supabase: { channel: () => channel } };
});

import { useRealtimeQuery } from "./use-realtime-query";

const onReconnect = vi.fn();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;

beforeEach(() => {
    onReconnect.mockReset();
    renderHook(() => useRealtimeQuery({ table: "orders", queryKey: ["orders"], onReconnect }), { wrapper });
});

describe("useRealtimeQuery reconnect", () => {
    it.each(["TIMED_OUT", "CHANNEL_ERROR", "CLOSED"])("catches up once after %s", (drop) => {
        H.status("SUBSCRIBED");
        expect(onReconnect).not.toHaveBeenCalled();
        H.status(drop);
        H.status("SUBSCRIBED");
        H.status("SUBSCRIBED");
        expect(onReconnect).toHaveBeenCalledTimes(1);
    });

    it("catches up when the first join timed out", () => {
        H.status("TIMED_OUT");
        H.status("SUBSCRIBED");
        expect(onReconnect).toHaveBeenCalledTimes(1);
    });
});
