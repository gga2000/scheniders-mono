// apps/platform/lib/notification-kinds.ts
//
// One kind per notification line: what the bell's buttons filter by and what
// the bell counts. The database decides the kind (public.notification_kind,
// migration 20261207013725) and sends it with every row; this mirror is for
// rows that arrive over realtime, before a refetch, and for the tests.
// lib/notification-kinds.test.ts keeps the two lists in step.

export const NOTIFICATION_KINDS = [
    "attention",
    "new_orders",
    "changes",
    "delivery",
    "team",
    "money",
    "other",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const isNotificationKind = (value: unknown): value is NotificationKind =>
    typeof value === "string" && (NOTIFICATION_KINDS as readonly string[]).includes(value);

/** Lines someone has to act on. Same list as public.notification_kind. */
export const ATTENTION_TYPES: ReadonlySet<string> = new Set([
    "inventory.out_of_stock",
    "inventory.low_stock",
    "inventory.low",
    "inventory.bulk_low",
    "inventory.ad_low_stock",
    "order.sla_breached",
    "order.customer_reply",
    "order.shopper_request",
    "prime.returning",
    "prime.cancelled",
    "prime.price_changed",
    "prime.partial",
    "prime.ticket_reply",
    "delivery.export_failed",
    "finance.wallet_empty",
    "finance.wallet_low",
    "wallet.auto_refill_failed",
    "whatsapp.custom_rejected",
    "wholesale.asked",
    "wholesale.differs",
]);

export function notificationKind(type: string, category: string): NotificationKind {
    if (ATTENTION_TYPES.has(type)) return "attention";
    if (type === "order.created" || type === "customer.cart_recovered") return "new_orders";
    if (type === "order.status_changed" || type === "order.updated" || type === "order.bulk_status_changed") {
        return "changes";
    }
    if (type.startsWith("prime.") || type.startsWith("delivery.") || category === "delivery") return "delivery";
    if (category === "chat" || category === "team" || category === "support") return "team";
    if (category === "finance" || type.startsWith("wallet.") || type.startsWith("billing.")) return "money";
    return "other";
}

/**
 * What the bell's number counts: lines that need someone, new orders and team
 * lines. Status changes were 2 of every 3 lines and kept it at 99+. Same rule
 * as public.notification_unread_count().
 */
export const BELL_KINDS: ReadonlySet<NotificationKind> = new Set(["attention", "new_orders", "team"]);

/** Whether an unread line adds one to the bell. Never the reader's own action. */
export function countsOnBell(
    n: { kind: NotificationKind; actor_name: string | null; is_read: boolean },
    me: string | null,
): boolean {
    if (n.is_read || !BELL_KINDS.has(n.kind)) return false;
    const mine = me?.trim();
    return !mine || n.actor_name !== mine;
}
