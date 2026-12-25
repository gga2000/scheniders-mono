"use client";

import { useMemo } from "react";
import {
    Bell, BellOff, BellRing, CheckCheck, Trash2, Loader2, Settings, ArrowUp, Maximize2,
} from "lucide-react";
import type { useNotificationFeed } from "@/hooks/use-notification-feed";
import type { useNotificationAttention, useNotificationFacets } from "@/hooks/use-notification-center";
import { useNotificationPush } from "@/hooks/use-notification-push";
import { useNotificationMute } from "@/hooks/use-notification-settings";
import { useOpenNotification } from "@/hooks/use-open-notification";
import { buildFeedSections, firstUnreadBoundary } from "@/lib/notification-feed-sections";
import type { NotificationKind } from "@/lib/notification-kinds";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/providers/language-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { BELL_CHIPS, type BellChip } from "./bell-chips";
import { PushTurnOnLine } from "./push-turn-on-line";
import { NotificationFeedList } from "./notification-feed-list";
import { NotificationNeedsStrip } from "./notification-needs-strip";
import { ReadFailed } from "@/components/ui/read-failed";

/** Buttons that show their unread count: the kinds the bell's number counts. */
const COUNTED: ReadonlySet<BellChip> = new Set(["new_orders", "team"]);
/** «يحتاجك» lines shown above everything before the "+N" button. */
const STRIP_LIMIT = 3;

interface NotificationsPanelProps {
    feed: ReturnType<typeof useNotificationFeed>;
    attention: ReturnType<typeof useNotificationAttention>;
    facets: ReturnType<typeof useNotificationFacets>["data"];
    chip: BellChip;
    setChip: (next: BellChip) => void;
    unreadOnly: boolean;
    setUnreadOnly: (next: boolean) => void;
    onSettings: () => void;
    onHistory: () => void;
    onClose: () => void;
}

/** What the bell opens: the kinds, what needs someone, and the feed. */
export function NotificationsPanel({ feed, attention, facets, chip, setChip, unreadOnly, setUnreadOnly, onSettings, onHistory, onClose }: NotificationsPanelProps) {
    const {
        notifications, unreadCount, pendingCount, refresh, hasMore, isLoadingMore, isLoading,
        loadMore, markAsRead, dismiss, markAllAsRead, clearAll,
    } = feed;
    const { t } = useLanguage();
    const { canReveal } = useFinancialVisibility();
    const push = useNotificationPush();
    const { mute } = useNotificationMute();
    const { open: openNotification, openingId } = useOpenNotification(markAsRead);

    const hasAnything = notifications.length > 0;

    const sections = useMemo(() => buildFeedSections(notifications), [notifications]);
    // F1. The divider only earns its place when there is a boundary to mark:
    // something unread, with something already-read above it.
    const unreadBoundary = firstUnreadBoundary(sections);

    const chips = BELL_CHIPS.filter((c) =>
        c !== "money" || chip === "money" || (canReveal && (facets?.kinds.money.total ?? 0) > 0),
    );
    const chipCount = (c: BellChip): number => {
        if (c === "attention") return attention.lines.length;
        if (!COUNTED.has(c)) return 0;
        return facets?.kinds[c as NotificationKind].unread ?? 0;
    };

    // «يحتاجك» sits on top of «الكل» (the first few) and is the whole top of its own button.
    const showStrip = chip === "all" || chip === "attention";
    const stripEmpty = attention.lines.length === 0;

    return (
        <>
            {/* Header */}
            <div className="px-4 py-3 bg-[var(--background)] border-b border-[var(--card-border)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-5 h-5 text-primary shrink-0" />
                    <h3 className="font-semibold text-foreground truncate">{t("notifications.title")}</h3>
                    {unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-xs font-bold">
                            {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    <button
                        type="button"
                        onClick={() => setUnreadOnly(!unreadOnly)}
                        aria-pressed={unreadOnly}
                        className={cn(
                            "mr-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                            unreadOnly
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-[var(--card-border)] text-muted-foreground hover:bg-muted",
                        )}
                    >
                        <span className={cn("h-1.5 w-1.5 rounded-full", unreadOnly ? "bg-primary" : "bg-muted-foreground/50")} />
                        {t("notifications.unreadOnly")}
                    </button>
                    <button
                        onClick={onSettings}
                        className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                        title={t("notifications.settingsTitle", "Notification settings")}
                    >
                        <Settings className="w-4 h-4 text-muted-foreground" />
                    </button>
                    {push.ready && push.availability !== "unsupported"
                        && push.availability !== "unconfigured" && (
                        <button
                            onClick={push.toggle}
                            disabled={push.busy || push.availability === "blocked"}
                            className="p-1.5 rounded-lg hover:bg-muted transition-colors disabled:opacity-40"
                            title={
                                push.availability === "blocked"
                                    ? t("notifications.pushBlocked",
                                        "Notifications are blocked in your browser settings")
                                    : push.enabled
                                        ? t("notifications.orderPushOn")
                                        : t("notifications.orderPushOff")
                            }
                        >
                            {push.busy
                                ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                                : push.enabled
                                    ? <BellRing className="w-4 h-4 text-primary" />
                                    : <BellOff className="w-4 h-4 text-muted-foreground" />}
                        </button>
                    )}
                    {unreadCount > 0 && (
                        <button
                            onClick={markAllAsRead}
                            className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                            title={t("notifications.markAllRead")}
                        >
                            <CheckCheck className="w-4 h-4 text-muted-foreground" />
                        </button>
                    )}
                    {hasAnything && (
                        <button
                            onClick={clearAll}
                            className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                            title={t("notifications.clearAll")}
                        >
                            <Trash2 className="w-4 h-4 text-muted-foreground" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onHistory}
                        className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                        title={t("notifications.openHistory")}
                        aria-label={t("notifications.openHistory")}
                    >
                        <Maximize2 className="w-4 h-4 text-muted-foreground" />
                    </button>
                </div>
            </div>

            <PushTurnOnLine push={push} />

            {/* Kind buttons */}
            <div className="flex items-center gap-1 px-3 py-2 border-b border-[var(--card-border)] bg-[var(--background)] overflow-x-auto [scrollbar-width:none]">
                {chips.map((key) => {
                    const count = chipCount(key);
                    return (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setChip(key)}
                            aria-pressed={chip === key}
                            data-chip={key}
                            className={cn(
                                "inline-flex shrink-0 items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap",
                                chip === key
                                    ? "bg-foreground text-[var(--card-bg)]"
                                    : "text-muted-foreground hover:bg-muted",
                            )}
                        >
                            {t(`notifications.kind.${key}`)}
                            {count > 0 && (
                                <span
                                    className={cn(
                                        "tabular-nums",
                                        key === "attention"
                                            ? "min-w-4 rounded-full bg-amber-500 px-1 text-[10px] leading-4 text-white dark:text-(--primary-fg)!"
                                            : "opacity-60",
                                    )}
                                >
                                    {count > 99 ? "99+" : count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/*
              * Arrivals wait here instead of being spliced into the list
              * someone is reading — a bulk status change can write dozens of
              * rows a second, and each one used to push everything down.
              */}
            {pendingCount > 0 && (
                <button
                    onClick={refresh}
                    className="w-full flex items-center justify-center gap-1.5 py-2 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/15 transition-colors border-b border-[var(--card-border)]"
                >
                    <ArrowUp className="w-3.5 h-3.5" />
                    {t("notifications.showNew", "Show {count} new", { count: pendingCount })}
                </button>
            )}

            {/* Feed */}
            <div className="max-h-[520px] max-sm:max-h-[calc(100vh-14rem)] overflow-y-auto">
                {showStrip && (
                    <NotificationNeedsStrip
                        lines={attention.lines}
                        limit={chip === "all" ? STRIP_LIMIT : undefined}
                        onMore={() => setChip("attention")}
                        onHide={attention.hide}
                        onRead={markAsRead}
                        onNavigate={onClose}
                    />
                )}
                {!hasAnything ? (
                    chip === "attention" && !stripEmpty ? null : (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <div className="w-16 h-16 rounded-full bg-muted/30 flex items-center justify-center mb-3">
                                <Bell className="w-8 h-8 text-muted-foreground" />
                            </div>
                            {isLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                            ) : feed.failed ? (
                                <ReadFailed onRetry={feed.retry} className="py-0" />
                            ) : chip === "all" && !unreadOnly ? (
                                <>
                                    <p className="text-sm text-muted-foreground">{t("notifications.empty")}</p>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        {t("notifications.emptyDesc")}
                                    </p>
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    {chip === "attention" ? t("notifications.needs.allClear") : t("notifications.kindEmpty")}
                                </p>
                            )}
                        </div>
                    )
                ) : (
                    <>
                        <NotificationFeedList
                            sections={sections}
                            unreadBoundary={unreadBoundary}
                            openingId={openingId}
                            onOpen={(n) => void openNotification(n)}
                            onMarkRead={markAsRead}
                            onDismiss={dismiss}
                            onMute={mute}
                        />

                        {hasMore && (
                            <button
                                onClick={loadMore}
                                disabled={isLoadingMore}
                                className="w-full py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-[var(--background)] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {isLoadingMore && <Loader2 className="w-3 h-3 animate-spin" />}
                                {t("notifications.loadMore", "Load older")}
                            </button>
                        )}
                    </>
                )}
            </div>

            <div className="px-4 py-2 bg-[var(--background)] border-t border-[var(--card-border)] flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground truncate">{t("notifications.footer")}</p>
                <button
                    type="button"
                    onClick={onHistory}
                    className="shrink-0 text-xs font-semibold text-primary hover:underline"
                >
                    {t("notifications.openHistory")}
                </button>
            </div>
        </>
    );
}
