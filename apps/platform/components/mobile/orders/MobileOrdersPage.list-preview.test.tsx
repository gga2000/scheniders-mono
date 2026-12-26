import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, cleanup } from "@testing-library/react";
import type { Order } from "@/lib/supabase";

/**
 * What the phone's orders page shows where the list goes. While All Orders
 * loads: the newest rows, inert, a strip saying why, and no length. A preview
 * narrowed to nothing is still loading, never "no orders". And without rows:
 * why there are none, and the way out.
 */

const H = vi.hoisted(() => ({
    ctx: {} as Record<string, unknown>,
    mayDelete: true,
    hasAnyOrder: true as boolean | undefined,
    stuck: { stuckIds: [] as string[], state: "ready", retry: () => {} },
    prime: { failed: false, retry: () => {} },
    queuePending: false, waitingPending: false,
}));

vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => H.ctx }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => H.mayDelete }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: { id: "u-1" }, tenantId: "t-1" }) }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));
vi.mock("./MobileOrdersList", () => ({
    MobileOrdersList: ({ orders }: { orders: Order[] }) => (
        <ul data-testid="list">{orders.map((o) => <li key={o.id}>{o.id}</li>)}</ul>
    ),
}));
// The header, the tools and what they say have their own tests.
vi.mock("./orders-header", () => ({ OrdersHeader: ({ listed }: { listed: number | null }) => <p data-testid="listed">{listed ?? "unknown"}</p> }));
vi.mock("./orders-tools", () => ({ OrdersTools: () => null }));
vi.mock("@/components/orders/order-details-modal", () => ({
    OrderDetailsModal: ({ order, onClose, onDelete }: { order: Order; onClose: () => void; onDelete?: unknown }) => (
        <button type="button" data-testid="details" data-can-delete={onDelete !== undefined} onClick={onClose}>{order.id}</button>
    ),
}));
vi.mock("@/components/orders/whatsapp-template-panel", () => ({ WhatsAppTemplatePanel: () => null }));
vi.mock("@/hooks/use-warm-when-quiet", () => ({ useWarmWhenQuiet: () => {} }));
vi.mock("@/hooks/use-stuck-in-transit", () => ({ useStuckInTransit: () => H.stuck }));
vi.mock("@/hooks/use-prime-queues", () => ({ usePrimeQueues: () => H.prime, usePrimeQueuePending: () => H.queuePending }));
vi.mock("@/hooks/use-shop-delivery-habit", () => ({ useShopChargesDelivery: () => false }));
vi.mock("@/hooks/use-tenant-has-orders", () => ({ useTenantHasOrders: () => H.hasAnyOrder }));
vi.mock("@/hooks/use-orders-drill", () => ({ useOrdersDrill: () => {} }));
vi.mock("@/hooks/use-open-order", () => ({ useOpenOrder: (row: Order | null) => row }));
// Orders one after another and the status questions have their own tests.
vi.mock("@/hooks/use-order-run", () => ({ useOrderRun: () => ({ run: null, known: [], openOrder: null, due: [], rest: [] }) }));
vi.mock("./use-phone-status-changes", () => ({ usePhoneStatusChanges: () => ({}) }));
vi.mock("./phone-status-dialogs", () => ({ PhoneStatusDialogs: () => null }));
vi.mock("./run/run-finish", () => ({ RunFinish: () => null }));
vi.mock("@/components/orders/stock-today-on-demand", () => ({ StockTodayDialog: () => null }));
vi.mock("@/components/orders/waiting-orders-line", () => ({ WaitingOrdersLine: () => null }));
vi.mock("@/hooks/use-waiting-before", () => ({ useWaitingBeforePending: () => H.waitingPending }));

import { useOrderStore } from "@/store/use-order-store";
import { MobileOrdersPage } from "./MobileOrdersPage";

const o = (id: string, at: string, extra: Partial<Order> = {}) =>
    ({ id, created_at: at, status: "new", items: [], phone: "07700000000", ...extra }) as unknown as Order;

function context(over: Record<string, unknown>): Record<string, unknown> {
    return {
        heldOrders: [],
        filteredOrders: [],
        fetchOrders: vi.fn(),
        updateOrderStatus: vi.fn(),
        updateOrder: vi.fn(),
        addOrderNote: vi.fn(),
        deleteOrder: vi.fn(),
        checkOrderIdExists: vi.fn(),
        messageTemplates: [],
        filters: { status: "all" },
        setFilters: vi.fn(),
        filtersSettled: true,
        adChannelSummary: { stats: [] },
        adCampaignSummary: { stats: [] },
        pickedCode: null,
        countViewFacts: { ready: false, covered: false, statusIsAll: true, windowIsAll: true, transitReady: true },
        listCovered: false,
        listIsCurrent: true,
        listPreview: null,
        error: null,
        loading: true,
        ordersPending: true,
        isRefreshing: true,
        orderSearch: { active: false, pending: false, isFetching: false, error: null, failure: null, retry: () => {} },
        getCustomerArchivedCount: () => 0,
        getCustomerOrderCount: () => 0,
        hasDuplicates: () => false,
        getDuplicateWindowAlert: () => undefined,
        getConfirmBlockingTwin: () => null,
        exportOrders: vi.fn(),
        ...over,
    };
}

const listed = () => screen.getByTestId("listed").textContent;

beforeEach(() => {
    H.ctx = context({});
    H.mayDelete = true;
    H.hasAnyOrder = true;
    H.stuck = { stuckIds: [], state: "ready", retry: () => {} };
    H.prime = { failed: false, retry: () => {} };
    H.queuePending = false;
    H.waitingPending = false;
});
afterEach(() => {
    cleanup();
    act(() => {
        useOrderStore.getState().resetTransientState();
        useOrderStore.getState().setPrimeQueue(null);
        useOrderStore.getState().setFilterStuckTransit(false);
        useOrderStore.getState().setFilterDueToday(false);
    });
});

describe("MobileOrdersPage list preview", () => {
    it("shows the newest rows inert, with the strip, and no length", () => {
        const rows = [o("n2", "2026-10-20T07:00:00.000Z"), o("n1", "2026-10-20T06:00:00.000Z"), o("cut", "2026-10-20T05:00:00.000Z")];
        H.ctx = context({ listPreview: { rows, newestCutoff: "2026-10-20T05:00:00.000Z" } });
        render(<MobileOrdersPage />);
        expect(screen.getByTestId("list").textContent).toBe("n2n1");
        const wrapper = screen.getByTestId("list").closest("[data-orders-list-preview]");
        expect(wrapper).not.toBeNull();
        expect(wrapper?.hasAttribute("inert")).toBe(true);
        expect(screen.getByTestId("order-list-preview-strip")).toBeTruthy();
        expect(listed()).toBe("unknown");
    });

    it("a preview the filter narrows to nothing is still loading, not empty", () => {
        H.ctx = context({ listPreview: { rows: [], newestCutoff: null } });
        render(<MobileOrdersPage />);
        expect(screen.queryByTestId("list")).toBeNull();
        expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    });

    it("with the risk filter on there is no preview: it waits for the window", () => {
        const rows = [o("n2", "2026-10-20T07:00:00.000Z")];
        H.ctx = context({ listPreview: { rows, newestCutoff: null }, filters: { status: "all", riskLevel: "flagged" } });
        render(<MobileOrdersPage />);
        expect(screen.queryByTestId("order-list-preview-strip")).toBeNull();
        expect(screen.queryByTestId("list")).toBeNull();
    });

    it("once covered: the list, its length, nothing inert", () => {
        const rows = [o("a", "2026-10-20T07:00:00.000Z"), o("b", "2026-10-20T06:00:00.000Z")];
        H.ctx = context({ filteredOrders: rows, listCovered: true, loading: false, ordersPending: false, isRefreshing: false });
        render(<MobileOrdersPage />);
        expect(screen.getByTestId("list").textContent).toBe("ab");
        expect(screen.getByTestId("list").closest("[inert]")).toBeNull();
        expect(screen.queryByTestId("order-list-preview-strip")).toBeNull();
        expect(listed()).toBe("2");
    });
});

describe("MobileOrdersPage without orders", () => {
    const LOADED = { listCovered: true, loading: false, ordersPending: false, isRefreshing: false };
    const TODAY = { status: "all", dateFrom: "2026-12-25", dateTo: "2026-12-25" };
    const shownFor = (over: Record<string, unknown>) => {
        H.ctx = context({ ...LOADED, ...over });
        render(<MobileOrdersPage />);
        return screen.queryByTestId("phone-orders-loading") ? "loading" : document.querySelector("[data-empty-state]")?.getAttribute("data-empty-state");
    };
    const press = (name: string) => act(() => screen.getByRole("button", { name }).click());

    it("a quiet day is not a shop without orders, and every other day is one tap away", () => {
        const setFilters = vi.fn();
        expect(shownFor({ filters: TODAY, setFilters })).toBe("period");
        press("phone.orders.period.showAll");
        expect(setFilters.mock.lastCall?.[0](TODAY)).toEqual({ status: "all", dateFrom: undefined, dateTo: undefined });
    });

    it("a shop that never had an order is told to wait for the first one", () => {
        H.hasAnyOrder = false;
        expect(shownFor({ filters: TODAY })).toBe("noOrders");
    });

    it("a filter that matches nothing says so, whatever the days, and can be dropped", () => {
        const setFilters = vi.fn();
        const filters = { ...TODAY, city: "بغداد" };
        expect(shownFor({ filters, setFilters })).toBe("noResults");
        press("phone.orders.dropAll");
        expect(setFilters.mock.lastCall?.[0](filters).city).toBeUndefined();
    });

    it("rows still on their way are never «no orders»", () => {
        for (const waiting of [{ loading: true }, { ordersPending: true }, { isRefreshing: true }, { listIsCurrent: false }]) {
            expect(shownFor({ filters: TODAY, ...waiting })).toBe("loading");
            cleanup();
        }
    });

    it("a list that did not load says so, and reads again", () => {
        const fetchOrders = vi.fn();
        const error = new Error("boom");
        expect(shownFor({ filters: TODAY, error, fetchOrders })).toBe("failed");
        press("orders.ui.tryAgain");
        expect(fetchOrders).toHaveBeenCalledOnce();
        cleanup();
        // Already trying again.
        expect(shownFor({ filters: TODAY, error, isRefreshing: true })).toBe("loading");
    });

    it("the stuck parcels: loading until they are read, and their own retry when they are not", () => {
        act(() => useOrderStore.getState().setFilterStuckTransit(true));
        H.stuck = { ...H.stuck, state: "loading" };
        expect(shownFor({})).toBe("loading");
        cleanup();
        const retry = vi.fn();
        H.stuck = { ...H.stuck, state: "failed", retry };
        expect(shownFor({})).toBe("failed");
        press("orders.ui.tryAgain");
        expect(retry).toHaveBeenCalledOnce();
    });

    it("a Prime queue with nothing left to do says it is done, and goes back to the list", () => {
        act(() => useOrderStore.getState().setPrimeQueue("fix"));
        expect(shownFor({ filters: TODAY })).toBe("queueDone");
        press("orders.primeQueue.backToList");
        expect(useOrderStore.getState().primeQueue).toBeNull();
        cleanup();
        act(() => useOrderStore.getState().setPrimeQueue("fix"));
        H.queuePending = true;
        expect(shownFor({ filters: TODAY })).toBe("loading");
        cleanup();
        H.prime = { failed: true, retry: () => {} };
        expect(shownFor({ filters: TODAY })).toBe("failed");
    });

    it("the orders from before today: loading, then all answered, and back to the list", () => {
        act(() => useOrderStore.getState().openWaitingBefore());
        H.waitingPending = true;
        expect(shownFor({ filters: TODAY })).toBe("loading");
        cleanup();
        H.waitingPending = false;
        // Leaving the page before closed them.
        act(() => useOrderStore.getState().openWaitingBefore());
        expect(shownFor({ filters: TODAY })).toBe("waitingDone");
        press("orders.primeQueue.backToList");
        expect(useOrderStore.getState().waitingBefore).toBe(false);
    });

    it("a search that found nothing says it looked everywhere; one that did not run leaves the word to the line over the list", () => {
        const search = { active: true, orders: [], pending: false, failure: null, retry: () => {} };
        expect(shownFor({ filters: { ...TODAY, city: "بغداد" }, orderSearch: search })).toBe("notFound");
        expect(screen.queryByRole("button", { name: "phone.orders.dropAll" })).toBeNull();
        cleanup();
        expect(shownFor({ orderSearch: { ...search, pending: true } })).toBe("loading");
        cleanup();
        expect(shownFor({ orderSearch: { ...search, failure: "network" } })).toBeUndefined();
    });
});

describe("MobileOrdersPage open order", () => {
    // A tapped phone alert is /orders?order=<id>: OrderSearchParamSync opens it
    // through the store. The page kept its own copy, so on a phone nothing opened.
    it("shows the order opened from a link, and closing it closes it for good", async () => {
        render(<MobileOrdersPage />);
        expect(screen.queryByTestId("details")).toBeNull();
        act(() => useOrderStore.getState().openOrderDetails(o("tapped", "2026-12-24T07:00:00.000Z")));
        expect((await screen.findByTestId("details")).textContent).toBe("tapped");
        act(() => screen.getByTestId("details").click());
        expect(screen.queryByTestId("details")).toBeNull();
        expect(useOrderStore.getState().isModalOpen).toBe(false);
    });

    it("offers the bin only to who may delete orders", async () => {
        for (const mayDelete of [true, false]) {
            H.mayDelete = mayDelete;
            render(<MobileOrdersPage />);
            act(() => useOrderStore.getState().openOrderDetails(o("tapped", "2026-12-24T07:00:00.000Z")));
            expect((await screen.findByTestId("details")).dataset.canDelete).toBe(String(mayDelete));
            act(() => screen.getByTestId("details").click());
            cleanup();
        }
    });
});
