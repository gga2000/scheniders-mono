import { useState } from "react";
import {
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
    type LucideIcon,
} from "lucide-react";
import type { OrderStatusKey } from "@/lib/order-status-labels";
import { cn } from "@/lib/utils";
import "./order-status-icons.css";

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

const ICON_BY_KEY: Partial<Record<string, LucideIcon>> = { ...ORDER_STATUS_ICONS, ...FILTER_CHIP_ICONS };

/** A return order reads by its refund words; it carries the returns picture. */
const RETURN_ICON = RotateCcw;

/** The picture of a status. When the status changes while it is on the page, the new picture plays once (order-status-icons.css). */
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
    const shows = isReturn ? "return" : status;
    const [seen, setSeen] = useState(shows);
    const [changes, setChanges] = useState(0);
    if (seen !== shows) {
        setSeen(shows);
        setChanges(changes + 1);
    }
    if (!Icon) return null;
    return <Icon key={shows} aria-hidden="true" data-status-icon={shows} data-turn={changes % 2} strokeWidth={2.25} className={cn("h-3 w-3 shrink-0", changes > 0 && "status-plays", className)} />;
}
