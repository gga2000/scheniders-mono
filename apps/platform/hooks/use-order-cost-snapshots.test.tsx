import { beforeEach, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { apiPage, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop-1" }) }));

import { useOrderCostSnapshots } from "./use-order-cost-snapshots";

beforeEach(resetRecording);

it("reads the frozen cost of every delivered order, past the API's 1,000 rows (PG-10)", async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ order_id: `o${i}`, item_unit_costs: [i] }));
    respond((q) => ({ data: apiPage(q, rows), error: null }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    const { result } = renderHook(() => useOrderCostSnapshots(), { wrapper });
    await waitFor(() => expect(result.current.size).toBeGreaterThan(0));
    expect(result.current.size).toBe(2300);
    expect(result.current.get("o2299")).toEqual([2299]);
});
