import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, cleanup } from "@testing-library/react";
import type { Order } from "@/lib/supabase";

/**
 * The mobile orders screen while All Orders loads: the newest rows, inert, a
 * strip saying why, and "—" where the list's length goes. A preview narrowed
 * to nothing shows the loading state, never "no orders".
 */

const H = vi.hoisted(() => ({ ctx: {} as Record<string, unknown>, mayDelete: true }));

vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => H.ctx }));
vi.mock("@/components/layout/dashboard-layout", () => ({ useSidebar: () => ({ setMobileMenuOpen: vi.fn() }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => H.mayDelete }) }));
vi.mock("./MobileOrdersList", () => ({
    MobileOrdersList: ({ orders }: { orders: Order[] }) => (
        <ul data-testid="list">{orders.map((o) => <li key={o.id}>{o.id}</li>)}</ul>
    ),
}));
vi.mock("./MobileSearchModal", () => ({ MobileSearchModal: () => null }));
vi.mock("./MobileFilterModal", () => ({ MobileFilterModal: () => null }));
vi.mock("@/components/orders/order-details-modal", () => ({
    OrderDetailsModal: ({ order, onClose, onDelete }: { order: Order; onClose: () => void; onDelete?: unknown }) => (
        <button type="button" data-testid="details" data-can-delete={onDelete !== undefined} onClick={onClose}>{order.id}</button>
    ),
}));
vi.mock("@/components/orders/whatsapp-template-panel", () => ({ WhatsAppTemplatePanel: () => null }));
vi.mock("@/components/orders/sticky-filter-bar", () => ({ StickyFilterBar: () => null }));
vi.mock("@/components/orders/ad-channel-filter", () => ({ AdChannelFilter: () => null }));
vi.mock("@/components/orders/auto-send-toggle", () => ({ AutoSendToggle: () => null }));
vi.mock("@/components/orders/order-search-banner", () => ({ OrderSearchBanner: () => null }));
vi.mock("@/components/orders/duplicate-confirm-dialog", () => ({ DuplicateConfirmDialog: () => null }));
vi.mock("@/hooks/use-duplicate-dispatch-guard", () => ({
    useDuplicateDispatchGuard: () => ({ holdStatusChange: () => false, dialogProps: {} }),
}));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-shop-delivery-habit", () => ({ useShopChargesDelivery: () => false }));
vi.mock("@/hooks/use-stock-shortfall-guard", () => ({
    useStockShortfallGuard: () => ({ holdStatusChange: () => false, dialogProps: {} }),
}));
vi.mock("@/components/orders/stock-shortfall-dialog", () => ({ StockShortfallDialog: () => null }));
vi.mock("@/components/orders/stock-today-dialog", () => ({ StockTodayDialog: () => null }));

import { useOrderStore } from "@/store/use-order-store";
import { MobileOrdersPage } from "./MobileOrdersPage";

const o = (id: string, at: string, extra: Partial<Order> = {}) =>
    ({ id, created_at: at, status: "new", items: [], phone: "07700000000", ...extra }) as unknown as Order;

function context(over: Record<string, unknown>): Record<string, unknown> {
    return {
        orders: [],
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
        statusCounts: {},
        adChannelSummary: { total: 0, channels: [] },
        countViewFacts: { ready: false, covered: false, statusIsAll: true, windowIsAll: true, transitReady: true },
        listCovered: false,
        listPreview: null,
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

const badge = () => screen.getByTitle("orders.mobile.clear").textContent;

beforeEach(() => {
    H.ctx = context({});
});
afterEach(cleanup);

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
        expect(badge()).toBe("—");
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
        expect(badge()).toBe("2");
    });

    it("lists every order of the window, however many", () => {
        const rows = Array.from({ length: 120 }, (_, i) => o(`o${i}`, new Date(Date.UTC(2026, 9, 20) - i * 60_000).toISOString()));
        H.ctx = context({ filteredOrders: rows, listCovered: true, loading: false, ordersPending: false, isRefreshing: false });
        render(<MobileOrdersPage />);
        expect(screen.getByTestId("list").querySelectorAll("li")).toHaveLength(120);
        expect(badge()).toBe("120");
    });
});

describe("MobileOrdersPage open order", () => {
    // A tapped phone alert is /orders?order=<id>: OrderSearchParamSync opens it
    // through the store. The page kept its own copy, so on a phone nothing opened.
    it("shows the order opened from a link, and closing it closes it for good", () => {
        render(<MobileOrdersPage />);
        expect(screen.queryByTestId("details")).toBeNull();
        act(() => useOrderStore.getState().openOrderDetails(o("tapped", "2026-12-24T07:00:00.000Z")));
        expect(screen.getByTestId("details").textContent).toBe("tapped");
        act(() => screen.getByTestId("details").click());
        expect(screen.queryByTestId("details")).toBeNull();
        expect(useOrderStore.getState().isModalOpen).toBe(false);
    });

    it("offers the bin only to who may delete orders", () => {
        for (const mayDelete of [true, false]) {
            H.mayDelete = mayDelete;
            render(<MobileOrdersPage />);
            act(() => useOrderStore.getState().openOrderDetails(o("tapped", "2026-12-24T07:00:00.000Z")));
            expect(screen.getByTestId("details").dataset.canDelete).toBe(String(mayDelete));
            act(() => screen.getByTestId("details").click());
            cleanup();
        }
        H.mayDelete = true;
    });
});
