"use client";

// «سجل النشاطات»: the bell, opened wide. The bell answers "what's new"; this
// answers "what happened": every kind and every person down the side with
// their counts, a search by order number, customer or phone, and the days to
// look back over. Opened from the bell's expand button or «افتح السجل كامل».

import { useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { FocusReturnContent } from "@scheniders/ui/focus-return";
import { ArrowUp, Bell, Loader2, Search, X } from "lucide-react";
import { useNotificationFeed } from "@/hooks/use-notification-feed";
import { useNotificationAttention, useNotificationFacets } from "@/hooks/use-notification-center";
import { useNotificationMute } from "@/hooks/use-notification-settings";
import { useOpenNotification } from "@/hooks/use-open-notification";
import { useDebounce } from "@/hooks/use-debounce";
import { buildFeedSections, firstUnreadBoundary } from "@/lib/notification-feed-sections";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notification-kinds";
import { isSystemActor } from "@/lib/order-format-utils";
import { useLanguage } from "@/components/providers/language-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { FinancialValue } from "@/components/ui/financial-value";
import { NotificationFeedList } from "./notification-feed-list";
import { NotificationNeedsStrip } from "./notification-needs-strip";
import { cn } from "@/lib/utils";
import { ReadFailed } from "@/components/ui/read-failed";

type DrawerKind = "all" | NotificationKind;
type Range = "today" | "7" | "30" | "90";
const RANGES: readonly Range[] = ["today", "7", "30", "90"];

/** Start of the first local day in the range, so the time (and the query) only moves once a day. */
function sinceFor(range: Range): string {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (range !== "today") start.setDate(start.getDate() - (Number(range) - 1));
    return start.toISOString();
}

export interface NotificationDrawerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The bell's button when the drawer was opened. */
    initialKind?: DrawerKind;
}

export function NotificationDrawer({ open, onOpenChange, initialKind = "all" }: NotificationDrawerProps) {
    const { t } = useLanguage();
    const { canReveal } = useFinancialVisibility();
    const [kind, setKind] = useState<DrawerKind>(initialKind);
    const [actor, setActor] = useState<string | null>(null);
    const [range, setRange] = useState<Range>("7");
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [searchText, setSearchText] = useState("");
    const search = useDebounce(searchText, 300);
    const since = useMemo(() => sinceFor(range), [range]);

    const {
        notifications,
        pendingCount,
        refresh,
        hasMore,
        isLoadingMore,
        isLoading,
        failed,
        retry,
        loadMore,
        markAsRead,
        dismiss,
    } = useNotificationFeed({ filter: kind, actor, search, since, unreadOnly }, { live: !open });
    const facets = useNotificationFacets(since, open);
    const attention = useNotificationAttention(open);
    const { mute } = useNotificationMute();
    const { open: openNotification, openingId } = useOpenNotification(markAsRead);

    const sections = useMemo(() => buildFeedSections(notifications), [notifications]);
    const unreadBoundary = firstUnreadBoundary(sections);

    const kinds = facets.data?.kinds;
    const actors = facets.data?.actors ?? [];
    const allTotal = kinds ? NOTIFICATION_KINDS.reduce((sum, k) => sum + kinds[k].total, 0) : 0;
    const shownKinds = NOTIFICATION_KINDS.filter(
        (k) => k === kind || k === "attention" || ((kinds?.[k].total ?? 0) > 0 && (k !== "money" || canReveal)),
    );
    const newOrdersAmount = kinds?.new_orders.amount ?? null;

    const actorLabel = (name: string) => {
        if (name === "Prime") return t("prime.page.title");
        if (name === "Automation" || isSystemActor(name)) return t("notifications.actorAutomation", "Automation");
        return name;
    };

    const narrowed = kind !== "all" || actor !== null || search.trim() !== "" || unreadOnly;
    const showStrip = (kind === "all" || kind === "attention") && actor === null && search.trim() === "";

    const railButton = (active: boolean) =>
        cn(
            "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors",
            active ? "bg-foreground text-[var(--card-bg)] font-semibold" : "text-foreground hover:bg-muted",
        );

    return (
        <DialogPrimitive.Root
            open={open}
            onOpenChange={(next) => {
                if (next) refresh();
                onOpenChange(next);
            }}
        >
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay
                    className="fixed inset-0 bg-black/30 data-[state=open]:animate-fade-in"
                    style={{ zIndex: "var(--z-header-overlay)" }}
                />
                <FocusReturnContent
                    aria-describedby={undefined}
                    className="fixed inset-y-0 right-0 flex w-[min(800px,100vw)] flex-col border-l border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl outline-none"
                    style={{ zIndex: "var(--z-header-overlay)" }}
                >
                    {/* Header: title, search, close */}
                    <div className="flex items-center gap-3 border-b border-[var(--card-border)] bg-[var(--background)] px-5 py-3">
                        <Bell className="w-5 h-5 shrink-0 text-primary" />
                        <DialogPrimitive.Title className="shrink-0 font-semibold text-foreground">
                            {t("notifications.drawer.title")}
                        </DialogPrimitive.Title>
                        <label className="relative ml-auto flex min-w-0 flex-1 max-w-sm items-center">
                            <Search className="pointer-events-none absolute left-3 w-4 h-4 text-muted-foreground" />
                            <input
                                type="search"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                placeholder={t("notifications.drawer.search")}
                                className="w-full rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] py-1.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                        </label>
                        <DialogPrimitive.Close
                            className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            aria-label={t("notifications.drawer.close")}
                            title={t("notifications.drawer.close")}
                        >
                            <X className="w-4 h-4" />
                        </DialogPrimitive.Close>
                    </div>

                    {/* Days and the unread switch */}
                    <div className="flex items-center gap-1 border-b border-[var(--card-border)] px-5 py-2">
                        {RANGES.map((r) => (
                            <button
                                key={r}
                                type="button"
                                onClick={() => setRange(r)}
                                aria-pressed={range === r}
                                className={cn(
                                    "rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
                                    range === r ? "bg-foreground text-[var(--card-bg)]" : "text-muted-foreground hover:bg-muted",
                                )}
                            >
                                {t(`notifications.range.${r}`)}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => setUnreadOnly((v) => !v)}
                            aria-pressed={unreadOnly}
                            className={cn(
                                "ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                                unreadOnly
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-[var(--card-border)] text-muted-foreground hover:bg-muted",
                            )}
                        >
                            <span className={cn("h-1.5 w-1.5 rounded-full", unreadOnly ? "bg-primary" : "bg-muted-foreground/50")} />
                            {t("notifications.unreadOnly")}
                        </button>
                    </div>

                    <div className="flex min-h-0 flex-1">
                        {/* Kinds and people */}
                        <nav className="w-56 shrink-0 overflow-y-auto border-r border-[var(--card-border)] bg-[var(--background)] p-3">
                            <p className="px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                                {t("notifications.drawer.kinds")}
                            </p>
                            <button type="button" onClick={() => setKind("all")} aria-pressed={kind === "all"} className={railButton(kind === "all")}>
                                <span>{t("notifications.kind.all")}</span>
                                <span className="tabular-nums text-xs opacity-60">{allTotal}</span>
                            </button>
                            {shownKinds.map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() => setKind(k)}
                                    aria-pressed={kind === k}
                                    data-rail-kind={k}
                                    className={railButton(kind === k)}
                                >
                                    <span className="truncate">{t(`notifications.kind.${k}`)}</span>
                                    <span className="flex items-center gap-1.5 tabular-nums text-xs">
                                        {k === "attention" && attention.lines.length > 0 && (
                                            <span className="min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] leading-4 text-white">
                                                {attention.lines.length}
                                            </span>
                                        )}
                                        <span className="opacity-60">{kinds?.[k].total ?? 0}</span>
                                    </span>
                                </button>
                            ))}
                            {canReveal && newOrdersAmount !== null && newOrdersAmount > 0 && (
                                <div className="mt-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-2">
                                    <p className="text-[11px] text-muted-foreground">{t("notifications.drawer.newOrdersTotal")}</p>
                                    <FinancialValue amount={newOrdersAmount} className="text-sm font-semibold tabular-nums" />
                                </div>
                            )}

                            {actors.length > 0 && (
                                <>
                                    <p className="px-2.5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                                        {t("notifications.drawer.people")}
                                    </p>
                                    <button type="button" onClick={() => setActor(null)} aria-pressed={actor === null} className={railButton(actor === null)}>
                                        <span>{t("notifications.drawer.everyone")}</span>
                                    </button>
                                    {actors.map((a) => (
                                        <button
                                            key={a.name}
                                            type="button"
                                            onClick={() => setActor(actor === a.name ? null : a.name)}
                                            aria-pressed={actor === a.name}
                                            data-rail-actor={a.name}
                                            className={railButton(actor === a.name)}
                                        >
                                            <span className="truncate">{actorLabel(a.name)}</span>
                                            <span className="tabular-nums text-xs opacity-60">{a.total}</span>
                                        </button>
                                    ))}
                                </>
                            )}
                        </nav>

                        {/* The lines */}
                        <div className="min-w-0 flex-1 overflow-y-auto">
                            {pendingCount > 0 && (
                                <button
                                    onClick={refresh}
                                    className="w-full flex items-center justify-center gap-1.5 py-2 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/15 transition-colors border-b border-[var(--card-border)]"
                                >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                    {t("notifications.showNew", "Show {count} new", { count: pendingCount })}
                                </button>
                            )}
                            {showStrip && (
                                <NotificationNeedsStrip
                                    lines={attention.lines}
                                    onHide={attention.hide}
                                    onRead={markAsRead}
                                    onNavigate={() => onOpenChange(false)}
                                />
                            )}
                            {notifications.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 text-center">
                                    {isLoading ? (
                                        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                                    ) : failed ? (
                                        <ReadFailed onRetry={retry} className="py-0" />
                                    ) : (
                                        <p className="text-sm text-muted-foreground">
                                            {narrowed ? t("notifications.drawer.empty") : t("notifications.empty")}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <>
                                    <NotificationFeedList
                                        sections={sections}
                                        unreadBoundary={unreadBoundary}
                                        openingId={openingId}
                                        onOpen={(n) => {
                                            void openNotification(n);
                                            // An order opens in its window on the orders page; the drawer steps aside.
                                            if (n.category !== "chat" && n.category !== "support") onOpenChange(false);
                                        }}
                                        onMarkRead={markAsRead}
                                        onDismiss={dismiss}
                                        onMute={mute}
                                    />
                                    {hasMore && (
                                        <button
                                            onClick={loadMore}
                                            disabled={isLoadingMore}
                                            className="w-full py-3 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-[var(--background)] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                        >
                                            {isLoadingMore && <Loader2 className="w-3 h-3 animate-spin" />}
                                            {t("notifications.loadMore", "Load older")}
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </FocusReturnContent>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
