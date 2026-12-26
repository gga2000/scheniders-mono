"use client";

// How the bell says an order line (notification center round 2, 7 Dec 2026):
// whose order it is first (customer · city), then what happened to it (the
// status move and where it stands now, exactly what an edit changed, what
// Prime said), then what is in it. The list (notification-feed-list.tsx) owns
// the row, the actions and the meta line; this owns the words about the order.

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { ArrowRight, Gift, Pencil, Plus, RefreshCw, ShoppingCart, Truck } from "lucide-react";
import type { ReactNode } from "react";
import type { FeedNotification, FeedOrder } from "@/hooks/use-notification-feed";
import { useLanguage } from "@/components/providers/language-provider";
import { useStatusLabel } from "@/hooks/use-status-label";
import { useOrderFieldValue } from "@/hooks/use-order-field-value";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { editChanges, offerAddOn, SHOPPER_ACTOR, STOREFRONT_ACTOR, type EditChange } from "@/lib/order-edit";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import type { Order } from "@/lib/supabase";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";

/** Prime lines about one parcel, and how each reads (a colour per outcome). */
const PRIME_LINES = {
    "prime.cancelled": { key: "notifications.primeLine.cancelled", tone: "text-rose-700 dark:text-rose-300" },
    "prime.returning": { key: "notifications.primeLine.returning", tone: "text-rose-700 dark:text-rose-300" },
    "prime.partial": { key: "notifications.primeLine.partial", tone: "text-amber-800 dark:text-amber-300" },
    "prime.price_changed": { key: "notifications.primeLine.priceChanged", tone: "text-amber-800 dark:text-amber-300" },
    "prime.delivered": { key: "notifications.primeLine.delivered", tone: "text-teal-800 dark:text-teal-300" },
} as const;

type PrimeLineType = keyof typeof PRIME_LINES;
const isPrimeLine = (type: string): type is PrimeLineType => type in PRIME_LINES;

/** Lines that are about one order and read as one: who, what happened, what is in it. */
const ORDER_LINE_TYPES: ReadonlySet<string> = new Set([
    "order.created", "order.lead", "order.status_changed", "order.updated", ...Object.keys(PRIME_LINES),
]);

/** The line is about one order the reader may see (the feed only sends the order to those who can). */
export function isOrderLine(n: FeedNotification): n is FeedNotification & { order: FeedOrder } {
    return n.order !== null && ORDER_LINE_TYPES.has(n.type);
}

/** The shopper changed it through the store (the thank-you page's offer, for now). */
export const isShopperEdit = (n: FeedNotification) =>
    n.type === "order.updated" && (n.order?.edit?.by === STOREFRONT_ACTOR || n.order?.edit?.by === SHOPPER_ACTOR);

/** Read a string field out of a notification's structured payload. */
export const payloadText = (n: FeedNotification, key: string): string | null => {
    const v = n.payload[key];
    return typeof v === "string" && v.length > 0 ? v : null;
};

/** The badge on the product photo: what kind of line this is, at a glance. */
function badgeFor(n: FeedNotification): { icon: ReactNode; bg: string } {
    if (n.type.startsWith("prime.")) return { icon: <Truck />, bg: "bg-[#315EA8]" };
    if (n.type === "order.created") return { icon: <Plus />, bg: "bg-emerald-500" };
    if (n.type === "order.lead") return { icon: <ShoppingCart />, bg: "bg-gray-500" };
    if (n.type === "order.status_changed") return { icon: <RefreshCw />, bg: "bg-amber-500" };
    if (n.order?.edit && offerAddOn(n.order.edit)) return { icon: <Gift />, bg: "bg-amber-600" };
    return { icon: <Pencil />, bg: "bg-blue-500" };
}

/** md is the computer's row, lg the phone's; sm sits in an opened group and has no badge. */
const PHOTO = {
    lg: { box: "block h-14 w-14", image: "rounded-[17px]", badge: "-bottom-1 -end-1 h-6 w-6 border-[2.5px] [&_svg]:h-3.5 [&_svg]:w-3.5", px: 56 },
    md: { box: "mt-0.5 h-10 w-10", image: "rounded-[10px]", badge: "-bottom-1 -right-1 h-[18px] w-[18px] border-2 [&_svg]:h-2.5 [&_svg]:w-2.5", px: 40 },
    sm: { box: "h-7 w-7 max-md:h-9 max-md:w-9", image: "rounded-md max-md:rounded-[11px]", badge: null, px: 40 },
} as const;

/** The first product's photo, with a small badge for the kind of line. */
export function OrderPhoto({ n, image, size = "md" }: { n: FeedNotification; image: string; size?: keyof typeof PHOTO }) {
    const badge = badgeFor(n);
    const look = PHOTO[size];
    return (
        <span className={cn("relative shrink-0", look.box)}>
            <ThumbImg
                size={look.px}
                src={image}
                alt=""
                className={cn("h-full w-full object-cover border border-[var(--card-border)] bg-[var(--background)]", look.image)}
            />
            {look.badge && (
                <span
                    data-badge=""
                    className={cn(
                        "absolute flex items-center justify-center rounded-full border-[var(--card-bg)] text-white [&_svg]:stroke-[2.6]",
                        look.badge,
                        badge.bg,
                    )}
                >
                    {badge.icon}
                </span>
            )}
        </span>
    );
}

export function StatusPill({ status }: { status: string }) {
    const label = useStatusLabel();
    return (
        <span data-status={status} className={cn(
            "px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shadow-sm",
            "max-md:min-h-[26px] max-md:gap-1.5 max-md:text-[13px] max-md:shadow-none max-md:ring-0",
            getStatusBadgeStyle(status as Order["status"]),
        )}>
            <OrderStatusIcon status={status} className="h-2.5 w-2.5 opacity-80 max-md:h-3.5 max-md:w-3.5" />
            {label(status)}
        </span>
    );
}

/**
 * from → to, and where the order is now when it has moved on since
 * («هسه: مؤكد»), so an old line never reads as the order's state today.
 */
export function StatusMove({ from, to, now, className }: { from: string; to: string; now?: string | null; className?: string }) {
    const { t } = useLanguage();
    const label = useStatusLabel();
    return (
        <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 max-md:gap-x-1.5", className)}>
            <StatusPill status={from} />
            <ArrowRight className="w-3 h-3 text-muted-foreground opacity-50 max-md:h-4 max-md:w-4 rtl:rotate-180" />
            <StatusPill status={to} />
            {now && now !== to && (
                <span
                    data-now={now}
                    className="ml-1 inline-flex items-center gap-1 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-px text-[10px] font-bold text-foreground max-md:ms-0 max-md:min-h-[26px] max-md:px-2.5 max-md:text-[13px]"
                >
                    <span className={cn("h-1.5 w-1.5 rounded-full", getStatusBadgeStyle(now as Order["status"]))} />
                    {t("notifications.now", { status: label(now) })}
                </span>
            )}
        </div>
    );
}

/** "Fusion ×2 +1 more · 36,750 IQD": the first product, how many more, the total. */
export function OrderContents({ order, className }: { order: FeedOrder; className?: string }) {
    const { t } = useLanguage();
    if (!order.item && order.total === null) return null;
    return (
        // On a phone the product's name gives way, never the amount.
        <p className={cn("text-xs text-muted-foreground truncate max-md:flex max-md:whitespace-pre max-md:text-[15px] max-md:leading-[22px]", className)}>
            {order.item && (
                <>
                    <span className="max-md:truncate">{order.item}</span>
                    <span className="max-md:shrink-0">{` ×${order.qty}${order.lines > 1 ? ` ${t("notifications.order.moreItems", { count: order.lines - 1 })}` : ""}`}</span>
                </>
            )}
            {order.item && order.total !== null && <span className="max-md:shrink-0">{" · "}</span>}
            {order.total !== null && (
                <span className="font-semibold text-foreground tabular-nums max-md:shrink-0">{formatIQD(order.total)}</span>
            )}
        </p>
    );
}

const CHIP = "inline-flex min-w-0 max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap max-md:min-h-[26px] max-md:rounded-lg max-md:px-2 max-md:text-[13.5px]";

/** One change of an edit: a product in or out, a quantity, a field before → after. */
function ChangeChip({ change }: { change: EditChange }) {
    const { t } = useLanguage();
    const value = useOrderFieldValue();
    switch (change.kind) {
        case "added":
            return (
                <span data-change="added" className={cn(CHIP, "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/25 dark:text-emerald-300")}>
                    <bdi className="truncate">
                        {change.qty > 1
                            ? t("notifications.edit.addedQty", { item: change.item, qty: change.qty })
                            : t("notifications.edit.added", { item: change.item })}
                    </bdi>
                </span>
            );
        case "removed":
            return (
                <span data-change="removed" className={cn(CHIP, "bg-rose-50 text-rose-800 dark:bg-rose-900/25 dark:text-rose-300")}>
                    <bdi className="truncate">{t("notifications.edit.removed", { item: change.item })}</bdi>
                </span>
            );
        case "qty":
            return (
                <span data-change="qty" className={cn(CHIP, "bg-muted/70 text-foreground")}>
                    <bdi className="truncate font-normal text-muted-foreground">{change.item}</bdi>
                    <span className="text-muted-foreground line-through">×{change.from}</span>
                    <ArrowRight className="h-2.5 w-2.5 shrink-0 text-muted-foreground max-md:h-3.5 max-md:w-3.5 rtl:rotate-180" />
                    <span>×{change.to}</span>
                </span>
            );
        case "field":
            return (
                <span data-change={change.field} className={cn(CHIP, "bg-muted/70 text-foreground")}>
                    <span className="shrink-0 font-normal text-muted-foreground">{t(`orders.history.field.${change.field}`, change.field)}</span>
                    {change.from !== null && (
                        <>
                            <bdi className="min-w-0 truncate font-normal text-muted-foreground line-through">{value(change.field, change.from)}</bdi>
                            <ArrowRight className="h-2.5 w-2.5 shrink-0 text-muted-foreground max-md:h-3.5 max-md:w-3.5 rtl:rotate-180" />
                        </>
                    )}
                    <bdi className="min-w-0 truncate">{value(change.field, change.to)}</bdi>
                </span>
            );
    }
}

/** At most this many changes are named; the rest count toward «+N تغيير». */
const SHOWN_CHANGES = 3;

/** What an edit changed: the offer the shopper took, or each change as a chip. */
function EditSummary({ order }: { order: FeedOrder }) {
    const { t, language } = useLanguage();
    const edit = order.edit;
    if (!edit) {
        // An edit from before the order kept its history, or one the history does not tie to this line.
        return <p className="text-xs font-medium text-foreground max-md:text-[15px]">{t("notifications.edit.changed")}</p>;
    }
    const offer = offerAddOn(edit);
    if (offer) {
        const price = editChanges(edit).find((c): c is Extract<EditChange, { kind: "field" }> => c.kind === "field");
        return (
            <>
                <p data-offer="" className="text-xs font-semibold text-amber-800 dark:text-amber-300 max-md:text-[15px]">
                    <bdi>{t("notifications.edit.offer", { items: offer.items.join(language === "ar" ? "، " : ", ") })}</bdi>
                </p>
                {price && (
                    <div className="flex flex-wrap items-center gap-1">
                        <ChangeChip change={price} />
                        {offer.added !== null && (
                            <span className={cn(CHIP, "bg-amber-50 text-amber-800 tabular-nums dark:bg-amber-900/25 dark:text-amber-300")}>
                                {formatIQDChange(offer.added)}
                            </span>
                        )}
                    </div>
                )}
            </>
        );
    }
    const changes = editChanges(edit);
    const shown = changes.slice(0, SHOWN_CHANGES);
    const more = changes.length - shown.length;
    return (
        <div className="flex flex-wrap items-center gap-1">
            {shown.map((c, i) => <ChangeChip key={i} change={c} />)}
            {more > 0 && (
                <span className={cn(CHIP, "bg-transparent px-1 font-medium text-muted-foreground")}>
                    {t("notifications.edit.more", { count: more })}
                </span>
            )}
        </div>
    );
}

/** What a Prime line says about this parcel, short, in its outcome's colour. */
function PrimeSummary({ n, order }: { n: FeedNotification & { type: PrimeLineType }; order: FeedOrder }) {
    const { t } = useLanguage();
    const line = PRIME_LINES[n.type];
    // «انتقل لـ«تم التوصيل»» only when the order did move; otherwise just what Prime said.
    const moved = order.status === "delivered" || order.status === "completed";
    const key = n.type === "prime.delivered" && !moved ? "notifications.primeLine.deliveredOnly"
        : n.type === "prime.returning" && n.payload?.attempt_failed === true ? "notifications.primeLine.attemptFailed"
        : line.key;
    return <p className={cn("text-xs font-semibold max-md:text-[15px]", line.tone)}>{t(key)}</p>;
}

/** Customer · city, the order's own name in the bell. */
export function OrderWho({ n, order, className }: { n: FeedNotification; order: FeedOrder; className?: string }) {
    const { t } = useLanguage();
    return (
        <span className={cn("block text-sm text-foreground font-semibold truncate", className)}>
            <bdi>{order.customer ?? n.entity_label ?? t("notifications.kind.new_orders")}</bdi>
            {order.city && <span className="font-normal text-muted-foreground"> · <bdi>{order.city}</bdi></span>}
        </span>
    );
}

/** What happened to the order: the status move, what an edit changed, what Prime said. A new order has nothing to say here. */
export function OrderLineWhat({ n }: { n: FeedNotification & { order: FeedOrder } }) {
    const { t } = useLanguage();
    const order = n.order;
    const from = payloadText(n, "old_status");
    const to = payloadText(n, "new_status");
    return (
        <>
            {n.type === "order.status_changed" && from && to && (
                <StatusMove from={from} to={to} now={order.status} />
            )}
            {n.type === "order.lead" && <p className="text-xs font-semibold text-muted-foreground max-md:text-[15px]">{t("notifications.lead")}</p>}
            {n.type === "order.updated" && <EditSummary order={order} />}
            {isPrimeLine(n.type) && <PrimeSummary n={n as FeedNotification & { type: PrimeLineType }} order={order} />}
        </>
    );
}

/** The body of an order line: who, what happened, what is in it. */
export function OrderLineBody({ n }: { n: FeedNotification & { order: FeedOrder } }) {
    return (
        <div className="flex min-w-0 flex-col gap-1">
            <OrderWho n={n} order={n.order} />
            <OrderLineWhat n={n} />
            {n.type !== "order.updated" && <OrderContents order={n.order} />}
        </div>
    );
}
