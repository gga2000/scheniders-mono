import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { GuideEvent } from "@/lib/merchant-guide/events";

const { state, reportError } = vi.hoisted(() => ({
    state: { recorded: [] as string[], upserts: [] as { rows: unknown; options: unknown }[], failWrite: false },
    reportError: vi.fn(),
}));

vi.mock("@/lib/report-error", () => ({ reportError }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: () => ({
            select: () => ({ eq: () => ({ eq: () => Promise.resolve({ data: state.recorded.map((event) => ({ event, created_at: "2026-12-16T05:00:00Z" })), error: null }) }) }),
            upsert: (rows: unknown, options: unknown) => {
                state.upserts.push({ rows, options });
                return Promise.resolve({ error: state.failWrite ? new Error("no") : null });
            },
        }),
    },
}));

import { useGuideEventLog } from "./use-guide-event-log";

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const SEEN: GuideEvent[] = ["story_seen"];
const SEEN_AND_WELCOMED: GuideEvent[] = ["story_seen", "welcome_done"];

beforeEach(() => {
    state.recorded = [];
    state.upserts = [];
    state.failWrite = false;
    reportError.mockClear();
});

describe("useGuideEventLog", () => {
    it("writes only the steps that are not on record, for this person and shop", async () => {
        state.recorded = ["story_seen"];
        renderHook(() => useGuideEventLog("t1", "u1", true, SEEN_AND_WELCOMED), { wrapper });
        await waitFor(() => expect(state.upserts).toHaveLength(1));
        expect(state.upserts[0]).toEqual({
            rows: [{ tenant_id: "t1", user_id: "u1", event: "welcome_done" }],
            options: { onConflict: "tenant_id,user_id,event", ignoreDuplicates: true },
        });
    });

    it("writes a step once, then the next step when it is reached", async () => {
        const { rerender } = renderHook(({ reached }) => useGuideEventLog("t1", "u1", true, reached), { wrapper, initialProps: { reached: SEEN } });
        await waitFor(() => expect(state.upserts).toHaveLength(1));
        rerender({ reached: SEEN_AND_WELCOMED });
        await waitFor(() => expect(state.upserts).toHaveLength(2));
        expect(state.upserts[1]?.rows).toEqual([{ tenant_id: "t1", user_id: "u1", event: "welcome_done" }]);
    });

    it("writes nothing while it is off", async () => {
        renderHook(() => useGuideEventLog("t1", "u1", false, SEEN), { wrapper });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(state.upserts).toHaveLength(0);
    });

    it("reports a failed write and does not send it again in the same visit", async () => {
        state.failWrite = true;
        const { rerender } = renderHook(({ reached }) => useGuideEventLog("t1", "u1", true, reached), { wrapper, initialProps: { reached: SEEN } });
        await waitFor(() => expect(reportError).toHaveBeenCalledTimes(1));
        rerender({ reached: [...SEEN] });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(state.upserts).toHaveLength(1);
    });
});
