import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Order } from "@/types/order";
import { MAX_SEARCH_RESULTS } from "@/lib/order-server-search";
import { translations } from "@/lib/i18n";

/**
 * The top-bar search is rendered by the root layout on every route, above the
 * routes that mount the order book, so it can never read one (PERF-D1). Orders,
 * customers and products all come from the server — and so a customer who last
 * ordered on another day is found, which the window (today, by default) never
 * allowed.
 */

const H = vi.hoisted(() => ({
    search: vi.fn(),
    searchByName: vi.fn(),
    push: vi.fn(),
    auth: { role: "admin" as string | null, permissions: [] as string[] },
}));

vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { search: H.search } }));
vi.mock("@/lib/repositories/product-repository", () => ({ productRepository: { searchByName: H.searchByName } }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: { access_token: "t" }, clientReady: true, tenantId: "tenant-1", ...H.auth }),
}));
vi.mock("@/components/providers/language-provider", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, string | number>) => (vars?.count !== undefined ? `${key}:${vars.count}` : key), language: "en" }),
}));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (status: string) => status }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: H.push }) }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: false }) }));
vi.mock("@/hooks/use-bookings", () => ({ useIsBookingStore: () => false }));
// TopBar's own pieces, imported by the same module and not rendered by GlobalSearch.
vi.mock("@/components/chat/chat-trigger", () => ({ ChatTrigger: () => null }));
vi.mock("@/components/layout/notifications-dropdown", () => ({ NotificationsDropdown: () => null }));
vi.mock("@/components/layout/merchant-code-badge", () => ({ MerchantCodeBadge: () => null }));
vi.mock("@/components/layout/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/layout/language-toggle", () => ({ LanguageToggle: () => null }));

import { GlobalSearch } from "./global-search";

const match = (id: string, phone: string, name: string, createdAt: string) =>
    ({ id, order_id: `LF-${id}`, phone, customer_name: name, price: 25000, status: "delivered", created_at: createdAt, items: [] }) as unknown as Order;

function renderSearch() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <GlobalSearch />
        </QueryClientProvider>,
    );
}

function type(text: string) {
    const input = screen.getByPlaceholderText("search.placeholder");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: text } });
}

afterEach(cleanup);

beforeEach(() => {
    H.search.mockReset();
    H.searchByName.mockReset();
    H.push.mockReset();
    H.auth = { role: "admin", permissions: [] };
    Element.prototype.scrollIntoView = vi.fn();
    H.search.mockResolvedValue([
        match("1", "07701112222", "Ahmed Ali", "2026-09-02T10:00:00Z"),
        match("2", "07701112222", "Ahmed Ali", "2026-10-01T10:00:00Z"),
        match("3", "07803334444", "Ahmed Kareem", "2026-06-15T10:00:00Z"),
    ]);
    H.searchByName.mockResolvedValue([{ id: "p1", name: "Ahmed's Oud", price: 15000 }]);
});

describe("GlobalSearch without an order book", () => {
    it("renders outside <OrdersProvider> and lists orders, customers and products from the server", async () => {
        renderSearch();
        type("ahmed");

        // Orders from earlier months, which the today-window never held.
        await waitFor(() => expect(screen.getByText("#LF-3 - Ahmed Kareem")).toBeTruthy(), { timeout: 2000 });
        expect(H.search).toHaveBeenCalledWith("tenant-1", "ahmed", 8);

        // Customers: one row per phone among the matches, with its match count.
        // ("All" lists orders first, so with 3 orders + 2 customers + 1 product
        // everything fits in the 8 rows.)
        const customers = screen.getAllByText(/^Ahmed (Ali|Kareem)$/);
        expect(customers.map((c) => c.textContent).sort()).toEqual(["Ahmed Ali", "Ahmed Kareem"]);
        // Through the dictionary, so Arabic gets its plural («طلبان»), not "2 orders".
        expect(screen.getByText("search.customerOrders:2")).toBeTruthy();

        // Products: the catalogue by name, tenant-scoped.
        await waitFor(() => expect(screen.getByText("Ahmed's Oud")).toBeTruthy());
        expect(H.searchByName).toHaveBeenCalledWith("tenant-1", "ahmed", 8);
    });

    it("the Customers tab searches wider, so one customer's orders do not crowd out the rest", async () => {
        renderSearch();
        type("ahmed");
        fireEvent.click(screen.getByText("nav.customers"));

        await waitFor(() => expect(screen.getByText("Ahmed Kareem")).toBeTruthy(), { timeout: 2000 });
        expect(H.search).toHaveBeenCalledWith("tenant-1", "ahmed", MAX_SEARCH_RESULTS);
        // Customers only: no order rows, no product search.
        expect(screen.queryByText("#LF-1 - Ahmed Ali")).toBeNull();
        expect(H.searchByName).not.toHaveBeenCalled();
    });

    it("an order that matched on its number alone does not list its customer", async () => {
        H.search.mockResolvedValue([match("3879", "07701112222", "Zainab", "2026-10-01T10:00:00Z")]);
        H.searchByName.mockResolvedValue([]);
        renderSearch();
        type("3879");

        await waitFor(() => expect(screen.getByText("#LF-3879 - Zainab")).toBeTruthy(), { timeout: 2000 });
        expect(screen.queryByText("Zainab")).toBeNull();
    });
});

describe("where to search", () => {
    it("the bar is all typing space; the scope buttons show in the results box once you type (critic r18)", () => {
        const { container } = renderSearch();
        expect(screen.queryByText("nav.customers")).toBeNull();
        expect(container.querySelector("[data-search-scopes]")).toBeNull();

        type("ahmed");
        const scopes = container.querySelector("[data-search-scopes]");
        expect(scopes?.textContent).toContain("nav.orders");
        expect(scopes?.textContent).toContain("nav.customers");
        expect(scopes?.textContent).toContain("nav.products");
        // The bar itself holds no scope button.
        expect(container.querySelector("input")?.parentElement?.querySelectorAll("button[aria-pressed]").length).toBe(0);
    });
});

describe("the search placeholder", () => {
    it("ar: fits the bar at 1440 px, so its first word is never cut (critic r18)", () => {
        // The input is 193 px with the sidebar closed. The old 38-character line needed 226 px
        // and lost «البحث»; this one measures 180 px in the app's font.
        const placeholder = translations.ar["search.placeholder"];
        expect(placeholder.length).toBeLessThanOrEqual(28);
        expect(placeholder.startsWith("ابحث")).toBe(true);
    });
});

describe("GlobalSearch as a way around the app", () => {
    const box = () => screen.getByRole("combobox");
    const rowTexts = () => screen.queryAllByRole("option").map((o) => o.textContent ?? "");
    const activeText = () => screen.getByRole("option", { selected: true }).textContent;

    it("offers the actions and daily pages before anything is typed, with no request", () => {
        renderSearch();
        fireEvent.focus(box());
        expect(rowTexts().slice(0, 3)).toEqual(["orders.newOrder", "products.addProduct", "nav.orders"]);
        expect(H.search).not.toHaveBeenCalled();
        expect(H.searchByName).not.toHaveBeenCalled();
    });

    it("walks the rows with the arrows and opens one with Enter", () => {
        renderSearch();
        fireEvent.focus(box());
        expect(activeText()).toBe("orders.newOrder");
        fireEvent.keyDown(box(), { key: "ArrowUp" });
        expect(activeText()).toBe("nav.finances");
        fireEvent.keyDown(box(), { key: "ArrowDown" });
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(H.push).toHaveBeenCalledWith("/orders?new=1");
        expect(box().getAttribute("aria-expanded")).toBe("false");
    });

    it("opens a page by its name without waiting for the server", () => {
        H.search.mockReturnValue(new Promise(() => {}));
        renderSearch();
        type("expenses");
        // The dictionary is keys here, so «expenses» meets the page through its keyword: under the orders, not sure.
        expect(rowTexts()[0]).toContain("nav.financesExpenses");
        type("nav.reports");
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(H.push).toHaveBeenCalledWith("/reports");
    });

    it("Enter pressed before the answer opens the order that was typed, never the previous one", async () => {
        renderSearch();
        type("ahmed");
        await waitFor(() => expect(screen.getByText("#LF-3 - Ahmed Kareem")).toBeTruthy(), { timeout: 2000 });
        H.search.mockResolvedValue([match("9", "07709998888", "Sara", "2026-10-01T10:00:00Z")]);
        H.searchByName.mockResolvedValue([]);
        type("LF-9");
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(H.push).not.toHaveBeenCalled();
        await waitFor(() => expect(H.push).toHaveBeenCalledTimes(1), { timeout: 2000 });
        expect(H.push).toHaveBeenCalledWith("/orders?search=LF-9");
    });

    it("offers only what the person may open", () => {
        H.auth = { role: "viewer", permissions: [] };
        renderSearch();
        fireEvent.focus(box());
        expect(rowTexts()).toEqual(["nav.orders", "nav.products", "nav.customers"]);
        type("nav.settings");
        expect(rowTexts()).toEqual([]);
    });
});
