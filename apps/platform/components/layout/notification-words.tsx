"use client";

// How the bell says a line, shared by the computer's list
// (notification-feed-list.tsx) and the phone's sheet
// (components/mobile/notifications): who did it, when, under which day, and
// the icon that stands for its kind.

import {
    AtSign, Bell, Layers, LifeBuoy, MessageSquareWarning, Package, PackageX, Plus, RefreshCw, ShoppingCart, Star, TimerReset,
    Truck, Users, Wallet, WandSparkles, type LucideIcon,
} from "lucide-react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { enUS as enLocale } from "date-fns/locale";
import { useLanguage } from "@/components/providers/language-provider";
import type { FeedNotification, NotificationCategory } from "@/hooks/use-notification-feed";
import { arIQ as arLocale } from "@/lib/date-fns-iraqi";
import type { FeedSection } from "@/lib/notification-feed-sections";
import { SHOPPER_ACTOR } from "@/lib/order-edit";
import { isSystemActor } from "@/lib/order-format-utils";
import { PHOTOS_READY } from "@/lib/product-photos/links";
import { cn } from "@/lib/utils";
import { isShopperEdit, payloadText } from "./notification-order-line";

const isPrime = (n: FeedNotification) => n.type.startsWith("prime.");
/** A line that mixes Arabic words with names, money or counts: it reads in its own direction, still left-aligned. */
export const readsItsOwnWay = (n: FeedNotification) => isPrime(n) || n.category === "support" || n.category === "inventory";

/** Statuses only the WhatsApp bot moves an order to on its own (the customer answered, or did not). */
const WHATSAPP_BOT_STATUSES: ReadonlySet<string> = new Set(["contacted", "confirmed", "no_response"]);

const isAutomation = (name: string | null) => name === "Automation" || isSystemActor(name);

export function useNotificationWords() {
    const { t, language } = useLanguage();
    const dateLocale = language === "ar" ? arLocale : enLocale;

    /** Someone the bell can be narrowed to, by the name their lines are stored under. */
    const person = (name: string): string => {
        if (name === "Prime") return t("prime.page.title");
        return isAutomation(name) ? t("notifications.actorAutomation", "Automation") : name;
    };

    const actorName = (n: FeedNotification): string => {
        if (isPrime(n)) return t("prime.page.title");
        if (n.category === "support") return t("support.title");
        const name = n.actor_name;
        if (name === SHOPPER_ACTOR) return t("notifications.actorStoreCustomer");
        if (!isAutomation(name)) return name ?? "";
        // The bot's own moves (it asked, the customer answered) read as WhatsApp's.
        const to = n.type === "order.status_changed" ? payloadText(n, "new_status") : null;
        return to && WHATSAPP_BOT_STATUSES.has(to)
            ? t("notifications.actorWhatsApp")
            : t("notifications.actorAutomation", "Automation");
    };

    /** Who a new order came from: the teammate who typed it, and where it came in. */
    const orderSource = (n: FeedNotification): string => {
        const parts: string[] = [];
        if (n.actor_name && !isAutomation(n.actor_name)) parts.push(n.actor_name);
        const source = n.order?.source;
        if (source === "storefront") parts.push(t("notifications.source.storefront"));
        else if (source === "whatsapp") parts.push(t("notifications.source.whatsapp"));
        return parts.length > 0 ? parts.join(" · ") : actorName(n);
    };

    return {
        person,
        actorName,
        /** Who to name under a line: the shopper for their own add-on, the source for a new order. */
        behind: (n: FeedNotification): string => {
            if (isShopperEdit(n)) return t("notifications.actorStoreCustomer");
            return (n.type === "order.created" || n.type === "order.lead") && n.order ? orderSource(n) : actorName(n);
        },
        // Strict, not the fuzzy form: "منذ 13 ساعة" instead of "منذ 13 ساعة تقريباً".
        // The row has 384px to hold a name and a time, and the approximation wrapped
        // the actor's name onto its own line to buy a word nobody reads.
        ago: (iso: string): string => formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: dateLocale }),
        /** "Today" / "Yesterday" / the weekday and date it actually was. */
        dayLabel: (section: FeedSection): string =>
            section.bucket === "today"
                ? t("notifications.today", "Today")
                : section.bucket === "yesterday"
                    ? t("notifications.yesterday", "Yesterday")
                    : format(section.date, language === "ar" ? "EEEE، d MMMM" : "EEEE, d MMMM", { locale: dateLocale }),
        /** "9:00 – 10:00 AM", in the reader's language. */
        hourRange: (start: Date): string => {
            const end = new Date(start.getTime() + 3_600_000);
            return `${format(start, "h:mm", { locale: dateLocale })} – ${format(end, "h:mm a", { locale: dateLocale })}`;
        },
    };
}

type Look = readonly [icon: LucideIcon, tone: string];

const CATEGORY_LOOK: Partial<Record<NotificationCategory, Look>> = {
    chat: [AtSign, "text-blue-500"],
    inventory: [PackageX, "text-rose-500"],
    delivery: [Truck, "text-orange-500"],
    finance: [Wallet, "text-emerald-600"],
    customer: [Star, "text-amber-500"],
    team: [Users, "text-sky-500"],
    support: [LifeBuoy, "text-emerald-500"],
};

const TYPE_LOOK: Partial<Record<string, Look>> = {
    [PHOTOS_READY]: [WandSparkles, "text-rose-500"],
    "order.shopper_request": [MessageSquareWarning, "text-rose-500"],
    "order.sla_breached": [TimerReset, "text-rose-500"],
    "order.status_changed": [RefreshCw, "text-amber-500"],
    "order.lead": [ShoppingCart, "text-muted-foreground"],
    "order.created": [Plus, "text-emerald-500"],
    "order.updated": [Package, "text-blue-500"],
    "order.bulk_status_changed": [Layers, "text-violet-500"],
};

const PLAIN_LOOK: Look = [Bell, "text-muted-foreground"];

/** What kind of line it is, as an icon in its colour; Prime's lines wear Prime's mark. */
export function NotificationIcon({ n, className }: { n: FeedNotification; className: string }) {
    if (n.category !== "chat" && isPrime(n)) {
        return (
            <span aria-hidden="true" className={cn("flex items-center justify-center rounded bg-[#315EA8]", className)}>
                <span className="h-[37.5%] w-3/4 bg-white [mask:url(/assets/prime-mark.svg)_center/contain_no-repeat]" />
            </span>
        );
    }
    const [Icon, tone] = CATEGORY_LOOK[n.category] ?? TYPE_LOOK[n.type] ?? PLAIN_LOOK;
    return <Icon className={cn(tone, className)} />;
}
