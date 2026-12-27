import { afterEach, describe, it, expect, vi, beforeEach } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { NewOrder, Teller } from "@/components/orders/liquid/new-order";

/**
 * The new-order alert used to ride on the order book's realtime channel, and
 * the book was in the root layout, so it fired on every route. With the book
 * mounted per route the alert has its own channel; these hold what it must keep:
 * INSERTs only, the active tenant only, archived rows and unfinished checkouts
 * silent, and no second pop-up when this browser already gets the web push.
 */

type Handler = (payload: { new: unknown }) => void;

const H = vi.hoisted(() => ({
    tenantId: "tenant-1" as string | null,
    channelNames: [] as string[],
    configs: [] as unknown[],
    handlers: [] as Handler[],
    removed: 0,
    notify: vi.fn<(options: { title: string; body: string; tag?: string; requireInteraction?: boolean; onClick?: () => void }) => Promise<void>>(
        async () => {},
    ),
    allowed: true,
    path: "/",
    router: { push: vi.fn() },
    toast: vi.fn<(options: { title: string; description?: string; action?: { label: string; onClick: () => void } }) => string>(() => "1"),
    /** Whether the order can be drawn arriving on this page. */
    showArrival: vi.fn<(order: NewOrder, teller: Teller) => boolean>(() => false),
    subscribed: false,
    status: (() => {}) as (status: string) => void,
    queries: [] as unknown[][][],
    missed: { data: [], count: 0, error: null } as { data: unknown[] | null; count: number | null; error: { message: string } | null },
}));

vi.mock("@/lib/supabase", () => {
    const channel = {
        on(_type: string, config: unknown, handler: Handler) {
            H.configs.push(config);
            H.handlers.push(handler);
            return channel;
        },
        subscribe(onStatus: (status: string) => void) {
            H.status = onStatus;
            return channel;
        },
    };
    return {
        supabase: {
            from: () => {
                const ops: unknown[][] = [];
                H.queries.push(ops);
                const query: Record<string, unknown> = {};
                for (const op of ["select", "eq", "is", "in", "gt", "order"]) {
                    query[op] = (...args: unknown[]) => {
                        ops.push([op, ...args]);
                        return query;
                    };
                }
                query.limit = async (n: number) => {
                    ops.push(["limit", n]);
                    return H.missed;
                };
                return query;
            },
            channel: (name: string) => {
                H.channelNames.push(name);
                return channel;
            },
            removeChannel: async () => {
                H.removed++;
            },
        },
    };
});
vi.mock("@/lib/notification-service", () => ({
    notificationService: { showNotification: H.notify, isEnabled: () => H.allowed },
}));
vi.mock("@/hooks/use-toast", () => ({ toast: H.toast }));
vi.mock("next/navigation", () => ({ useRouter: () => H.router, usePathname: () => H.path }));
// Echoes the key and its values, so the test reads which words were picked.
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: Record<string, string>) =>
            vars ? `${key}(${Object.values(vars).join(",")})` : key,
    }),
    useTextDir: () => "rtl",
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: H.tenantId, user: { id: "me" } }) }));
vi.mock("@/components/orders/liquid/arrivals", () => ({ showArrival: H.showArrival }));
vi.mock("@/components/orders/liquid/loaded", () => ({ warmLiquid: () => {} }));

import { useArrivedOrders } from "@/store/use-arrived-orders";
import { useNewOrderAlerts } from "./use-new-order-alerts";

const queries = new QueryClient();
const refreshed = vi.spyOn(queries, "invalidateQueries");
const open = () => renderHook(() => useNewOrderAlerts(), {
    wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: queries }, children),
});

beforeEach(() => {
    H.tenantId = "tenant-1";
    H.channelNames.length = 0;
    H.configs.length = 0;
    H.handlers.length = 0;
    H.removed = 0;
    H.notify.mockClear();
    H.toast.mockClear();
    H.router.push.mockClear();
    H.allowed = true;
    H.path = "/";
    H.showArrival.mockReset().mockReturnValue(false);
    useArrivedOrders.setState({ count: 0 });
    refreshed.mockClear();
    H.subscribed = false;
    H.queries.length = 0;
    H.missed = { data: [], count: 0, error: null };
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
            getRegistration: async () => ({
                pushManager: { getSubscription: async () => (H.subscribed ? {} : null) },
            }),
        },
    });
});

afterEach(() => {
    vi.useRealTimers();
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("useNewOrderAlerts", () => {
    it("listens for INSERTs on the active tenant's orders only", () => {
        open();
        expect(H.configs).toEqual([
            { event: "INSERT", schema: "public", table: "orders", filter: "tenant_id=eq.tenant-1" },
        ]);
    });

    it("announces a new order with its amount, customer, place and number", async () => {
        open();
        H.handlers[0]({ new: {
            id: "u-1", order_id: "4261207011", customer_name: "Sara", city: "الكرادة",
            price: 34000, status: "new", priority: "urgent", is_archived: false,
        } });
        await flush();
        expect(H.notify).toHaveBeenCalledTimes(1);
        const shown = H.notify.mock.calls[0][0];
        expect(shown.title).toMatch(/^notifications\.popup\.newOrderAmount\(/);
        expect(shown.body).toBe("Sara · الكرادة · #4261207011");
        expect(shown.tag).toBe("order:u-1");
        expect(shown.requireInteraction).toBe(true);
        expect(`${shown.title} ${shown.body}`).not.toMatch(/New Order|\p{Extended_Pictographic}/u);
    });

    it("counts delivery in the amount, and opens the order when pressed", async () => {
        open();
        H.handlers[0]({ new: { id: "u-1", order_id: "42", price: 25000, delivery_fee: 5000, status: "new" } });
        await flush();
        const shown = H.notify.mock.calls[0][0];
        expect(shown.title).toContain("30,000");
        shown.onClick?.();
        expect(H.router.push).toHaveBeenCalledWith("/orders?order=u-1");
    });

    it("says it inside the app where pop-ups are not allowed, but not over the orders list", async () => {
        H.allowed = false;
        const first = open();
        H.handlers[0]({ new: { id: "u-1", order_id: "42", customer_name: "Sara", city: "الكرادة", price: 25000, status: "new" } });
        await flush();
        expect(H.notify).not.toHaveBeenCalled();
        const shown = H.toast.mock.calls[0][0];
        expect(shown.description).toBe("Sara · الكرادة · #42");
        shown.action?.onClick();
        expect(H.router.push).toHaveBeenCalledWith("/orders?order=u-1");
        first.unmount();

        H.toast.mockClear();
        H.path = "/orders";
        open();
        H.handlers[1]({ new: { id: "u-2", order_id: "43", status: "new" } });
        await flush();
        expect(H.toast).not.toHaveBeenCalled();
    });

    it("shows the order arriving, and then says it only once", async () => {
        H.allowed = false;
        H.showArrival.mockReturnValue(true);
        open();
        H.handlers[0]({ new: {
            id: "u-1", order_id: "42", customer_name: " Sara ", city: "الكرادة", price: 25000, delivery_fee: 5000, status: "new",
            entered_by: "someone else", items: [{ product_id: "p" }, { image_url: "https://x/2.webp" }],
        } });
        await flush();
        const [order, teller] = H.showArrival.mock.calls[0];
        expect(order).toEqual({ id: "u-1", name: "Sara", city: "الكرادة", total: 30000, photo: "https://x/2.webp", href: "/orders?order=u-1" });
        expect(H.toast).not.toHaveBeenCalled();

        expect(useArrivedOrders.getState().count).toBe(0);
        teller.landed(2);
        expect(useArrivedOrders.getState().count).toBe(2);
        teller.open("/orders");
        expect(H.router.push).toHaveBeenCalledWith("/orders");
    });

    it("the web push does not keep it from arriving in the app", async () => {
        H.subscribed = true;
        open();
        H.handlers[0]({ new: { id: "u-1", order_id: "42", status: "new", items: "not a list" } });
        await flush();
        expect(H.showArrival).toHaveBeenCalledTimes(1);
        expect(H.showArrival.mock.calls[0][0].photo).toBeNull();
    });

    it("does not show an order to the person who has just typed it, nor what does not ring", () => {
        open();
        H.handlers[0]({ new: { id: "u-1", order_id: "42", status: "new", entered_by: "me" } });
        H.handlers[0]({ new: { id: "u-2", order_id: "43", status: "pending_checkout" } });
        expect(H.showArrival).not.toHaveBeenCalled();
        expect(useArrivedOrders.getState().count).toBe(0);
    });

    it("counts on the menu's Orders button until Orders is opened", () => {
        const { rerender } = open();
        H.handlers[0]({ new: { id: "u-1", order_id: "42", status: "new" } });
        H.handlers[0]({ new: { id: "u-2", order_id: "43", status: "new" } });
        expect(useArrivedOrders.getState().count).toBe(2);
        H.path = "/orders";
        rerender();
        expect(useArrivedOrders.getState().count).toBe(0);
        H.handlers[0]({ new: { id: "u-3", order_id: "44", status: "new" } });
        expect(useArrivedOrders.getState().count).toBe(0);
    });

    it("stays silent for an archived insert, an unfinished checkout and a payload it cannot read", async () => {
        open();
        H.handlers[0]({ new: { order_id: "LF-1002", customer_name: "Sara", is_archived: true } });
        H.handlers[0]({ new: { order_id: "LF-1003", customer_name: "Sara", status: "pending_checkout" } });
        H.handlers[0]({ new: { customer_name: "no order id" } });
        await flush();
        expect(H.notify).not.toHaveBeenCalled();
    });

    it("leaves the order to the web push when this browser has one", async () => {
        H.subscribed = true;
        open();
        H.handlers[0]({ new: { order_id: "LF-1004", customer_name: "Sara", status: "new" } });
        await flush();
        expect(H.notify).not.toHaveBeenCalled();
    });

    it("orders that land together refresh the shop's day and Home once, push or no push", () => {
        vi.useFakeTimers();
        H.subscribed = true;
        const { unmount } = open();
        for (const id of ["LF-1005", "LF-1006", "LF-1007"]) H.handlers[0]({ new: { order_id: id, status: "new" } });
        H.handlers[0]({ new: { order_id: "LF-1008", status: "pending_checkout" } });
        vi.advanceTimersByTime(5_000);
        expect(refreshed.mock.calls).toEqual([
            [{ queryKey: ["shop-day", "tenant-1"] }],
            [{ queryKey: ["dashboard-metrics"], refetchType: "active" }],
        ]);
        H.handlers[0]({ new: { order_id: "LF-1009", status: "new" } });
        unmount();
        vi.advanceTimersByTime(5_000);
        expect(refreshed).toHaveBeenCalledTimes(2);
    });

    it("in a tab nobody looks at, Home is marked old and read later", () => {
        vi.useFakeTimers();
        const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        open();
        H.handlers[0]({ new: { order_id: "LF-1010", status: "new" } });
        vi.advanceTimersByTime(5_000);
        expect(refreshed).toHaveBeenCalledWith({ queryKey: ["dashboard-metrics"], refetchType: "none" });
        hidden.mockRestore();
    });

    it("opens no channel before a tenant is active, and closes it on unmount", () => {
        H.tenantId = null;
        const first = open();
        expect(H.channelNames).toEqual([]);
        first.unmount();

        H.tenantId = "tenant-1";
        const second = open();
        expect(H.channelNames).toHaveLength(1);
        second.unmount();
        expect(H.removed).toBe(1);
    });
});

describe("useNewOrderAlerts after a dropped connection", () => {
    const missed = { id: "u-9", order_id: "4261207099", customer_name: "علي", city: "المنصور", price: 20000, status: "new", is_archived: false, created_at: "2099-01-01T00:00:00Z" };

    it.each(["TIMED_OUT", "CHANNEL_ERROR", "CLOSED"])("%s, then back: announces the one order that came in meanwhile, once", async (drop) => {
        H.missed = { data: [missed], count: 1, error: null };
        open();
        H.status("SUBSCRIBED");
        H.status(drop);
        H.status("SUBSCRIBED");
        await flush();
        expect(H.queries).toHaveLength(1);
        expect(H.queries[0]).toContainEqual(["eq", "tenant_id", "tenant-1"]);
        expect(H.queries[0]).toContainEqual(["limit", 1]);
        expect(H.notify).toHaveBeenCalledTimes(1);
        expect(H.notify.mock.calls[0][0]).toMatchObject({ body: "علي · المنصور · #4261207099", tag: "order:u-9" });

        // The channel saying "subscribed" again without a drop asks for nothing.
        H.status("SUBSCRIBED");
        await flush();
        expect(H.queries).toHaveLength(1);
    });

    it("reads the shop's day and Home again once the connection is back, push or no push", () => {
        vi.useFakeTimers();
        H.subscribed = true;
        open();
        H.status("SUBSCRIBED");
        vi.advanceTimersByTime(5_000);
        expect(refreshed).not.toHaveBeenCalled();
        H.status("CLOSED");
        H.status("SUBSCRIBED");
        vi.advanceTimersByTime(5_000);
        expect(refreshed.mock.calls.map(([asked]) => asked?.queryKey?.[0])).toEqual(["shop-day", "dashboard-metrics"]);
    });

    it("gathers many missed orders into one pop-up", async () => {
        H.missed = { data: [missed], count: 7, error: null };
        open();
        H.status("TIMED_OUT");
        H.status("SUBSCRIBED");
        await flush();
        expect(H.notify).toHaveBeenCalledTimes(1);
        expect(H.notify.mock.calls[0][0].title).toBe("notifications.popup.missed(7)");
    });

    it("asks for nothing on a first, healthy connection, and shows nothing when nothing was missed", async () => {
        open();
        H.status("SUBSCRIBED");
        await flush();
        expect(H.queries).toHaveLength(0);
        H.status("CLOSED");
        H.status("SUBSCRIBED");
        await flush();
        expect(H.queries).toHaveLength(1);
        expect(H.notify).not.toHaveBeenCalled();
    });

    it("a failed catch-up is asked again at the next reconnect", async () => {
        H.missed = { data: null, count: null, error: { message: "timeout" } };
        open();
        H.status("TIMED_OUT");
        H.status("SUBSCRIBED");
        await flush();
        expect(H.notify).not.toHaveBeenCalled();
        H.missed = { data: [missed], count: 1, error: null };
        H.status("SUBSCRIBED");
        await flush();
        expect(H.notify).toHaveBeenCalledTimes(1);
    });
});
