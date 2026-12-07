import type { Meta, StoryObj } from "@storybook/nextjs";
import { NotificationFeedList } from "@/components/layout/notification-feed-list";
import { LanguageProvider } from "@/components/providers/language-provider";
import { buildFeedSections, firstUnreadBoundary } from "@/lib/notification-feed-sections";
import type { FeedNotification, FeedOrder } from "@/hooks/use-notification-feed";
import { notificationKind } from "@/lib/notification-kinds";

/**
 * The Activity Feed list, at the 480px the dropdown gives it.
 *
 * It used to be one undifferentiated run of rows that re-sorted itself every
 * time a trigger wrote a row — during a bulk status change that is dozens a
 * second. Days are separated now, runs about one order fold into a single row,
 * and the dropdown holds arrivals behind a pill instead of splicing them in.
 */
const midday = (dayOffset: number, hour: number) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
};

/** A test line with the kind and order fields the feed adds (lib/notification-kinds.ts). */
const withKind = (n: Omit<FeedNotification, "kind" | "order"> & Partial<Pick<FeedNotification, "kind" | "order">>): FeedNotification => ({
    ...n,
    kind: n.kind ?? notificationKind(n.type, n.category),
    order: n.order ?? null,
});

const note = (
    over: Partial<FeedNotification> & { id: string; created_at: string },
): FeedNotification => withKind({
    type: "order.status_changed",
    category: "orders",
    actor_name: "WhatsApp Bot",
    actor_avatar: "bot",
    entity_type: "order",
    entity_id: "o1",
    entity_label: "#118653464",
    payload: { old_status: "contacted", new_status: "confirmed" },
    priority: "normal",
    group_key: null,
    is_read: true,
    ...over,
});

/** Shaped after a live afternoon: automation churn, then an employee, then quiet. */
const feed: FeedNotification[] = [
    note({
        id: "n1",
        created_at: midday(0, 14),
        group_key: "order:118653464",
        is_read: false,
    }),
    note({
        id: "n2",
        created_at: midday(0, 13),
        group_key: "order:118653464",
        entity_label: "#118653464",
        payload: { old_status: "abandoned", new_status: "contacted" },
        is_read: false,
    }),
    note({
        id: "n3",
        created_at: midday(0, 12),
        type: "order.bulk_status_changed",
        entity_label: null,
        entity_type: null,
        entity_id: null,
        actor_name: "علي واثق",
        actor_avatar: null,
        payload: { count: 38, new_status: "in_transit" },
        is_read: false,
    }),
    note({
        id: "n4",
        created_at: midday(0, 11),
        type: "inventory.low_stock",
        category: "inventory",
        entity_label: "عطر برسيفيرون",
        payload: { stock: 3 },
        actor_name: "Automation",
        actor_avatar: null,
        priority: "urgent",
    }),
    note({
        id: "n5",
        created_at: midday(-1, 17),
        type: "order.created",
        entity_label: "#7421",
        payload: {},
        actor_name: "Automation",
        actor_avatar: null,
    }),
    note({
        id: "n6",
        created_at: midday(-1, 16),
        type: "chat.mention",
        category: "chat",
        entity_type: "conversation",
        entity_label: null,
        actor_name: "مصطفى",
        actor_avatar: null,
        payload: { preview: "راجع طلب #7421 الزبون غيّر العنوان" },
    }),
    note({
        id: "n7",
        created_at: midday(-4, 10),
        type: "finance.wallet_low",
        category: "finance",
        entity_type: null,
        entity_id: null,
        entity_label: null,
        payload: {},
        actor_name: "Automation",
        actor_avatar: null,
    }),
];

const Panel = ({ items }: { items: FeedNotification[] }) => {
    const sections = buildFeedSections(items);
    return (
        <LanguageProvider>
            <div className="w-[480px] max-h-[640px] overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
                <NotificationFeedList
                    sections={sections}
                    unreadBoundary={firstUnreadBoundary(sections)}
                    openingId={null}
                    onOpen={() => {}}
                    onMarkRead={() => {}}
                    onDismiss={() => {}}
                    onMute={() => {}}
                />
            </div>
        </LanguageProvider>
    );
};

const meta: Meta<typeof Panel> = {
    title: "Notifications/Activity feed",
    component: Panel,
    parameters: { layout: "centered" },
};
export default meta;

type Story = StoryObj<typeof Panel>;

/** Today, yesterday and an older day, each under its own heading. */
export const ThreeDays: Story = {
    args: { items: feed },
};

/** One order's run of updates collapses to a single row with a tally. */
export const FoldedRun: Story = {
    args: { items: feed.slice(0, 2) },
};

/** Nothing unread: no dot, no divider, no accent — the feed goes quiet. */
export const AllRead: Story = {
    args: { items: feed.map((n) => ({ ...n, is_read: true, priority: "normal" })) },
};

/** A stand-in product photo: a bottle on a coloured ground. */
const bottle = (hue: string) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${hue}"/><rect x="15" y="10" width="10" height="22" rx="3" fill="#fff" opacity=".8"/></svg>`)}`;

const order = (over: Partial<FeedOrder>): FeedOrder => ({
    customer: "سارة كريم", city: "الحلة", total: 36750, item: "فيوجن", qty: 1, lines: 1,
    image: bottle("#b45309"), source: "storefront", status: "new", edit: null, ...over,
});

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

/** Round 2 (7 Dec 2026): whose order first, then exactly what happened, and where it is now. */
const orderLines: FeedNotification[] = [
    note({
        id: "r1", created_at: minutesAgo(10), entity_id: "r1", group_key: "order:r1", entity_label: "#4261207023",
        actor_name: "Automation", payload: { old_status: "contacted", new_status: "cancelled" },
        order: order({ status: "cancelled" }),
    }),
    note({
        id: "r2", created_at: minutesAgo(26), type: "order.updated", entity_id: "r2", group_key: "order:r2", entity_label: "#4261207015",
        actor_name: "Automation", actor_avatar: null, payload: {},
        order: order({
            customer: "مصطفى جاسم", city: "البصرة", item: "بيرسيفيرون", lines: 2, total: 92500, image: bottle("#7c3aed"),
            edit: { by: "Storefront", fields: [{ f: "items", old: "بيرسيفيرون", new: "بيرسيفيرون، انفوي" }, { f: "price", old: 73500, new: 92500 }] },
        }),
    }),
    note({
        id: "r3", created_at: minutesAgo(60), type: "order.updated", entity_id: "r3", group_key: "order:r3", entity_label: "#4261204044",
        actor_name: "karrar", actor_avatar: null, payload: {},
        order: order({
            customer: "علي حسين", city: "بغداد", total: 81500, image: bottle("#0f766e"), status: "confirmed",
            edit: { by: "karrar", fields: [
                { f: "items", old: "فيوجن، ويفر", new: "فيوجن" },
                { f: "price", old: 118250, new: 81500 },
                { f: "address", old: "قرب المركز", new: "حي حطين - قرب المركز" },
                { f: "notes", old: null, new: "اتصل بعد العصر" },
            ] },
        }),
    }),
    note({
        id: "r4", created_at: minutesAgo(180), type: "prime.cancelled", category: "delivery", entity_id: "r4", group_key: "order:r4",
        entity_label: "#4261206071", actor_name: "Prime", actor_avatar: null, payload: { customer: "نصير عباس" },
        order: order({ customer: "نصير عباس", city: "الكوت", item: "بيرسيفيرون", total: 44750, image: bottle("#1d4ed8"), status: "in_transit" }),
    }),
];

/** The WhatsApp bot moved two orders in the same hour: one row, and each order says where it is now. */
const botHour: FeedNotification[] = [
    note({
        id: "h1", created_at: minutesAgo(70), entity_id: "h1", entity_label: "#4261207019", is_read: false,
        payload: { old_status: "new", new_status: "contacted" },
        order: order({ customer: "زينب علي", city: "النجف", qty: 2, status: "confirmed", image: bottle("#d97706") }),
    }),
    note({
        id: "h2", created_at: minutesAgo(75), entity_id: "h2", entity_label: "#4261207017", is_read: false,
        payload: { old_status: "new", new_status: "contacted" },
        order: order({ customer: "حسن كاظم", city: "ديالى", item: "انفوي", status: "contacted", image: bottle("#7c3aed") }),
    }),
];

export const OrderLines: Story = {
    // Newest first, as the feed sends them.
    args: { items: [...orderLines, ...botHour].sort((a, b) => b.created_at.localeCompare(a.created_at)) },
};
