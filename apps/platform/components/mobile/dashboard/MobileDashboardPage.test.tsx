import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/** The phone's Home: its lines of work and what each opens, and what stands there without numbers. */

type Read = { data?: unknown; isError?: boolean; error?: Error; refetch: ReturnType<typeof vi.fn> };
const H = vi.hoisted(() => ({
    metrics: {} as Read,
    aggregates: {} as Read,
    week: {} as Read,
    stuck: [] as string[],
    run: [] as string[],
}));

vi.mock("@/components/layout/quiet-link", () => ({
    QuietLink: ({ children, onClick, ...props }: React.ComponentProps<"a">) => <a {...props} onClick={(event) => { event.preventDefault(); onClick?.(event); }}>{children}</a>,
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u-1" }, tenantId: "t-1" }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: { id: "u-1" }, tenantId: "t-1" }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key} ${Object.values(vars).join("/")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (status: string) => `status:${status}` }));
vi.mock("@/hooks/use-dashboard-metrics-query", () => ({ useDashboardMetricsQuery: () => H.metrics }));
vi.mock("@/hooks/use-orders-aggregates", () => ({ useOrdersAggregates: () => H.aggregates }));
vi.mock("@/hooks/use-orders-per-day", () => ({ useOrdersPerDay: () => H.week }));
vi.mock("@/hooks/use-stuck-in-transit", () => ({ useStuckInTransit: () => ({ stuckIds: H.stuck }) }));
vi.mock("@/hooks/use-order-run", () => ({ waitingOrdersQuery: (tenantId: string, status: string) => ({ queryKey: [tenantId, status], queryFn: () => [] }) }));
vi.mock("@/store/use-order-store", () => ({ useOrderStore: { getState: () => ({ requestOrderRun: (status: string) => H.run.push(status) }) } }));
vi.mock("@/components/ui/financial-value", () => ({ FinancialValue: ({ amount }: { amount: number | null }) => <span>{amount ?? "hidden"}</span> }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" }, balooDigits: { variable: "" } }));
vi.mock("@scheniders/ui/hill-chart", () => ({
    HILL_TONES: { night: { sky: "" } },
    HillChart: ({ points }: { points: { value: number }[] }) => <p>hill {points.map((point) => point.value).join(" ")}</p>,
}));

import { liveDashboardMetrics } from "@/lib/analytics/__fixtures__/dashboard-metrics";
import { baghdadDayKey } from "@/lib/order-window";
import { MobileDashboardPage } from "./MobileDashboardPage";

const read = (data?: unknown, over: Partial<Read> = {}): Read => ({ data, isError: false, refetch: vi.fn(async () => undefined), ...over });
const metrics = (ordersYesterday = 4) => {
    const all = liveDashboardMetrics();
    return { ...all, todayStrip: { ...all.todayStrip, ordersYesterday } };
};
const counts = (over: Record<string, number> = {}) => ({ status_counts: { new: 0, contacted: 0, confirmed: 0, rejected: 0, ...over } });
const show = () => render(<QueryClientProvider client={new QueryClient()}><MobileDashboardPage /></QueryClientProvider>);
const state = () => document.querySelector("[data-empty-state]")?.getAttribute("data-empty-state");

beforeEach(() => {
    Object.assign(H, { metrics: read(metrics()), aggregates: read(counts()), week: read({}), stuck: [], run: [] });
});
afterEach(cleanup);

describe("what needs the merchant", () => {
    it("starts calls one after another, and opens the rest as a list", () => {
        H.aggregates = read(counts({ new: 3, confirmed: 2 }));
        H.stuck = ["o-1"];
        show();
        expect(screen.getByTestId("phone-home-waiting").textContent).toBe("6");
        const line = (id: string) => screen.getByTestId(`phone-home-need-${id}`);
        expect(line("new").textContent).toContain("phone.home.start");
        expect(line("confirmed").textContent).toContain("phone.home.open");
        expect(line("stuck").textContent).toContain("phone.home.open");
        fireEvent.click(line("new"));
        fireEvent.click(line("confirmed"));
        expect(H.run).toEqual(["new"]);
    });

    it("says so when nothing does", () => {
        show();
        expect(screen.getByText("phone.home.allClear")).toBeTruthy();
        expect(screen.queryByTestId("phone-home-waiting")).toBeNull();
    });
});

describe("the numbers", () => {
    it("draws the week as a hill once a day of it had orders", () => {
        H.week = read({ [baghdadDayKey()]: 5 });
        show();
        expect(screen.getByText("hill 0 0 0 0 0 0 5")).toBeTruthy();
        cleanup();
        H.week = read({});
        show();
        expect(screen.queryByText(/^hill/)).toBeNull();
    });

    it("leaves yesterday out when it had no orders", () => {
        show();
        expect(screen.getByText("phone.home.yesterday 4")).toBeTruthy();
        cleanup();
        H.metrics = read(metrics(0));
        show();
        expect(screen.queryByText(/phone.home.yesterday/)).toBeNull();
    });
});

describe("without numbers", () => {
    it("holds its outline while they load", () => {
        H.aggregates = read();
        show();
        expect(screen.getByTestId("phone-home-loading")).toBeTruthy();
        expect(state()).toBeUndefined();
    });

    it("says it could not load and asks again for what is missing, never for what it has", () => {
        H.aggregates = read(undefined, { isError: true, error: new Error("500") });
        show();
        expect(state()).toBe("failed");
        expect(screen.getByRole("alert").textContent).not.toContain("500");
        fireEvent.click(screen.getByRole("button", { name: "phone.home.retry" }));
        expect(H.aggregates.refetch).toHaveBeenCalledTimes(1);
        expect(H.metrics.refetch).not.toHaveBeenCalled();
    });

    it("keeps numbers it already has when a later read fails", () => {
        H.metrics = read(metrics(), { isError: true, error: new Error("offline") });
        show();
        expect(screen.getByTestId("phone-home")).toBeTruthy();
        expect(state()).toBeUndefined();
    });
});
