import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/** The phone's customers: which views stand over the list, what a row says and opens, and what stands there without customers. */

const H = vi.hoisted(() => ({ list: {} as Record<string, unknown>, stats: null as Record<string, number> | null, allowed: true, query: "", replaced: [] as string[] }));

vi.mock("next/navigation", () => ({
    usePathname: () => "/customers", useSearchParams: () => new URLSearchParams(H.query), useRouter: () => ({ replace: (href: string) => H.replaced.push(href) }),
}));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a> }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string) => key, language: "en" }),
    useTextDir: () => "ltr",
}));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: H.allowed }) }));
vi.mock("@/hooks/use-paginated-customers", async () => ({
    ...(await vi.importActual<object>("@/lib/customers/list-read")),
    usePaginatedCustomers: () => H.list,
    useCustomerDashboardStats: () => ({ data: H.stats }),
}));
vi.mock("@tanstack/react-virtual", () => ({
    useWindowVirtualizer: ({ count, getItemKey }: { count: number; getItemKey: (index: number) => string }) => ({
        getTotalSize: () => count * 80,
        getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ key: getItemKey(index), index, start: index * 80 })),
    }),
}));

import { PhoneCustomersPage } from "./phone-customers-page";

Element.prototype.scrollTo = vi.fn();

const customer = (phone: string, over: Record<string, unknown> = {}) => ({ phone, name: `name ${phone}`, has_name: true, total_orders: 4, risk_level: "clean", value_tier: "good", last_order_date: null, ...over });
const fetchNextPage = vi.fn();
const show = (customers: object[], over: Record<string, unknown> = {}) => {
    H.list = { data: { pages: [{ customers, totalCount: customers.length }] }, error: null, isPending: false, hasNextPage: false, isFetchingNextPage: false, isFetchNextPageError: false, fetchNextPage, refetch: vi.fn(), ...over };
    render(<QueryClientProvider client={new QueryClient()}><PhoneCustomersPage /></QueryClientProvider>);
};
const state = () => document.querySelector("[data-empty-state]")?.getAttribute("data-empty-state");

beforeEach(() => {
    Object.assign(H, { stats: { total_customers: 9, val_vip: 2, risk_blocked: 1, risk_high: 0, new_this_month: 3 }, allowed: true, query: "", replaced: [] });
    fetchNextPage.mockClear();
});
afterEach(cleanup);

describe("a customer's row", () => {
    it("opens their page, and warns about the ones to be careful with", () => {
        show([customer("7701"), customer("7702", { risk_level: "high" })]);
        expect(screen.getAllByRole("listitem").map((row) => row.querySelector("a")?.getAttribute("href"))).toEqual(["/customers/7701", "/customers/7702"]);
        expect(screen.getByText("customers.risk.high")).toBeTruthy();
    });

    it("says a block on every plan, and other risks only where the plan opens them", () => {
        H.allowed = false;
        show([customer("7701", { risk_level: "blocked" }), customer("7702", { risk_level: "high" })]);
        expect(screen.getByText("customers.risk.blocked")).toBeTruthy();
        expect(screen.queryByText("customers.risk.high")).toBeNull();
    });
});

describe("the views over the list", () => {
    it("are the ones somebody is in, less those the plan does not open", () => {
        show([customer("7701")]);
        expect(screen.getByRole("button", { name: /segment\.vips/ })).toBeTruthy();
        expect(screen.queryByRole("button", { name: /segment\.highRisk/ })).toBeNull();
        cleanup();
        H.allowed = false;
        show([customer("7701")]);
        expect(screen.queryByRole("button", { name: /segment\.vips/ })).toBeNull();
        expect(screen.getByRole("button", { name: /segment\.blocked/ })).toBeTruthy();
    });

    it("live in the address, so coming back from a customer finds the same list", () => {
        show([customer("7701")]);
        fireEvent.click(screen.getByRole("button", { name: /segment\.blocked/ }));
        expect(H.replaced).toEqual(["/customers?risk=blocked"]);
    });
});

describe("the rest of the list", () => {
    it("is asked for near the end, and not again after it failed", () => {
        show([customer("7701")], { hasNextPage: true });
        expect(fetchNextPage).toHaveBeenCalledTimes(1);
        cleanup();
        fetchNextPage.mockClear();
        show([customer("7701")], { hasNextPage: true, isFetchNextPageError: true });
        expect(fetchNextPage).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "phone.home.retry" }));
        expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });
});

describe("without customers", () => {
    it("tells a new shop, a search that found nobody and a failed read apart", () => {
        show([]);
        expect(state()).toBe("noCustomers");
        cleanup();
        H.query = "search=zz";
        show([]);
        expect(state()).toBe("noResults");
        cleanup();
        show([], { data: undefined, error: new Error("x") });
        expect(state()).toBe("failed");
    });
});
