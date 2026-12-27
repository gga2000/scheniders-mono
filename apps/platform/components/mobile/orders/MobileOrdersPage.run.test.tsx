import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Order } from "@/lib/supabase";
import type { OrderSheetRun } from "@/components/orders/order-details/use-order-details-model";

/**
 * Orders called one after another on the phone's orders page, and the status
 * questions around them: the real run and the real rules, with stand-ins for
 * the list, the open order and the dialogs.
 */

const H = vi.hoisted(() => ({
    ctx: {} as Record<string, unknown>,
    waiting: [] as unknown[],
    customerOrders: [] as unknown[],
    toasts: [] as { title: string; description?: string; undo?: () => void }[],
}));

vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => H.ctx }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join("/")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1", session: {}, clientReady: true, role: "admin", permissions: [] }) }));
vi.mock("@/hooks/orders-list-coverage", () => ({ useOrdersListSettledOnce: () => true }));
vi.mock("@/hooks/use-auto-no-response", () => ({ resolveStaleContacted: (rows: unknown[]) => rows }));
vi.mock("@/lib/repositories/order-repository", () => ({
    orderRepository: {
        findWaiting: vi.fn(async () => H.waiting),
        findById: vi.fn(async () => null),
        findCustomerOrders: vi.fn(async () => H.customerOrders),
    },
}));
vi.mock("@/hooks/use-toast", () => {
    const say = (title: string, extras?: { description?: string; action?: { onClick: () => void } }) => {
        H.toasts.push({ title, description: extras?.description, undo: extras?.action?.onClick });
    };
    return { toast: { success: say, error: say } };
});
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" }, balooDigits: { variable: "" } }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-shield-excuse", () => ({ useSetShieldExcused: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("@/hooks/use-shop-delivery-habit", () => ({ useShopChargesDelivery: () => false }));
vi.mock("@/hooks/use-tenant-has-orders", () => ({ useTenantHasOrders: () => true }));
vi.mock("@/hooks/use-orders-drill", () => ({ useOrdersDrill: () => {} }));
vi.mock("@/components/ui/financial-value", () => ({ FinancialValue: ({ amount }: { amount: number }) => <span data-testid="confirmed-total">{amount}</span> }));

vi.mock("./MobileOrdersList", () => ({
    MobileOrdersList: ({ orders, onOpenStatus }: { orders: Order[]; onOpenStatus: (order: Order) => void }) => (
        <ul>{orders.map((order) => <li key={order.id}><button type="button" onClick={() => onOpenStatus(order)}>card {order.id}</button></li>)}</ul>
    ),
}));
vi.mock("./order-status-sheet", () => ({
    OrderStatusSheet: ({ open, onPick }: { open: boolean; onPick: (status: Order["status"]) => void }) =>
        (open ? <><button type="button" onClick={() => onPick("confirmed")}>pick confirmed</button><button type="button" onClick={() => onPick("cancelled")}>pick cancelled</button></> : null),
}));
vi.mock("@/components/orders/cancellation-reason-dialog", () => ({
    CancellationReasonDialog: ({ open, onConfirm }: { open: boolean; onConfirm: (reason: string, reasonId: string, ourFault: boolean) => void }) =>
        (open ? <button type="button" onClick={() => onConfirm("غالي", "r1", false)}>give a reason</button> : null),
}));
vi.mock("@/components/orders/duplicate-confirm-dialog", () => ({
    DuplicateConfirmDialog: ({ open, onConfirmAnyway }: { open: boolean; onConfirmAnyway: () => void }) =>
        (open ? <button type="button" onClick={onConfirmAnyway}>confirm anyway</button> : null),
}));
vi.mock("@/components/orders/stock-shortfall-dialog", () => ({ StockShortfallDialog: () => null }));
vi.mock("@/components/orders/order-details-modal", () => ({
    OrderDetailsModal: ({ order, onClose, onStatusUpdate, onDelete, run }: {
        order: Order;
        onClose: () => void;
        onStatusUpdate: (id: string, status: Order["status"]) => Promise<{ success: boolean; held?: boolean }>;
        onDelete: (id: string) => Promise<unknown>;
        run?: OrderSheetRun;
    }) => (
        <section aria-label="open order">
            {run?.progress}
            <h2 data-testid="open">{order.id}</h2>
            <button type="button" onClick={() => void onStatusUpdate(order.id, "confirmed")}>confirm</button>
            <button type="button" onClick={() => void onStatusUpdate(order.id, "no_response")}>no answer</button>
            <button type="button" onClick={() => void onDelete(order.id)}>delete</button>
            <button type="button" onClick={onClose}>close</button>
            {run && <button type="button" onClick={run.onNext}>{run.waiting ? "leave for later" : "next order"}</button>}
        </section>
    ),
}));
vi.mock("./orders-header", () => ({ OrdersHeader: () => null }));
vi.mock("./orders-tools", () => ({ OrdersTools: () => null }));
vi.mock("@/components/orders/whatsapp-template-panel", () => ({ WhatsAppTemplatePanel: () => null }));
vi.mock("@/hooks/use-stuck-in-transit", () => ({ useStuckInTransit: () => ({ stuckIds: [], state: "ready" }) }));
vi.mock("@/hooks/use-prime-queues", () => ({ usePrimeQueues: () => ({ failed: false }), usePrimeQueuePending: () => false }));
vi.mock("@/components/orders/orders-blacklist-note", () => ({ OrdersBlacklistNote: () => null }));
vi.mock("@/components/orders/stock-today-on-demand", () => ({ StockTodayDialog: () => null }));

import { orderRunKeys } from "@/hooks/use-orders-query";
import { orderRepository } from "@/lib/repositories/order-repository";
import { useOrderStore } from "@/store/use-order-store";
import { MobileOrdersPage } from "./MobileOrdersPage";

// framer-motion measures the page while a sheet leaves; jsdom cannot scroll back.
vi.stubGlobal("scrollTo", () => {});

const DAY = 24 * 60 * 60 * 1000;
const phone = (n: number) => `0770000000${n}`;
const order = (id: string, daysAgo: number, extra: Partial<Order> = {}) => ({
    id,
    order_id: `4261${id}`,
    customer_name: `زبون ${id}`,
    created_at: new Date(Date.now() - daysAgo * DAY).toISOString(),
    status: "new",
    phone: phone(Number(id)),
    items: [],
    price: 10_000,
    ...extra,
}) as unknown as Order;

type Saved = { success: boolean; error?: string };
let saves: { id: string; status: string; reasonId?: string; done: (result: Saved) => void }[];

function show(over: Record<string, unknown> = {}, counted?: number) {
    H.ctx = {
        heldOrders: [],
        filteredOrders: [],
        fetchOrders: vi.fn(),
        updateOrderStatus: vi.fn((id: string, status: string, _reason?: string, reasonId?: string) =>
            new Promise<Saved>((resolve) => { saves.push({ id, status, reasonId, done: resolve }); })),
        updateOrder: vi.fn(),
        deleteOrder: vi.fn(async () => ({ success: true })),
        checkOrderIdExists: vi.fn(),
        messageTemplates: [],
        filters: { status: "all" },
        filtersSettled: true,
        setFilters: vi.fn(),
        adChannelSummary: { stats: [] },
        adCampaignSummary: { stats: [] },
        pickedCode: null,
        countViewFacts: { ready: true, covered: true, statusIsAll: true, windowIsAll: true, transitReady: true },
        listCovered: true,
        listIsCurrent: true,
        listPreview: null,
        error: null,
        loading: false,
        ordersPending: false,
        isRefreshing: false,
        orderSearch: { active: false, orders: [] },
        getCustomerArchivedCount: () => 0,
        getCustomerOrderCount: () => 1,
        hasDuplicates: () => false,
        getDuplicateWindowAlert: () => undefined,
        getConfirmBlockingTwin: () => undefined,
        exportOrders: vi.fn(),
        ...over,
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    if (counted !== undefined) client.setQueryData(orderRunKeys.counted("t1", "new"), counted);
    return render(<QueryClientProvider client={client}><MobileOrdersPage /></QueryClientProvider>);
}

const open = () => screen.queryByTestId("open")?.textContent;
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
const saved = (at: number, result: Saved = { success: true }) => act(async () => { saves[at].done(result); });
/** The start line shows once the waiting orders are read. */
const startRun = async () => {
    const start = await screen.findByTestId("phone-run-start");
    await act(async () => { fireEvent.click(start); });
};

beforeEach(() => {
    saves = [];
    H.toasts = [];
    H.customerOrders = [];
    // Two of today's orders are on the list; an older one waits on a day the list does not show.
    H.waiting = [order("1", 3), order("2", 1), order("3", 0)];
});
afterEach(() => {
    cleanup();
    act(() => useOrderStore.getState().resetTransientState());
});

describe("orders called one after another", () => {
    it("says how many wait only once that is known: from the server's count, then from the orders themselves", async () => {
        let read: (rows: unknown[]) => void = () => {};
        const pending = () => new Promise<Order[]>((resolve) => { read = resolve as typeof read; });
        vi.mocked(orderRepository.findWaiting).mockImplementationOnce(pending);
        // Two of today's are on the list; how many wait on other days is not read yet.
        show({ heldOrders: [order("2", 0), order("3", 0)] });
        expect(screen.queryByTestId("phone-run-start")).toBeNull();
        cleanup();

        vi.mocked(orderRepository.findWaiting).mockImplementationOnce(pending);
        show({ heldOrders: [order("2", 0), order("3", 0)] }, 4);
        expect(screen.getByTestId("phone-run-start").textContent).toContain("4");
        await act(async () => { read(H.waiting); });
        await waitFor(() => expect(screen.getByTestId("phone-run-start").textContent).toContain("3"));
    });

    it("counts every order that waits, opens the longest wait first, and moves on with each answer before it is saved", async () => {
        show();
        expect((await screen.findByTestId("phone-run-start")).textContent).toContain("3");
        await startRun();
        expect(open()).toBe("1");
        expect(screen.getByTestId("phone-run-progress").textContent).toContain("1/3");

        await press("confirm");
        expect(saves.map(({ id, status }) => [id, status])).toEqual([["1", "confirmed"]]);
        expect(open()).toBe("2");
        expect(screen.getByTestId("phone-run-progress").textContent).toContain("2/3");

        await press("no answer");
        await press("confirm");
        await waitFor(() => expect(open()).toBeUndefined());
        const finish = screen.getByTestId("phone-run-finish");
        expect(finish.textContent).toContain("phone.run.done");
        expect(screen.getByTestId("confirmed-total").textContent).toBe("20000");
        await press("phone.run.close");
        await waitFor(() => expect(screen.queryByTestId("phone-run-finish")).toBeNull());
        expect(screen.getByTestId("phone-run-start")).toBeTruthy();
    });

    it("an answer that was not saved comes back at the end, not in front of the order open now", async () => {
        show();
        await startRun();
        await press("confirm");
        await saved(0, { success: false, error: "offline" });
        expect(open()).toBe("2");
        await press("confirm");
        await press("confirm");
        await waitFor(() => expect(open()).toBeUndefined());
        expect(screen.getByTestId("phone-run-finish").textContent).toContain("phone.run.pause");
        await press("phone.run.again");
        expect(open()).toBe("1");
    });

    it("an order left for later waits for the end, and closing an order ends the run", async () => {
        show();
        await startRun();
        await press("leave for later");
        expect(open()).toBe("2");
        await press("close");
        await waitFor(() => expect(open()).toBeUndefined());
        expect(screen.queryByTestId("phone-run-finish")).toBeNull();
    });

    it("a deleted order makes room for the next", async () => {
        show();
        await startRun();
        await press("delete");
        await waitFor(() => expect(open()).toBe("2"));
        expect(screen.getByTestId("phone-run-progress").textContent).toContain("1/2");
    });

    it("Home's button opens the first order as soon as the page is there; one order alone needs no summary", async () => {
        H.waiting = [order("7", 2, { status: "contacted" })];
        act(() => useOrderStore.getState().requestOrderRun("contacted"));
        show();
        await waitFor(() => expect(open()).toBe("7"));
        expect(useOrderStore.getState().orderRunRequest).toBeNull();
        await press("confirm");
        await waitFor(() => expect(open()).toBeUndefined());
        expect(screen.queryByTestId("phone-run-finish")).toBeNull();
    });

    it("says there is nothing to call when the orders were answered elsewhere", async () => {
        H.waiting = [];
        act(() => useOrderStore.getState().requestOrderRun("new"));
        show();
        await waitFor(() => expect(H.toasts.map((toast) => toast.title)).toEqual(["phone.run.none"]));
        expect(open()).toBeUndefined();
    });

    it("asks about a customer whose other order is already on its way, also for a day the list never loaded", async () => {
        H.customerOrders = [order("9", 2, { status: "confirmed", phone: phone(1) })];
        show();
        await startRun();
        await waitFor(() => expect(orderRepository.findCustomerOrders).toHaveBeenCalledWith("t1", expect.stringContaining("770000")));
        await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
        await press("confirm");
        expect(saves).toHaveLength(0);
        expect(open()).toBe("1");
        await press("confirm anyway");
        expect(saves.map(({ id }) => id)).toEqual(["1"]);
        expect(open()).toBe("2");
        await saved(0);
        expect(H.toasts.at(-1)?.title).toBe("زبون 1");
        // Undo brings that order back on screen.
        await act(async () => { H.toasts.at(-1)?.undo?.(); });
        expect(saves.at(-1)).toMatchObject({ id: "1", status: "new" });
        expect(open()).toBe("1");
    });
});

describe("the line that starts them", () => {
    it("is there only over the whole list, and only for orders that wait for a call", async () => {
        const start = () => screen.queryByTestId("phone-run-start");
        show();
        await waitFor(() => expect(start()).not.toBeNull());
        for (const filters of [{ status: "delivered" }, { status: "all", city: "بغداد" }]) {
            cleanup();
            show({ filters });
            await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
            expect(start()).toBeNull();
        }
        cleanup();
        show({ orderSearch: { active: true, orders: [], pending: false, failure: null } });
        await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
        expect(start()).toBeNull();
    });
});

describe("a status picked on a card", () => {
    const listed = [order("4", 0)];

    it("is saved, told by the customer's name, and can be undone", async () => {
        show({ heldOrders: listed, filteredOrders: listed });
        await press("card 4");
        await press("pick confirmed");
        await saved(0);
        expect(H.toasts).toMatchObject([{ title: "زبون 4" }]);
        await act(async () => { H.toasts[0].undo?.(); });
        expect(saves.map(({ id, status }) => [id, status])).toEqual([["4", "confirmed"], ["4", "new"]]);
    });

    it("a cancelled one asks why, and the reason is saved with its id", async () => {
        show({ heldOrders: listed, filteredOrders: listed });
        await press("card 4");
        await press("pick cancelled");
        expect(saves).toHaveLength(0);
        await press("give a reason");
        expect(saves).toMatchObject([{ id: "4", status: "cancelled", reasonId: "r1" }]);
    });
});
