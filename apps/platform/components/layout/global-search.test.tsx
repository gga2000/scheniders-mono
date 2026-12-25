import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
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
    findById: vi.fn(),
    path: "/dashboard",
    wide: false,
    auth: { role: "admin" as string | null, permissions: [] as string[] },
}));

vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { search: H.search, findById: H.findById } }));
vi.mock("@/lib/repositories/product-repository", () => ({ productRepository: { searchByName: H.searchByName } }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: { access_token: "t" }, clientReady: true, tenantId: "tenant-1", user: { id: "user-1" }, ...H.auth }),
}));
vi.mock("@/components/providers/language-provider", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, string | number>) => (vars?.count !== undefined ? `${key}:${vars.count}` : key), language: "en" }),
}));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (status: string) => status }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: H.push }), usePathname: () => H.path }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: false }) }));
vi.mock("@/hooks/use-bookings", () => ({ useIsBookingStore: () => false }));
// TopBar's own pieces, imported by the same module and not rendered by GlobalSearch.
vi.mock("@/components/chat/chat-trigger", () => ({ ChatTrigger: () => null }));
vi.mock("@/components/layout/notifications-dropdown", () => ({ NotificationsDropdown: () => null }));
vi.mock("@/components/layout/merchant-code-badge", () => ({ MerchantCodeBadge: () => null }));
vi.mock("@/components/layout/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/layout/language-toggle", () => ({ LanguageToggle: () => null }));

import { useOrderStore } from "@/store/use-order-store";
import { useSearchRecents } from "@/store/use-search-recents";
import { useSupportStore } from "@/store/use-support-store";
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

/** The rows' words: the letters found are marked, so a row's text is in pieces. */
const rowTexts = () => screen.queryAllByRole("option").map((o) => o.textContent ?? "");
const row = (text: string) => screen.getAllByRole("option").find((o) => o.textContent?.includes(text));

function type(text: string) {
    const input = screen.getByPlaceholderText("search.placeholder");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: text } });
}

afterEach(cleanup);

const matchMedia = ((query: string) => ({ matches: H.wide, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;

// What the search needs is downloaded when it is first used (global-search.first-use.test.tsx). Here it has been.
beforeAll(async () => {
    window.matchMedia = matchMedia;
    renderSearch();
    fireEvent.focus(screen.getByRole("combobox"));
    await screen.findByRole("listbox", undefined, { timeout: 10_000 });
    cleanup();
});

beforeEach(() => {
    H.search.mockReset();
    H.searchByName.mockReset();
    H.push.mockReset();
    H.auth = { role: "admin", permissions: [] };
    H.path = "/dashboard";
    H.wide = false;
    window.matchMedia = matchMedia;
    useSearchRecents.setState({ owner: null, rows: [] });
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
        await waitFor(() => expect(row("Ahmed Kareem#LF-3")).toBeTruthy(), { timeout: 2000 });
        expect(H.search).toHaveBeenCalledWith("tenant-1", "ahmed", 8);

        // Customers: one row per phone among the matches, with its match count.
        // ("All" lists orders first, so with 3 orders + 2 customers + 1 product
        // everything fits in the 8 rows.)
        const customers = rowTexts().filter((text) => text.includes("search.customerOrders"));
        expect(customers).toHaveLength(2);
        // Through the dictionary, so Arabic gets its plural («طلبان»), not "2 orders".
        expect(screen.getByText("search.customerOrders:2")).toBeTruthy();

        // Products: the catalogue by name, tenant-scoped.
        await waitFor(() => expect(row("Ahmed's Oud")).toBeTruthy());
        expect(H.searchByName).toHaveBeenCalledWith("tenant-1", "ahmed", 8);
    });

    it("the Customers tab searches wider, so one customer's orders do not crowd out the rest", async () => {
        renderSearch();
        type("ahmed");
        fireEvent.click(screen.getByText("nav.customers"));

        await waitFor(() => expect(row("Ahmed Kareem")).toBeTruthy(), { timeout: 2000 });
        expect(H.search).toHaveBeenCalledWith("tenant-1", "ahmed", MAX_SEARCH_RESULTS);
        // Customers only: no order rows, no product search.
        expect(row("#LF-1")).toBeUndefined();
        expect(H.searchByName).not.toHaveBeenCalled();
    });

    it("an order that matched on its number alone does not list its customer", async () => {
        H.search.mockResolvedValue([match("3879", "07701112222", "Zainab", "2026-10-01T10:00:00Z")]);
        H.searchByName.mockResolvedValue([]);
        renderSearch();
        type("3879");

        await waitFor(() => expect(row("Zainab#LF-3879")).toBeTruthy(), { timeout: 2000 });
        expect(rowTexts()).toHaveLength(1);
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
        await waitFor(() => expect(row("Ahmed Kareem#LF-3")).toBeTruthy(), { timeout: 2000 });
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

describe("GlobalSearch, the clever rows", () => {
    const box = () => screen.getByRole("combobox");
    const found = (text: string) => waitFor(() => expect(rowTexts().some((r) => r.includes(text))).toBe(true), { timeout: 2000 });

    it("shows a product found by its short name, which its own name does not hold", async () => {
        H.search.mockResolvedValue([]);
        H.searchByName.mockResolvedValue([{ id: "p2", name: "عطر برسيفيرون الفاخر", price: 30000 }]);
        renderSearch();
        type("بيرسي");
        await found("عطر برسيفيرون الفاخر");
    });

    it("offers a new order for a whole phone nobody has, and hands the phone over outside the URL", async () => {
        H.search.mockResolvedValue([]);
        H.searchByName.mockResolvedValue([]);
        renderSearch();
        type("0770 999 8888");
        await found("search.newOrderFor");
        await waitFor(() => expect(box().closest("div")?.parentElement?.querySelector("[aria-busy]")).toBeNull(), { timeout: 2000 });
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(H.push).toHaveBeenCalledWith("/orders?new=1");
        expect(useOrderStore.getState().newOrderFor).toEqual({ phone: "07709998888" });
    });

    it("opens the orders on a status and keeps the days on screen", () => {
        renderSearch();
        type("orders.status.in_transit");
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(H.push).toHaveBeenCalledWith("/orders");
        expect(useOrderStore.getState().ordersDrillRequest).toMatchObject({ status: "in_transit", keepDates: true });
    });

    it("opens the chat with support from the word for help, leaving the page as it is", async () => {
        renderSearch();
        type("search.help");
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(useSupportStore.getState().isOpen).toBe(true);
        expect(H.push).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
        useSupportStore.getState().close();
    });

    it("suggests the words meant when the keyboard was on the other language", async () => {
        H.search.mockResolvedValue([]);
        H.searchByName.mockResolvedValue([]);
        renderSearch();
        type("hpl]");
        fireEvent.click(await screen.findByText("search.didYouMean", undefined, { timeout: 2000 }));
        expect((box() as HTMLInputElement).value).toBe("احمد");
    });

    it("is gone once closed, not left lying over the page", async () => {
        renderSearch();
        type("ahmed");
        await found("#LF-3");
        fireEvent.keyDown(document, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull(), { timeout: 2000 });
    });

    it("remembers what was opened, for this store and person only", async () => {
        renderSearch();
        type("ahmed");
        await found("#LF-3");
        fireEvent.click(screen.getAllByRole("option")[2]);
        fireEvent.focus(box());
        expect(rowTexts()[0]).toContain("Ahmed Kareem#LF-3");
        // Its status may have changed since: not claimed from memory.
        expect(rowTexts()[0]).not.toContain("delivered");
        act(() => useSearchRecents.setState({ owner: "tenant-2:user-1" }));
        expect(rowTexts()[0]).toBe("orders.newOrder");
    });

    it("opens with the K key's place on an Arabic keyboard, and leaves it to a page with its own box", () => {
        renderSearch();
        fireEvent.keyDown(document, { key: "ن", code: "KeyK", ctrlKey: true });
        expect(box().getAttribute("aria-expanded")).toBe("true");
        fireEvent.keyDown(document, { key: "Escape" });
        cleanup();
        H.path = "/finances/advanced";
        renderSearch();
        fireEvent.keyDown(document, { key: "k", code: "KeyK", ctrlKey: true });
        expect(box().getAttribute("aria-expanded")).toBe("false");
    });
});

describe("GlobalSearch when an answer does not come", () => {
    const failed = (kind: "Server" | "Offline") => screen.findByText(`orders.ui.searchFailed${kind}`, undefined, { timeout: 2000 });
    afterEach(() => onlineManager.setOnline(true));

    it("says the products could not be searched, under the orders that were, and asks for them again", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        H.searchByName.mockRejectedValueOnce(new Error("boom"));
        renderSearch();
        type("ahmed");
        await failed("Server");
        expect(row("Ahmed Kareem#LF-3")).toBeTruthy();
        fireEvent.click(screen.getByText("orders.ui.tryAgain"));
        await waitFor(() => expect(row("Ahmed's Oud")).toBeTruthy(), { timeout: 2000 });
        expect(screen.queryByText("orders.ui.searchFailedServer")).toBeNull();
        // Only what failed was asked for again.
        expect(H.search).toHaveBeenCalledTimes(1);
        vi.restoreAllMocks();
    });

    it("never reads a failed search as nothing found", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        H.search.mockResolvedValue([]);
        H.searchByName.mockRejectedValue(new Error("boom"));
        renderSearch();
        type("ahmed");
        await failed("Server");
        expect(screen.queryByText("search.noResults")).toBeNull();
        vi.restoreAllMocks();
    });

    it("offline, says so instead of waiting for good, and answers once the connection is back", async () => {
        onlineManager.setOnline(false);
        const { container } = renderSearch();
        type("ahmed");
        await failed("Offline");
        expect(container.querySelector("[aria-busy]")).toBeNull();
        expect(H.search).not.toHaveBeenCalled();
        act(() => onlineManager.setOnline(true));
        await waitFor(() => expect(row("Ahmed Kareem#LF-3")).toBeTruthy(), { timeout: 2000 });
        expect(screen.queryByText("orders.ui.searchFailedOffline")).toBeNull();
    });

    it("asks for a second letter instead of saying nothing was found", async () => {
        H.searchByName.mockResolvedValue([]);
        renderSearch();
        type("q");
        expect(await screen.findByText("search.typeMore", undefined, { timeout: 2000 })).toBeTruthy();
        expect(screen.queryByText("search.noResults")).toBeNull();
    });
});

describe("GlobalSearch, one search after another", () => {
    it("looks everywhere again after a search in one kind only", async () => {
        const { container } = renderSearch();
        type("ahmed");
        fireEvent.click(screen.getByText("nav.products"));
        await waitFor(() => expect(row("Ahmed's Oud")).toBeTruthy(), { timeout: 2000 });
        fireEvent.click(screen.getAllByRole("option")[0]);
        expect(H.push).toHaveBeenCalledWith("/products?search=Ahmed's%20Oud");
        type("ahmed");
        expect(container.querySelector('[data-search-scopes] [aria-pressed="true"]')?.textContent).toBe("common.all");
    });

    it("keeps what was typed before the page's code arrived, and opens on it", async () => {
        const page = <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><GlobalSearch /></QueryClientProvider>;
        const container = document.body.appendChild(document.createElement("div"));
        container.innerHTML = renderToString(page);
        const input = container.querySelector("input")!;
        input.focus();
        input.value = "ahmed";

        render(page, { container, hydrate: true });
        await waitFor(() => expect(row("Ahmed Kareem#LF-3")).toBeTruthy(), { timeout: 2000 });
        expect(input.value).toBe("ahmed");
    });

    it("opens deep in a page without throwing it back to its top", () => {
        const focus = vi.spyOn(HTMLElement.prototype, "focus");
        renderSearch();
        fireEvent.keyDown(document, { code: "KeyK", ctrlKey: true });
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
        focus.mockRestore();
    });

    it("stays shut under an open window: it would open behind it", () => {
        const { container } = renderSearch();
        container.setAttribute("aria-hidden", "true");
        fireEvent.keyDown(document, { key: "k", code: "KeyK", ctrlKey: true });
        expect(screen.getByRole("combobox", { hidden: true }).getAttribute("aria-expanded")).toBe("false");
    });
});

describe("the preview beside the list", () => {
    const preview = () => document.querySelector("[data-search-preview]") as HTMLElement;

    it("shows the highlighted order whole without another request, and opens it", async () => {
        H.wide = true;
        H.search.mockResolvedValue([{ ...match("7", "07701112222", "Ahmed Ali", "2026-10-01T10:00:00Z"), city: "Karrada", items: [{ name: "Envoy", quantity: 2, price: 12500 }] }]);
        renderSearch();
        type("LF-7");
        await waitFor(() => expect(preview()?.textContent).toContain("Envoy"), { timeout: 2000 });
        expect(preview().textContent).toContain("Karrada");
        expect(H.search).toHaveBeenCalledTimes(1);
        expect(H.findById).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText("search.openOrder"));
        expect(H.push).toHaveBeenCalledWith("/orders?order=7");
    });

    it("reads an order opened earlier again, so its status is today's", async () => {
        H.wide = true;
        H.findById.mockResolvedValue({ ...match("7", "07701112222", "Ahmed Ali", "2026-10-01T10:00:00Z"), status: "cancelled" });
        H.search.mockResolvedValue([match("7", "07701112222", "Ahmed Ali", "2026-10-01T10:00:00Z")]);
        renderSearch();
        type("LF-7");
        await waitFor(() => expect(preview()?.textContent).toContain("delivered"), { timeout: 2000 });
        fireEvent.click(screen.getAllByRole("option")[0]);
        fireEvent.focus(screen.getByRole("combobox"));
        expect(preview().textContent).not.toContain("delivered");
        await waitFor(() => expect(preview().textContent).toContain("cancelled"));
        expect(H.findById).toHaveBeenCalledTimes(1);
    });

    it("a till sale with no phone offers nobody to write to, and lists each line's worth", async () => {
        H.wide = true;
        H.search.mockResolvedValue([{ ...match("8", "", "", "2026-10-01T10:00:00Z"), source: "shop", items: [{ name: "Envoy", quantity: 2, price: 12500 }] }]);
        H.searchByName.mockResolvedValue([]);
        renderSearch();
        type("LF-8");
        await waitFor(() => expect(preview()?.textContent).toContain("till.history.walkIn"), { timeout: 2000 });
        expect(preview().textContent).toContain("25,000");
        expect(preview().textContent).toContain("search.openOrder");
        expect(preview().textContent).not.toContain("search.whatsapp");
        expect(preview().textContent).not.toContain("customers.drawer.profile");
    });

    it("leaves out what this person may not do", async () => {
        H.wide = true;
        H.auth = { role: "viewer", permissions: [] };
        renderSearch();
        type("ahmed");
        fireEvent.click(screen.getByText("nav.customers"));
        await waitFor(() => expect(preview()?.textContent).toContain("customers.drawer.profile"), { timeout: 2000 });
        expect(preview().textContent).not.toContain("search.newOrderForCustomer");
    });
});
