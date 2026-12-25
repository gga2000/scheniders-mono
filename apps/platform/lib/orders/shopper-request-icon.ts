import { ArrowLeftRight, Ban, CalendarClock, MessageSquareWarning, type LucideIcon } from "lucide-react";
import type { ShopperRequestKind } from "@scheniders/shared/order-page";

/** One icon per thing a shopper can ask, the same on the card and in the order window. */
export const SHOPPER_REQUEST_ICON: Record<ShopperRequestKind, LucideIcon> = {
    not_home: CalendarClock,
    exchange: ArrowLeftRight,
    problem: MessageSquareWarning,
    cancel: Ban,
};
