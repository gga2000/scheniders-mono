"use client";

// «يحتاجك»: the few things that need someone, on top of the bell and the
// history drawer. Each line says what is wrong now and holds the one button
// that fixes it; it leaves when the thing is fixed (the database checks stock,
// Prime parcels, the wallet and waiting orders live), or when × hides it until
// something new happens to it.

import { useRouter, usePathname } from "next/navigation";
import { AlertTriangle, Clock3, PackageX, Truck, Wallet, MessageSquareReply, MessageSquareWarning, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/providers/language-provider";
import { useDescribeNotification } from "@/hooks/use-describe-notification";
import { usePlayApp } from "@/hooks/use-play-app";
import { useOrderStore } from "@/store/use-order-store";
import { notificationPath, useOpenNotification } from "@/hooks/use-open-notification";
import { WAITING_ORDERS, type AttentionLine } from "@/hooks/use-notification-center";

const PRIME_FLAGS: ReadonlySet<string> = new Set(["prime.returning", "prime.cancelled", "prime.price_changed", "prime.partial"]);
const WALLET_LINES: ReadonlySet<string> = new Set(["finance.wallet_empty", "finance.wallet_low", "wallet.auto_refill_failed"]);

export interface NotificationNeedsStripProps {
    lines: AttentionLine[];
    /** Show this many, then a "+N" button. Omit to show every line. */
    limit?: number;
    /** The "+N" button: show every line (the «يحتاجك» button). */
    onMore?: () => void;
    onHide: (line: AttentionLine) => void;
    /** A line's notification was acted on: it counts as read. */
    onRead: (id: string) => void;
    /** After a button took the reader somewhere (closes the bell or the drawer). */
    onNavigate?: () => void;
}

export function NotificationNeedsStrip({ lines, limit, onMore, onHide, onRead, onNavigate }: NotificationNeedsStripProps) {
    const { t } = useLanguage();
    const describe = useDescribeNotification();
    const router = useRouter();
    const pathname = usePathname();
    const playApp = usePlayApp();
    const { open: openNotification } = useOpenNotification(onRead);
    const requestOrdersDrill = useOrderStore((s) => s.requestOrdersDrill);

    if (lines.length === 0) return null;
    const shown = limit === undefined ? lines : lines.slice(0, limit);
    const hidden = lines.length - shown.length;

    const go = (line: AttentionLine, path: string) => {
        if (line.id) onRead(line.id);
        router.push(path);
        onNavigate?.();
    };

    /** The one button that fixes the line, or null when there is nothing to press. */
    const actionOf = (line: AttentionLine): { label: string; run: () => void } | null => {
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

    const iconOf = (line: AttentionLine) => {
        if (line.key === WAITING_ORDERS) return <Clock3 className="w-4 h-4 text-amber-600" />;
        if (line.type.startsWith("inventory.")) return <PackageX className="w-4 h-4 text-rose-500" />;
        if (line.type === "order.shopper_request") return <MessageSquareWarning className="w-4 h-4 text-rose-600" />;
        if (line.type === "prime.ticket_reply") return <MessageSquareReply className="w-4 h-4 text-sky-600" />;
        if (line.type.startsWith("prime.") || line.type.startsWith("delivery.")) return <Truck className="w-4 h-4 text-orange-500" />;
        if (WALLET_LINES.has(line.type)) return <Wallet className="w-4 h-4 text-emerald-600" />;
        return <AlertTriangle className="w-4 h-4 text-amber-600" />;
    };

    const textOf = (line: AttentionLine) =>
        line.key === WAITING_ORDERS
            ? t("notifications.needs.waiting", { count: typeof line.payload.count === "number" ? line.payload.count : 0 })
            : describe(line);

    return (
        <section
            aria-label={t("notifications.kind.attention")}
            className="border-b border-[var(--card-border)] bg-amber-50/60 dark:bg-amber-500/5"
        >
            <ul className="divide-y divide-amber-200/60 dark:divide-amber-500/10">
                {shown.map((line) => {
                    const action = actionOf(line);
                    return (
                        <li key={line.key} data-needs-key={line.key} className="flex items-center gap-2.5 px-4 py-2">
                            <span
                                aria-hidden="true"
                                className={cn(
                                    "h-1.5 w-1.5 shrink-0 rounded-full",
                                    line.priority === "urgent" ? "bg-rose-500" : line.priority === "high" ? "bg-amber-500" : "bg-amber-300",
                                )}
                            />
                            <span className="shrink-0">{iconOf(line)}</span>
                            <p dir="auto" className="min-w-0 flex-1 text-left text-[13px] font-medium leading-snug text-foreground line-clamp-2">
                                {textOf(line)}
                            </p>
                            {action && (
                                <button
                                    type="button"
                                    onClick={action.run}
                                    className="shrink-0 rounded-full border border-amber-300 bg-[var(--card-bg)] px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-amber-100 dark:border-amber-500/30 dark:hover:bg-amber-500/10 transition-colors"
                                >
                                    {action.label}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => onHide(line)}
                                className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-amber-100 hover:text-foreground dark:hover:bg-amber-500/10 transition-colors"
                                title={t("notifications.needs.hide")}
                                aria-label={t("notifications.needs.hide")}
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </li>
                    );
                })}
            </ul>
            {hidden > 0 && onMore && (
                <button
                    type="button"
                    onClick={onMore}
                    className="w-full px-4 py-1.5 text-left text-xs font-semibold text-amber-800 hover:bg-amber-100/70 dark:text-amber-300 dark:hover:bg-amber-500/10 transition-colors"
                >
                    {t("notifications.needs.more", { count: hidden })}
                </button>
            )}
        </section>
    );
}
