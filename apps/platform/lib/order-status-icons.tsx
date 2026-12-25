import {
    AlertOctagon,
    ArchiveRestore,
    ArrowLeftRight,
    BadgeCheck,
    CheckCheck,
    CirclePause,
    CircleX,
    Headset,
    LayoutList,
    MapPinCheck,
    PhoneMissed,
    Repeat,
    RotateCcw,
    ShoppingBasket,
    Sparkles,
    ThumbsDown,
    TriangleAlert,
    Truck,
    Undo2,
    type LucideIcon,
} from "lucide-react";
import type { OrderStatusKey } from "@/lib/order-status-labels";
import type { PrimeQueueId } from "@/lib/prime/queues";
import { cn } from "@/lib/utils";

/**
 * The one picture for each order status, used by every place a status shows:
 * card chips, the status row, the change-status menus, the order windows,
 * search, notifications. No two statuses share a picture, so a merchant can
 * tell «تم الاتصال» from «لم يرد», or «مؤكد» from «تم التوصيل», at a glance.
 */
export const ORDER_STATUS_ICONS: Record<OrderStatusKey, LucideIcon> = {
    new: Sparkles,
    pending_checkout: ShoppingBasket,
    contacted: Headset,
    no_response: PhoneMissed,
    confirmed: BadgeCheck,
    in_transit: Truck,
    delivered: MapPinCheck,
    completed: CheckCheck,
    cancelled: CircleX,
    rejected: ThumbsDown,
    return_pending: ArrowLeftRight,
    suspended: CirclePause,
    refund_delivered: ArchiveRestore,
    refund_failed: TriangleAlert,
};

/** Status-row chips that are a group of orders rather than one status. */
const FILTER_CHIP_ICONS: Record<string, LucideIcon> = {
    all: LayoutList,
    refunds: RotateCcw,
    refunded: ArchiveRestore,
    refund_pending: ArrowLeftRight,
    replacements: Repeat,
};

/** The two Prime queues beside the statuses («معالجة», «راجع»). */
export const PRIME_QUEUE_ICONS: Record<PrimeQueueId, LucideIcon> = { fix: AlertOctagon, back: Undo2 };

const ICON_BY_KEY: Partial<Record<string, LucideIcon>> = { ...ORDER_STATUS_ICONS, ...FILTER_CHIP_ICONS };

/** A return order reads by its refund words; it carries the returns picture. */
const RETURN_ICON = RotateCcw;

export function OrderStatusIcon({
    status,
    isReturn = false,
    className,
}: {
    status: string;
    isReturn?: boolean;
    className?: string;
}) {
    const Icon = isReturn ? RETURN_ICON : ICON_BY_KEY[status];
    if (!Icon) return null;
    return <Icon aria-hidden="true" strokeWidth={2.25} className={cn("h-3 w-3 shrink-0", className)} />;
}
