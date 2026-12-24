// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

import { OrderCustomerRiskPanel } from "./order-customer-risk-panel";

beforeEach(resetRecording);
afterEach(cleanup);

function show() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><OrderCustomerRiskPanel phone="07701234567" /></QueryClientProvider>);
}

describe("OrderCustomerRiskPanel", () => {
    it("never calls a customer new when the history check failed, and checks again on request", async () => {
        respond(() => ({ data: null, error: { message: "statement timeout" } }));
        show();
        await screen.findByText("orders.cod.checkFailed");
        expect(screen.queryByText("orders.cod.newCustomer")).toBeNull();

        respond(() => ({ data: [], error: null }));
        fireEvent.click(screen.getByRole("button"));
        await screen.findByText("orders.cod.newCustomer");
        expect(queriesOn("get_customer_reliability")).toHaveLength(2);
    });
});
