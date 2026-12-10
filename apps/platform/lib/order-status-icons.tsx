import {
    ArchiveRestore,
    BadgeCheck,
    Ban,
    CheckCheck,
    CirclePause,
    Inbox,
    LayoutList,
    PackageCheck,
    PackageX,
    PhoneOutgoing,
    PhoneMissed,
    Repeat,
    RotateCcw,
    ShoppingCart,
    TriangleAlert,
    Truck,
    Undo2,
    type LucideIcon,
} from "lucide-react";
import type { OrderStatusKey } from "@/lib/order-status-labels";
import { cn } from "@/lib/utils";

/**
 * The one picture for each order status, used by every place a status shows:
 * card chips, the status row, the change-status menus, the order windows,
 * search, notifications. No two statuses share a picture, so a merchant can
 * tell «تم الاتصال» from «لم يرد», or «مؤكد» from «تم التوصيل», at a glance.
 */
export const ORDER_STATUS_ICONS: Record<OrderStatusKey, LucideIcon> = {
    new: Inbox,
    pending_checkout: ShoppingCart,
    contacted: PhoneOutgoing,
    no_response: PhoneMissed,
    confirmed: BadgeCheck,
    in_transit: Truck,
    delivered: PackageCheck,
    completed: CheckCheck,
    cancelled: Ban,
    rejected: PackageX,
    return_pending: Undo2,
    suspended: CirclePause,
    refund_delivered: ArchiveRestore,
    refund_failed: TriangleAlert,
};

/** Status-row chips that are a group of orders rather than one status. */
const FILTER_CHIP_ICONS: Record<string, LucideIcon> = {
    all: LayoutList,
    refunds: RotateCcw,
    refunded: ArchiveRestore,
    refund_pending: Undo2,
    replacements: Repeat,
};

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
