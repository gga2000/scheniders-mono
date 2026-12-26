"use client";

// What a line of «يحتاجك» says, its icon, and the one button that fixes it:
// shared by the strip on top of the computer's bell and history
// (notification-needs-strip.tsx) and the phone's sheet
// (components/mobile/notifications/phone-needs.tsx).

import { useRouter, usePathname } from "next/navigation";
import { AlertTriangle, Clock3, MessageSquareReply, MessageSquareWarning, PackageX, Truck, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { useDescribeNotification } from "@/hooks/use-describe-notification";
import { WAITING_ORDERS, type AttentionLine } from "@/hooks/use-notification-center";
import { notificationPath, useOpenNotification } from "@/hooks/use-open-notification";
import { usePlayApp } from "@/hooks/use-play-app";
import { useOrderStore } from "@/store/use-order-store";

const PRIME_FLAGS: ReadonlySet<string> = new Set(["prime.returning", "prime.cancelled", "prime.price_changed", "prime.partial"]);
const WALLET_LINES: ReadonlySet<string> = new Set(["finance.wallet_empty", "finance.wallet_low", "wallet.auto_refill_failed"]);

/** The line's icon and the colour it wears on a light ground. */
export function needsLook(line: AttentionLine): { Icon: LucideIcon; tone: string } {
    if (line.key === WAITING_ORDERS) return { Icon: Clock3, tone: "text-amber-600" };
    if (line.type.startsWith("inventory.")) return { Icon: PackageX, tone: "text-rose-500" };
    if (line.type === "order.shopper_request") return { Icon: MessageSquareWarning, tone: "text-rose-600" };
    if (line.type === "prime.ticket_reply") return { Icon: MessageSquareReply, tone: "text-sky-600" };
    if (line.type.startsWith("prime.") || line.type.startsWith("delivery.")) return { Icon: Truck, tone: "text-orange-500" };
    if (WALLET_LINES.has(line.type)) return { Icon: Wallet, tone: "text-emerald-600" };
    return { Icon: AlertTriangle, tone: "text-amber-600" };
}

interface NeedsWordsOptions {
    /** A line's notification was acted on: it counts as read. */
    onRead: (id: string) => void;
    /** After a button took the reader somewhere (closes the bell or the drawer). */
    onNavigate?: () => void;
}

export interface NeedsAction {
    label: string;
    run: () => void;
}

export function useNeedsWords({ onRead, onNavigate }: NeedsWordsOptions) {
    const { t } = useLanguage();
    const describe = useDescribeNotification();
    const router = useRouter();
    const pathname = usePathname();
    const playApp = usePlayApp();
    const { open: openNotification } = useOpenNotification(onRead);
    const requestOrdersDrill = useOrderStore((s) => s.requestOrdersDrill);

    const go = (line: AttentionLine, path: string) => {
        if (line.id) onRead(line.id);
        router.push(path);
        onNavigate?.();
    };

    /** The one button that fixes the line, or null when there is nothing to press. */
    const actionOf = (line: AttentionLine): NeedsAction | null => {
        if (line.key === WAITING_ORDERS) {
            return {
                label: t("notifications.action.openOrders"),
                run: () => {
                    requestOrdersDrill("new");
                    if (pathname !== "/orders") router.push("/orders");
                    onNavigate?.();
                },
            };
        }
        if (line.type.startsWith("inventory.") && line.type !== "inventory.ad_low_stock" && line.entity_id) {
            return { label: t("notifications.action.restock"), run: () => go(line, `/products/${line.entity_id}/edit`) };
        }
        if (PRIME_FLAGS.has(line.type)) {
            return { label: t("notifications.action.openPrime"), run: () => go(line, "/prime?list=needs") };
        }
        // Google Play's copy of the app sells nothing: the line says how it stands, no top-up button.
        if (WALLET_LINES.has(line.type)) {
            if (playApp) return null;
            const path = notificationPath(line);
            return path ? { label: t("notifications.action.topUp"), run: () => go(line, path) } : null;
        }
        // The shopper waits for an answer: straight into that order's window.
        const { id } = line;
        if (line.type === "order.shopper_request" && id) {
            return {
                label: t("notifications.action.reply"),
                run: () => {
                    void openNotification({ ...line, id, category: "orders", is_read: false });
                    onNavigate?.();
                },
            };
        }
        const path = notificationPath(line);
        if (!path) return null;
        return {
            label: line.type === "prime.ticket_reply" ? t("notifications.action.reply") : t("notifications.action.open"),
            run: () => go(line, path),
        };
    };

    const textOf = (line: AttentionLine): string =>
        line.key === WAITING_ORDERS
            ? t("notifications.needs.waiting", { count: typeof line.payload.count === "number" ? line.payload.count : 0 })
            : describe(line);

    return { textOf, actionOf };
}
