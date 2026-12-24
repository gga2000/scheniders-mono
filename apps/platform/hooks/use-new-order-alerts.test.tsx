import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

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
    notify: vi.fn<(options: { title: string; body: string; tag?: string; requireInteraction?: boolean }) => Promise<void>>(
        async () => {},
    ),
    subscribed: false,
}));

vi.mock("@/lib/supabase", () => {
    const channel = {
        on(_type: string, config: unknown, handler: Handler) {
            H.configs.push(config);
            H.handlers.push(handler);
            return channel;
        },
        subscribe() {
            return channel;
        },
    };
    return {
        supabase: {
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
    notificationService: { showNotification: H.notify },
}));
// Echoes the key and its values, so the test reads which words were picked.
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: Record<string, string>) =>
            vars ? `${key}(${Object.values(vars).join(",")})` : key,
    }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: H.tenantId }) }));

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
    refreshed.mockClear();
    H.subscribed = false;
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
            getRegistration: async () => ({
                pushManager: { getSubscription: async () => (H.subscribed ? {} : null) },
            }),
        },
    });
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

    it("orders that land together refresh the shop's day once, push or no push", () => {
        vi.useFakeTimers();
        H.subscribed = true;
        const { unmount } = open();
        for (const id of ["LF-1005", "LF-1006", "LF-1007"]) H.handlers[0]({ new: { order_id: id, status: "new" } });
        H.handlers[0]({ new: { order_id: "LF-1008", status: "pending_checkout" } });
        vi.advanceTimersByTime(5_000);
        expect(refreshed.mock.calls).toEqual([[{ queryKey: ["shop-day", "tenant-1"] }]]);
        H.handlers[0]({ new: { order_id: "LF-1009", status: "new" } });
        unmount();
        vi.advanceTimersByTime(5_000);
        expect(refreshed).toHaveBeenCalledTimes(1);
        vi.useRealTimers();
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
