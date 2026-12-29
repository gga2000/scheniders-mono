// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasEq, queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));

import { useOwnNumberOrder } from "./use-own-number-order";

const read = (row: unknown) => {
    respond(() => ({ data: row, error: null }));
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => useOwnNumberOrder("o1"), { wrapper }).result;
};

beforeEach(resetRecording);

describe("useOwnNumberOrder", () => {
    it("knows the order the checkout marked, asking for this order of this shop alone", async () => {
        const own = read({ own_number: true });
        await waitFor(() => expect(own.current).toBe(true));
        const [query] = queriesOn("orders");
        expect(hasEq(query, "tenant_id", "t1") && hasEq(query, "id", "o1")).toBe(true);
    });

    it.each([
        ["a draft-view test", { own_number: null }],
        ["an order that is gone", null],
    ])("is no for %s", async (_what, row) => {
        const own = read(row);
        await waitFor(() => expect(queriesOn("orders")).toHaveLength(1));
        await new Promise((done) => setTimeout(done, 0));
        expect(own.current).toBe(false);
    });
});
