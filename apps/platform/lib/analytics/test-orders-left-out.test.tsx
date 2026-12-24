import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { queriesOn, resetRecording } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop-1", session: { access_token: "t", user: { id: "u-1" } }, clientReady: true }) }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({ useFinancialVisibility: () => ({ canReveal: true }) }));

import { useReportOrders } from "@/hooks/use-report-orders";
import { useGeoFacts, useTrendFacts } from "@/hooks/use-dashboard-order-facts";

const RANGE = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2026-12-24T00:00:00Z") };

beforeEach(resetRecording);

/** PG-15: a test order marked delivered added to Reports and the revenue card, never to Finances. */
describe("orders placed with the test button", () => {
    it.each([
        ["Reports", () => useReportOrders(RANGE)],
        ["the dashboard's revenue and trend", () => useTrendFacts(7)],
        ["the dashboard's map", () => useGeoFacts("30d")],
    ])("are left out of %s", async (_screen, useRead) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        renderHook(() => { useRead(); }, { wrapper });
        await waitFor(() => expect(queriesOn("orders").length).toBeGreaterThan(0));
        expect(queriesOn("orders")[0].ops).toContainEqual({ op: "not", args: ["is_test", "is", true] });
    });
});
