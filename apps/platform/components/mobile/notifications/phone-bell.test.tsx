import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { AttentionLine } from "@/hooks/use-notification-center";
import type { FeedNotification } from "@/hooks/use-notification-feed";

const H = vi.hoisted(() => ({
    feed: {} as Record<string, unknown>,
    asked: [] as { filter: string; unreadOnly: boolean; actor: string | null }[],
    lines: [] as unknown[],
    hide: vi.fn(),
    findById: vi.fn(),
    openOrder: vi.fn(),
    push: {} as Record<string, unknown>,
    appDevice: null as string | null,
    router: { push: vi.fn() },
    toastError: vi.fn(),
}));
const t = (key: string, a?: unknown, b?: unknown) => {
    const values = (typeof a === "object" ? a : b) as Record<string, unknown> | undefined;
    return values ? `${key} ${Object.values(values).join(" ")}` : key;
};
const language = { t, language: "ar", setLanguage: () => {} };

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => language, useTextDir: () => "rtl" }));
vi.mock("@/components/providers/language-provider", () => ({ LanguageContext: { Provider: ({ children }: { children: unknown }) => children }, useLanguage: () => language }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (status: string) => `status.${status}` }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({ useFinancialVisibility: () => ({ canReveal: true, revealed: true }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" }, tenantId: "t1" }) }));
vi.mock("@/hooks/use-notification-feed", () => ({
    useNotificationFeed: (query: (typeof H.asked)[number]) => {
        H.asked.push(query);
        return H.feed;
    },
}));
vi.mock("@/hooks/use-notification-center", () => ({
    WAITING_ORDERS: "orders.waiting",
    useNotificationFacets: () => ({ data: { kinds: Object.fromEntries(["attention", "new_orders", "changes", "delivery", "team", "money", "other"].map((kind) => [kind, { total: 1, unread: 0 }])), actors: [{ name: "نور" }, { name: "Automation" }] } }),
    useNotificationAttention: () => ({ lines: H.lines, isLoading: false, hide: H.hide }),
}));
vi.mock("@/hooks/use-notification-push", () => ({ useNotificationPush: () => H.push }));
vi.mock("@/hooks/use-warm-when-quiet", () => ({ useWarmWhenQuiet: () => {} }));
vi.mock("@/hooks/use-title-badge", () => ({ useTitleBadge: () => {} }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
vi.mock("@/lib/android-app-client", () => ({ linkedAppDeviceId: () => H.appDevice }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { findById: H.findById } }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: H.toastError } }));
vi.mock("@/store/use-chat-store", () => ({ useChatStore: () => ({ open: vi.fn() }) }));
vi.mock("@/store/use-support-store", () => ({ useSupportStore: () => vi.fn() }));
vi.mock("@/store/use-order-store", () => {
    const store = { openOrderDetails: H.openOrder, requestOrdersDrill: vi.fn() };
    return { useOrderStore: (pick?: (state: typeof store) => unknown) => (pick ? pick(store) : store) };
});
vi.mock("next/navigation", () => ({ useRouter: () => H.router, usePathname: () => "/orders" }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));

import { PhoneBell } from "./phone-bell";
// Loaded here so no test waits for the bell to fetch it.
import "./phone-bell-sheet";

window.HTMLElement.prototype.scrollTo = (() => {}) as typeof window.HTMLElement.prototype.scrollTo;
vi.stubGlobal("scrollTo", () => {});

const noonToday = new Date().setHours(12, 0, 0, 0);
const note = (id: string, over: Partial<FeedNotification> = {}): FeedNotification => ({
    id,
    type: "order.created",
    kind: "new_orders",
    category: "orders",
    actor_name: "Automation",
    actor_avatar: null,
    entity_type: "order",
    entity_id: `order-${id}`,
    entity_label: `#${id}`,
    payload: {},
    priority: "normal",
    group_key: null,
    is_read: false,
    created_at: new Date(noonToday - 60_000).toISOString(),
    order: { customer: `زبون ${id}`, city: "بغداد", total: 80_000, item: "عود ملكي", qty: 2, lines: 1, image: null, source: "storefront", status: "new", edit: null },
    ...over,
}) as FeedNotification;
const needs = (key: string, over: Partial<AttentionLine> = {}): AttentionLine => ({
    key, type: "inventory.low_stock", id: key, entity_type: "product", entity_id: `product-${key}`, entity_label: key, payload: { stock: 2 }, priority: "high", created_at: new Date(noonToday).toISOString(), ...over,
});

async function openBell() {
    render(<PhoneBell />);
    fireEvent.click(screen.getByTestId("phone-bell-button"));
    return screen.findByTestId("phone-bell");
}
const kind = (id: string) => fireEvent.click(screen.getByTestId("phone-bell-kinds").querySelector(`[data-chip="${id}"]`) as HTMLElement);
const row = (id: string) => screen.getByTestId("phone-bell").querySelector(`[data-line="${id}"]`) as HTMLElement;

beforeEach(() => {
    H.feed = {
        notifications: [], unreadCount: 0, pendingCount: 0, isLoading: false, failed: false, hasMore: false, isLoadingMore: false,
        refresh: vi.fn(), retry: vi.fn(), loadMore: vi.fn(), markAsRead: vi.fn(), markAllAsRead: vi.fn(), dismiss: vi.fn(), clearAll: vi.fn(),
    };
    H.asked.length = 0;
    H.lines = [];
    H.push = { ready: false, availability: "loading", enabled: false, busy: false, onOldAddress: false, toggle: vi.fn() };
    H.appDevice = null;
    for (const spy of [H.hide, H.findById, H.openOrder, H.router.push, H.toastError]) spy.mockReset();
});
afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe("the phone's bell", () => {
    it("says how many wait, and shows what is true now when it opens", async () => {
        H.feed.unreadCount = 120;
        render(<PhoneBell />);
        const button = screen.getByRole("button", { name: "phone.bell.waiting 120" });
        expect(button.textContent).toBe("99+");
        expect(H.feed.refresh).not.toHaveBeenCalled();
        fireEvent.click(button);
        await screen.findByTestId("phone-bell");
        expect(H.feed.refresh).toHaveBeenCalledOnce();
    });

    it("a tapped line is read, opens its order and steps aside", async () => {
        const order = { id: "order-a" };
        H.feed.notifications = [note("a")];
        H.findById.mockResolvedValue(order);
        await openBell();
        expect(row("a").textContent).toContain("80,000");
        fireEvent.click(within(row("a")).getByRole("button", { name: "زبون a" }));
        expect(H.feed.markAsRead).toHaveBeenCalledWith(["a"]);
        await waitFor(() => expect(H.openOrder).toHaveBeenCalledWith(order));
        await waitFor(() => expect(screen.getByTestId("phone-bell-button").getAttribute("aria-expanded")).toBe("false"));
    });

    it("stays open when the order is gone", async () => {
        H.feed.notifications = [note("a")];
        H.findById.mockResolvedValue(null);
        await openBell();
        fireEvent.click(within(row("a")).getByRole("button", { name: "زبون a" }));
        await waitFor(() => expect(H.toastError).toHaveBeenCalled());
        expect(screen.getByTestId("phone-bell-button").getAttribute("aria-expanded")).toBe("true");
    });

    it("one person's moves of an hour are one line; opening it reads them and lists whose orders they were", async () => {
        const move = (id: string) => note(id, { type: "order.status_changed", kind: "changes", actor_name: "نور", payload: { old_status: "new", new_status: "confirmed" } });
        H.feed.notifications = [move("a"), { ...move("b"), is_read: true }, move("c")];
        const sheet = await openBell();
        expect(row("a")).toBeNull();
        fireEvent.click(within(sheet).getByRole("button", { name: /notifications\.msgBulkStatus 3 status\.confirmed/ }));
        expect(H.feed.markAsRead).toHaveBeenCalledWith(["a", "c"]);
        expect(["a", "b", "c"].map((id) => row(id).textContent)).toEqual(["زبون a", "زبون b", "زبون c"].map((name) => expect.stringContaining(name)));
        // Where it stands now, since it has moved on.
        expect(row("a").querySelector("[data-status=new]")).not.toBeNull();
    });

    it("puts the first three that need someone on top; the rest open in their own tab, each with a way to put it aside", async () => {
        const reply = needs("reply", { type: "order.customer_reply", entity_type: "order", entity_id: "order-reply", payload: { customer: "علي", reason: "reply_wants_cancel" } });
        H.lines = [needs("one", { priority: "urgent" }), reply, needs("two"), needs("three")];
        H.feed.notifications = [note("two", { type: "inventory.low_stock", kind: "attention", category: "inventory", order: null }), note("a")];
        H.findById.mockResolvedValue({ id: "order-reply" });
        await openBell();
        const card = screen.getByTestId("phone-bell-needs");
        expect(card.querySelectorAll("[data-needs-key]")).toHaveLength(3);
        expect(within(card).queryByText("phone.bell.hide")).toBeNull();

        fireEvent.click(within(card).getByRole("button", { name: "notifications.needs.more 1" }));
        expect(H.asked.at(-1)?.filter).toBe("attention");
        expect(card.querySelectorAll("[data-needs-key]")).toHaveLength(4);
        // What the card says is not said again under it.
        expect(row("two")).toBeNull();
        expect(row("a")).not.toBeNull();
        fireEvent.click(within(card.querySelector("[data-needs-key=one]") as HTMLElement).getByText("phone.bell.hide"));
        expect(H.hide).toHaveBeenCalledWith(H.lines[0]);

        // The customer's answer has no fix of its own: it opens the order, where the call is.
        fireEvent.click(within(card.querySelector("[data-needs-key=reply]") as HTMLElement).getByRole("button", { name: "notifications.action.open" }));
        await waitFor(() => expect(H.openOrder).toHaveBeenCalledWith({ id: "order-reply" }));
    });

    it("keeps what needs someone off the other kinds and off one person's lines", async () => {
        H.lines = [needs("one")];
        await openBell();
        expect(screen.getByTestId("phone-bell-needs")).toBeDefined();
        kind("changes");
        expect(screen.queryByTestId("phone-bell-needs")).toBeNull();
        kind("all");
        fireEvent.click(screen.getByRole("button", { name: "phone.bell.options" }));
        fireEvent.click(within(await screen.findByTestId("phone-bell-menu")).getByRole("button", { name: "نور" }));
        expect(H.asked.at(-1)).toEqual({ filter: "all", unreadOnly: false, actor: "نور" });
        expect(screen.queryByTestId("phone-bell-needs")).toBeNull();
        fireEvent.click(await screen.findByRole("button", { name: "phone.pill.drop نور" }));
        expect(H.asked.at(-1)?.actor).toBeNull();
    });

    it("holds arrivals behind a button instead of pushing the list down", async () => {
        H.feed.notifications = [note("a")];
        H.feed.pendingCount = 3;
        await openBell();
        vi.mocked(H.feed.refresh as () => void).mockClear();
        fireEvent.click(screen.getByRole("button", { name: "phone.bell.showNew 3" }));
        expect(H.feed.refresh).toHaveBeenCalledOnce();
    });

    it("says why there is nothing: on its way, not loaded, all read, or nothing yet", async () => {
        const says = () => screen.getByTestId("phone-bell").textContent;
        H.feed.isLoading = true;
        await openBell();
        expect(screen.getByTestId("phone-bell-loading")).toBeDefined();
        cleanup();

        H.feed = { ...H.feed, isLoading: false, failed: true };
        await openBell();
        expect(says()).toContain("common.loadFailedTitle");
        fireEvent.click(screen.getByRole("button", { name: "orders.ui.tryAgain" }));
        expect(H.feed.retry).toHaveBeenCalledOnce();
        cleanup();

        H.feed = { ...H.feed, failed: false };
        await openBell();
        expect(says()).toContain("phone.bell.emptyText");
        kind("attention");
        expect(says()).toContain("notifications.needs.allClear");
        kind("changes");
        expect(says()).toContain("notifications.kindEmpty");
    });

    it("offers this phone's pop-ups until they are on or put off, and never inside the Fermi app, which rings by itself", async () => {
        H.push = { ...H.push, ready: true, availability: "ready" };
        await openBell();
        fireEvent.click(within(screen.getByTestId("phone-push-offer")).getByRole("button", { name: "notifications.turnOn.button" }));
        expect(H.push.toggle).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByRole("button", { name: "notifications.turnOn.later" }));
        expect(screen.queryByTestId("phone-push-offer")).toBeNull();
        cleanup();
        await openBell();
        expect(screen.queryByTestId("phone-push-offer")).toBeNull();
        cleanup();
        localStorage.clear();

        H.appDevice = "device";
        await openBell();
        expect(screen.queryByTestId("phone-push-offer")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "phone.bell.options" }));
        expect(within(await screen.findByTestId("phone-bell-menu")).queryByText("phone.bell.thisPhone")).toBeNull();
    });
});
