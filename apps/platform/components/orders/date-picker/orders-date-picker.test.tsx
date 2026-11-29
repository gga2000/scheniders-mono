import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { OrderListDays } from "@/lib/orders/list-days";

/**
 * The shop's list days as get_orders_list_days answers them: a pair is in a
 * window when it was placed in it or scheduled for a day of it. Today is
 * Sunday 29 Nov 2026 in Baghdad.
 */
const PAIRS: OrderListDays = [
    { placed: "2026-11-29", scheduled: null, n: 2 },
    // Placed yesterday, postponed to tomorrow.
    { placed: "2026-11-28", scheduled: "2026-11-30", n: 3 },
    // Placed long before the last year, postponed to tomorrow: only the days ahead hold it.
    { placed: "2025-06-01", scheduled: "2026-11-30", n: 1 },
];

const rpc = vi.fn((name: string, args: { _from: string; _to: string }) => {
    if (name !== "get_orders_list_days") return Promise.resolve({ data: null, error: { message: `unknown rpc ${name}` } });
    const inWindow = (day: string | null) => day !== null && day >= args._from && day <= args._to;
    return Promise.resolve({ data: PAIRS.filter((p) => inWindow(p.placed) || inWindow(p.scheduled)), error: null });
});

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop-1" }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: (name: string, args: { _from: string; _to: string }) => rpc(name, args) } }));

import { OrdersDatePicker } from "./orders-date-picker";

function view(dateFrom: string, dateTo: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <LanguageProvider>
                <OrdersDatePicker dateFrom={dateFrom} dateTo={dateTo} preset={null} onDateChange={() => {}} />
            </LanguageProvider>
        </QueryClientProvider>,
    );
}

describe("OrdersDatePicker counts the days ahead (E-04)", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-29T09:00:00.000Z"));
        localStorage.setItem("schneiders_language", "en");
        localStorage.setItem("ordersDatePickerWide", "1");
        rpc.mockClear();
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it("reads the days after today on screen, up to the last one shown", async () => {
        view("2026-11-29", "2026-11-30");
        await waitFor(() => expect(rpc).toHaveBeenCalledWith("get_orders_list_days", { _tenant_id: "shop-1", _from: "2026-11-30", _to: "2026-11-30" }));
    });

    it("counts a range into tomorrow with the orders postponed to it, not cut at today", async () => {
        view("2026-11-29", "2026-11-30");
        // 2 placed today, 3 + 1 postponed to tomorrow; cut at today it read 2.
        expect(await screen.findByText("6 orders")).toBeTruthy();
    });

    it("puts a bar under a day ahead that has orders postponed to it, and none under an empty one", async () => {
        const { container } = view("2026-11-29", "2026-11-29");
        await waitFor(() => expect(container.querySelector('[data-day="2026-11-30"] [data-count-bar]')).not.toBeNull());
        expect(container.querySelector('[data-day="2026-11-29"] [data-count-bar]')).not.toBeNull();
        expect(container.querySelector('[data-day="2026-11-27"] [data-count-bar]')).toBeNull();
    });
});
