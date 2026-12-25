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

/** jsdom has no matchMedia: the window is as wide as each test says. */
function windowWidth(px: number) {
    vi.stubGlobal("innerWidth", px);
    vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: px >= Number(/min-width: (\d+)px/.exec(media)?.[1] ?? Infinity) }));
}

function view(dateFrom: string, dateTo: string, props?: { inPopover?: boolean }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <LanguageProvider>
                <OrdersDatePicker dateFrom={dateFrom} dateTo={dateTo} preset={null} onDateChange={() => {}} {...props} />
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
        windowWidth(1440);
        rpc.mockClear();
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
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

describe("OrdersDatePicker fits the window it opens in", () => {
    /** The panel is 640 px wide and its host starts 900 px from the left. */
    beforeEach(() => {
        localStorage.setItem("schneiders_language", "en");
        vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(640);
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(900, 100, 0, 0));
    });
    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        localStorage.clear();
    });
    const panel = (container: HTMLElement) => container.firstElementChild as HTMLElement;

    it("opens two months for whoever chose them, where they fit", () => {
        localStorage.setItem("ordersDatePickerWide", "1");
        windowWidth(1440);
        view("2026-11-29", "2026-11-29");
        expect(screen.getByRole("button", { name: "Collapse" })).toBeTruthy();
    });

    it("opens one month on an upright tablet, with no button for two", () => {
        localStorage.setItem("ordersDatePickerWide", "1");
        windowWidth(820);
        const { container } = view("2026-11-29", "2026-11-29");
        expect(container.querySelectorAll("[data-day$='-15']")).toHaveLength(1);
        expect(screen.queryByRole("button", { name: /Expand|Collapse/ })).toBeNull();
    });

    it("moves left of a button near the right edge", () => {
        windowWidth(1280);
        const { container } = view("2026-11-29", "2026-11-29");
        // 1280 - 16 - 640 = 624 instead of 900.
        expect(panel(container).style.transform).toBe("translate(-276px, 0px)");
    });

    it("leaves the placing to a popover, which is not placed yet when the panel measures", () => {
        windowWidth(1280);
        const { container } = view("2026-11-29", "2026-11-29", { inPopover: true });
        expect(panel(container).style.transform).toBe("");
    });
});
