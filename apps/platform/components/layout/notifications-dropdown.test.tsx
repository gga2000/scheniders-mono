// Regression cover for the two complaints the Activity Feed drew: entries that
// shuffled under the reader, and a wall of rows with nothing separating one day
// from the next.

import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import type { ReactNode } from "react";
import type { FeedNotification } from "@/hooks/use-notification-feed";

const feedState = {
    notifications: [] as FeedNotification[],
    unreadCount: 0,
    pendingCount: 0,
    refresh: vi.fn(),
    isLoading: false,
    hasMore: false,
    isLoadingMore: false,
    loadMore: vi.fn(),
    markAsRead: vi.fn(),
    dismiss: vi.fn(),
    markAllAsRead: vi.fn(),
    clearAll: vi.fn(),
};

// What the bell asked the feed for, newest last (kind button, unread switch).
const feedCalls = vi.hoisted(() => [] as unknown[]);
vi.mock("@/hooks/use-notification-feed", () => ({
    useNotificationFeed: (query: unknown) => {
        feedCalls.push(query);
        return feedState;
    },
}));

// Radix renders through a portal and measures the viewport; neither matters
// here, and the panel's contents are what's under test.
vi.mock("@scheniders/ui/popover", () => ({
    Popover: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    PopoverTrigger: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    PopoverContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/hooks/use-notification-push", () => ({
    useNotificationPush: () => ({ ready: false, availability: "unsupported", enabled: false, busy: false, toggle: vi.fn(), onOldAddress: false }),
}));
vi.mock("@/hooks/use-notification-settings", () => ({
    useNotificationMute: () => ({ mute: vi.fn() }),
}));
vi.mock("@/hooks/use-warm-when-quiet", () => ({ useWarmWhenQuiet: () => {} }));
vi.mock("@/hooks/use-title-badge", () => ({ useTitleBadge: () => {} }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ checked: true, connected: false, branchName: null }) }));
vi.mock("@/store/use-chat-store", () => ({ useChatStore: () => ({ open: vi.fn() }) }));
const orderStore = vi.hoisted(() => ({ openOrderDetails: vi.fn(), requestOrdersDrill: vi.fn() }));
vi.mock("@/store/use-order-store", () => ({
    useOrderStore: (select?: (s: typeof orderStore) => unknown) => (select ? select(orderStore) : orderStore),
}));
vi.mock("@/hooks/use-auth", () => ({
    useAuth: () => ({ user: { id: "u1" }, profile: { display_name: "Ali" }, tenantId: "t1" }),
}));
const center = vi.hoisted(() => ({
    lines: [] as import("@/hooks/use-notification-center").AttentionLine[],
    hide: vi.fn(),
}));
vi.mock("@/hooks/use-notification-center", () => ({
    WAITING_ORDERS: "orders.waiting",
    useNotificationFacets: () => ({ data: undefined }),
    useNotificationAttention: () => ({ lines: center.lines, isLoading: false, hide: center.hide }),
}));
vi.mock("./notification-drawer", () => ({ NotificationDrawer: () => null }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { findById: vi.fn() } }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));
vi.mock("./notification-settings-dialog", () => ({ NotificationSettingsDialog: () => null }));
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
    useRouter: () => router,
    usePathname: () => "/orders",
}));
const language = {
    language: "en" as const,
    setLanguage: () => {},
    t: (key: string, fallback?: unknown, vars?: Record<string, string | number>) => {
        const template = typeof fallback === "string" ? fallback : key;
        const values = typeof fallback === "object" && fallback !== null
            ? (fallback as Record<string, string | number>)
            : vars;
        return values
            ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`))
            : template;
    },
};

// `use-status-label` reads the context directly rather than the hook, so the
// context object has to exist on the mock too.
vi.mock("@/components/providers/language-provider", () => ({
    LanguageContext: { Provider: ({ children }: { children: unknown }) => children },
    useLanguage: () => language,
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => language }));


import { NotificationsDropdown } from "./notifications-dropdown";
// Loaded here so no test waits for the bell to fetch it.
import "./notifications-panel";
import { notificationKind } from "@/lib/notification-kinds";

// Anchored to midday so the fixtures land on the day they are meant to
// whatever hour the suite happens to run at.
const middayToday = () => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d.getTime();
};
const hoursAgo = (hours: number) =>
    new Date(middayToday() - hours * 3_600_000).toISOString();

/** A test line with the kind and order fields the feed adds (lib/notification-kinds.ts). */
const withKind = (n: Omit<FeedNotification, "kind" | "order"> & Partial<Pick<FeedNotification, "kind" | "order">>): FeedNotification => ({
    ...n,
    kind: n.kind ?? notificationKind(n.type, n.category),
    order: n.order ?? null,
});

const note = (over: Partial<FeedNotification> & { id: string; created_at: string }): FeedNotification => withKind({
    type: "order.updated",
    category: "orders",
    actor_name: "WhatsApp Bot",
    actor_avatar: "bot",
    entity_type: "order",
    entity_id: "o1",
    entity_label: "#7421",
    payload: {},
    priority: "normal",
    group_key: null,
    is_read: true,
    ...over,
});

beforeEach(() => {
    cleanup();
    feedState.notifications = [];
    feedState.pendingCount = 0;
    feedState.unreadCount = 0;
    feedState.refresh = vi.fn();
    router.push.mockReset();
});

/** The bell with its panel downloaded. */
async function renderBell() {
    const rendered = render(<NotificationsDropdown />);
    await screen.findByText("notifications.footer");
    return rendered;
}

describe("NotificationsDropdown", () => {
    it("separates the feed into days instead of one undifferentiated run", async () => {
        feedState.notifications = [
            note({ id: "a", created_at: hoursAgo(1) }),
            note({ id: "b", created_at: hoursAgo(30) }),
        ];

        await renderBell();

        expect(screen.getByText("Today")).toBeDefined();
        expect(screen.getByText("Yesterday")).toBeDefined();
    });

    it("keeps a row's DOM node when a newer entry folds into its group", async () => {
        const existing = [
            note({ id: "a", created_at: hoursAgo(1), group_key: "order:1" }),
            note({ id: "b", created_at: hoursAgo(2), group_key: "order:1" }),
        ];
        feedState.notifications = existing;

        const { rerender, container } = await renderBell();
        const before = container.querySelector("[data-group-key]");

        feedState.notifications = [
            note({ id: "c", created_at: hoursAgo(0.5), group_key: "order:1" }),
            ...existing,
        ];
        rerender(<NotificationsDropdown />);
        const after = container.querySelector("[data-group-key]");

        // Same element, not a replacement: React kept the row, so nothing jumps.
        expect(after).toBe(before);
        expect(after?.textContent).toContain("+2 more updates");
    });

    it("shows an hour of status changes as one line that opens to list them", async () => {
        const hourStart = middayToday() - 3 * 3_600_000; // 9:00 local, whole-hour zone
        const at = (min: number) => new Date(hourStart + min * 60_000).toISOString();
        const status = (id: string, min: number, is_read = false) => note({
            id, type: "order.status_changed", created_at: at(min), entity_id: id, entity_label: `#${id}`,
            payload: { old_status: "new", new_status: "confirmed" }, is_read,
        });
        feedState.markAsRead = vi.fn();
        feedState.dismiss = vi.fn();
        feedState.notifications = [
            status("s3", 50),
            note({ id: "x", type: "order.created", created_at: at(40), entity_label: "#900" }),
            status("s2", 30),
            status("s1", 5, true),
        ];

        const { container } = await renderBell();
        const hour = container.querySelector("[data-status-hour]");
        // Who moved them, and to what.
        expect(hour?.textContent).toContain("3 orders moved to Confirmed");
        expect(hour?.textContent).toContain("WhatsApp Bot");
        // Other alerts keep their own line.
        expect(screen.getByText("New order #900 created")).toBeDefined();
        expect(screen.queryByText("Order #s2 status changed")).toBeNull();

        fireEvent.click(screen.getByText("Show 3"));
        expect(screen.getByText("Order #s2 status changed")).toBeDefined();

        fireEvent.click(hour?.querySelector("button[title='notifications.markRead']") as Element);
        expect(feedState.markAsRead).toHaveBeenCalledWith(["s3", "s2"]);
        fireEvent.click(hour?.querySelector("button[title='Dismiss']") as Element);
        expect(feedState.dismiss).toHaveBeenCalledWith(["s3", "s2", "s1"]);
    });

    it("holds new arrivals behind a pill rather than splicing them into the list", async () => {
        feedState.notifications = [note({ id: "a", created_at: hoursAgo(1) })];
        feedState.pendingCount = 7;

        await renderBell();
        const pill = screen.getByText("Show 7 new");
        fireEvent.click(pill);

        expect(feedState.refresh).toHaveBeenCalled();
    });

    it("does not reflow the row when the unread check button appears", async () => {
        // The complaint: marking everything read visibly re-laid-out the list.
        // An unread row carries an extra ✓ button, and while that button sat in
        // the row's flex flow it stole ~28px from a 384px row — enough to push
        // the actor's name and the timestamp onto lines of their own. The
        // buttons are positioned absolutely now, so the text column is the same
        // width whether or not they are there.
        feedState.notifications = [note({ id: "a", created_at: hoursAgo(1), is_read: false })];
        const unread = await renderBell();
        const unreadActions = unread.container.querySelector("[data-group-key] .absolute.top-2");
        const unreadText = unread.container.querySelector("[data-group-key] .flex-1");
        expect(unreadActions).not.toBeNull();
        expect(unreadActions?.querySelector("svg.lucide-check")).not.toBeNull();

        cleanup();
        feedState.notifications = [note({ id: "a", created_at: hoursAgo(1), is_read: true })];
        const read = await renderBell();
        const readActions = read.container.querySelector("[data-group-key] .absolute.top-2");
        const readText = read.container.querySelector("[data-group-key] .flex-1");

        // The ✓ is gone, but the buttons never occupied the text column either way.
        expect(readActions?.querySelector("svg.lucide-check")).toBeNull();
        expect(readText?.className).toBe(unreadText?.className);
        expect(unreadText?.contains(unreadActions!)).toBe(false);
        expect(readText?.contains(readActions!)).toBe(false);
    });

    it("shows no pill when nothing is waiting", async () => {
        feedState.notifications = [note({ id: "a", created_at: hoursAgo(1) })];

        await renderBell();

        expect(screen.queryByText(/Show \d+ new/)).toBeNull();
    });
});

// Fermi B3 part 2: a wallet or renewal line leads to the billing page, and
// straight to the pay form when it asks for money.
describe("NotificationsDropdown billing lines", () => {
    const money = (over: Partial<FeedNotification> & { id: string }) =>
        note({ created_at: hoursAgo(1), category: "finance", actor_name: "Automation", actor_avatar: null, entity_type: "wallet", entity_id: "w1", entity_label: null, ...over });

    it("a low wallet opens the pay form", async () => {
        feedState.notifications = [money({ id: "low", type: "finance.wallet_low", payload: { days: 2, daily: 900 } })];
        await renderBell();
        fireEvent.click(screen.getByText("billing.runway.low"));
        expect(router.push).toHaveBeenCalledWith("/settings?section=billing&pay=1");
    });

    it("a renewal the wallet covers opens the billing page", async () => {
        feedState.notifications = [money({ id: "renew", type: "billing.renewal_soon", entity_type: "subscription", payload: { due_at: hoursAgo(-48), price: 9000, short: 0 } })];
        await renderBell();
        fireEvent.click(screen.getByText("notifications.billing.renewalSoon"));
        expect(router.push).toHaveBeenCalledWith("/settings?section=billing");
    });
});

describe("NotificationsDropdown kind buttons and «يحتاجك»", () => {
    beforeEach(() => {
        cleanup();
        feedState.notifications = [];
        feedState.pendingCount = 0;
        feedCalls.length = 0;
        center.lines = [];
        center.hide = vi.fn();
        router.push = vi.fn();
        orderStore.requestOrdersDrill = vi.fn();
        localStorage.clear();
    });

    const lastQuery = () => feedCalls[feedCalls.length - 1] as { filter: string; unreadOnly: boolean };

    it("asks the feed for the kind picked, and for unread lines only when switched", async () => {
        await renderBell();
        expect(lastQuery()).toEqual({ filter: "all", unreadOnly: false, actor: null });

        fireEvent.click(screen.getByText("notifications.kind.new_orders"));
        expect(lastQuery()).toEqual({ filter: "new_orders", unreadOnly: false, actor: null });

        fireEvent.click(screen.getByText("notifications.unreadOnly"));
        expect(lastQuery()).toEqual({ filter: "new_orders", unreadOnly: true, actor: null });
    });

    it("remembers the button for next time", async () => {
        await renderBell();
        fireEvent.click(screen.getByText("notifications.kind.changes"));
        cleanup();
        await renderBell();
        expect(lastQuery().filter).toBe("changes");
    });

    const line = (key: string, type: string, over: Partial<import("@/hooks/use-notification-center").AttentionLine> = {}) => ({
        key,
        type,
        id: key === "orders.waiting" ? null : key,
        entity_type: null,
        entity_id: null,
        entity_label: null,
        payload: {},
        priority: "high",
        created_at: hoursAgo(1),
        ...over,
    });

    it("puts the first three things that need someone on top of «الكل», each with its button", async () => {
        center.lines = [
            line("orders.waiting", "orders.waiting", { payload: { count: 4, oldest: hoursAgo(3) } }),
            line("n1", "inventory.out_of_stock", { entity_type: "product", entity_id: "p1", entity_label: "Fusion" }),
            line("n2", "prime.cancelled", { entity_type: "order", entity_id: "o9", payload: { customer: "Husam" } }),
            line("n3", "prime.ticket_reply", { payload: { ticket: 12 } }),
        ];
        const { container } = await renderBell();
        expect(container.querySelectorAll("[data-needs-key]")).toHaveLength(3);
        expect(screen.getByText("notifications.needs.more")).toBeDefined();

        // Waiting orders: the orders page shows the new ones (already open here, so no navigation).
        fireEvent.click(screen.getByText("notifications.action.openOrders"));
        expect(orderStore.requestOrdersDrill).toHaveBeenCalledWith("new");
        expect(router.push).not.toHaveBeenCalled();

        // Out of stock: the product's page, and the line counts as read.
        fireEvent.click(screen.getByText("notifications.action.restock"));
        expect(router.push).toHaveBeenCalledWith("/products/p1/edit");
        expect(feedState.markAsRead).toHaveBeenCalledWith("n1");

        fireEvent.click(screen.getByText("notifications.action.openPrime"));
        expect(router.push).toHaveBeenCalledWith("/prime?list=needs");

        // × hides the thing (the hook remembers it).
        fireEvent.click(container.querySelector("[data-needs-key='n2'] button[title='notifications.needs.hide']") as Element);
        expect(center.hide).toHaveBeenCalledWith(expect.objectContaining({ key: "n2" }));

        // "+1" opens «يحتاجك» with every line.
        fireEvent.click(screen.getByText("notifications.needs.more"));
        expect(lastQuery().filter).toBe("attention");
        expect(container.querySelectorAll("[data-needs-key]")).toHaveLength(4);
        fireEvent.click(screen.getByText("notifications.action.reply"));
        expect(router.push).toHaveBeenCalledWith("/prime?tab=tickets&ticket=12");
    });

    it("names the WhatsApp bot as the one who confirmed orders, and Automation elsewhere", async () => {
        const change = (id: string, to: string, min: number) => note({
            id, type: "order.status_changed", created_at: new Date(middayToday() - min * 60_000).toISOString(),
            actor_name: "Automation", entity_id: id, payload: { old_status: "new", new_status: to },
        });
        feedState.notifications = [change("a", "confirmed", 1), change("b", "cancelled", 2)];
        const { container } = await renderBell();
        const [confirmed, cancelled] = Array.from(container.querySelectorAll("[data-group-key^='status:']"));
        expect(confirmed?.textContent).toContain("notifications.actorWhatsApp");
        expect(cancelled?.textContent).toContain("Automation");
        expect(cancelled?.textContent).not.toContain("notifications.actorWhatsApp");
    });

    it("keeps the strip off the other buttons", async () => {
        center.lines = [line("n1", "inventory.out_of_stock", { entity_type: "product", entity_id: "p1" })];
        const { container } = await renderBell();
        expect(container.querySelectorAll("[data-needs-key]")).toHaveLength(1);
        fireEvent.click(screen.getByText("notifications.kind.changes"));
        expect(container.querySelectorAll("[data-needs-key]")).toHaveLength(0);
    });

    it("says a new order the way the orders page does: who, where, what, how much, from where", async () => {
        feedState.notifications = [note({
            id: "o",
            type: "order.created",
            created_at: hoursAgo(1),
            actor_name: "Automation",
            actor_avatar: "bot",
            entity_label: "#4261207022",
            is_read: false,
            order: { customer: "يونس علي", city: "بغداد", total: 44750, item: "Perseviron", qty: 2, lines: 3, image: null, source: "storefront", status: "new", edit: null },
        })];
        const { container } = await renderBell();
        const row = container.querySelector("[data-group-key='o']");
        expect(row?.textContent).toContain("يونس علي");
        expect(row?.textContent).toContain("بغداد");
        expect(row?.textContent).toContain("Perseviron ×2");
        expect(row?.textContent).toContain("notifications.order.moreItems");
        expect(row?.textContent).toContain("44,750");
        expect(row?.textContent).toContain("notifications.source.storefront");
        expect(row?.querySelector("[data-order-number]")?.textContent).toBe("#4261207022");
    });
});
