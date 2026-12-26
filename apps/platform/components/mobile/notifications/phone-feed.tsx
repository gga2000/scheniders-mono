"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { isOrderLine, OrderContents, OrderLineWhat, OrderPhoto, payloadText, StatusMove, StatusPill } from "@/components/layout/notification-order-line";
import { NotificationIcon, useNotificationWords } from "@/components/layout/notification-words";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { useDescribeNotification } from "@/hooks/use-describe-notification";
import { useLanguage } from "@/hooks/use-language";
import type { FeedNotification } from "@/hooks/use-notification-feed";
import { useStatusLabel } from "@/hooks/use-status-label";
import type { FeedGroup, FeedSection } from "@/lib/notification-feed-sections";
import { getOrderAge, getStatusBadgeStyle } from "@/lib/order-format-utils";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";

const linesOf = (group: FeedGroup) => [group.head, ...group.rest];
const unreadIds = (group: FeedGroup) => linesOf(group).filter((n) => !n.is_read).map((n) => n.id);

interface PhoneFeedProps {
    sections: FeedSection[];
    /** The line whose order is on its way. */
    openingId: string | null;
    onOpen: (n: FeedNotification) => void;
    onRead: (ids: string[]) => void;
    /** Reads every line; absent while there is nothing left to read. */
    onReadAll?: () => void;
}

/** The bell's lines on a phone, day by day: whose order it is, what happened to it, who did it. A tap opens it. */
export function PhoneFeed({ sections, openingId, onOpen, onRead, onReadAll }: PhoneFeedProps) {
    const { t } = useLanguage();
    const { dayLabel } = useNotificationWords();
    return sections.map((section, index) => (
        <section key={section.key} aria-labelledby={`phone-bell-${section.key}`}>
            <div className="flex min-h-12 items-center justify-between gap-3 px-1.5">
                <h3 id={`phone-bell-${section.key}`} className={cn(PHONE_DISPLAY, "min-w-0 truncate text-[19px] font-bold leading-7 text-foreground")}>{dayLabel(section)}</h3>
                {index === 0 && onReadAll && (
                    <button type="button" onClick={onReadAll} className="-me-1 min-h-11 shrink-0 rounded-full px-3 text-[15px] font-bold text-foreground active:bg-foreground/[0.06]">
                        {t("phone.bell.readAll")}
                    </button>
                )}
            </div>
            <ul className="overflow-hidden rounded-[26px] bg-(--card-bg)">
                {section.groups.map((group) =>
                    group.statusHour && group.rest.length > 0 ? (
                        <HourOfMoves key={group.key} group={group} start={group.statusHour} openingId={openingId} onOpen={onOpen} onRead={onRead} />
                    ) : (
                        <Line
                            key={group.key}
                            group={group}
                            opening={openingId === group.head.id}
                            onOpen={() => {
                                const unread = unreadIds(group);
                                if (unread.length > 0) onRead(unread);
                                onOpen({ ...group.head, is_read: true });
                            }}
                        />
                    ),
                )}
            </ul>
        </section>
    ));
}

const ROW = "relative border-(--card-border)/60 not-first:border-t";
/** The row's button is its title; this makes the whole row its target. */
const WHOLE_ROW = "after:absolute after:inset-0 active:after:bg-foreground/[0.05]";

/** One line, or a run of the same thing under its newest. */
function Line({ group, opening, onOpen }: { group: FeedGroup; opening: boolean; onOpen: () => void }) {
    const { t } = useLanguage();
    const describe = useDescribeNotification();
    const words = useNotificationWords();
    const n = group.head;
    const from = payloadText(n, "old_status");
    const to = payloadText(n, "new_status");

    return (
        <li data-line={n.id} data-unread={group.unread} className={cn(ROW, "flex items-start gap-3 px-3.5 py-3")}>
            <Picture unread={group.unread}>
                {isOrderLine(n) && n.order.image ? (
                    <OrderPhoto n={n} image={n.order.image} size="lg" />
                ) : (
                    <span className={cn("grid h-14 w-14 place-items-center rounded-[17px]", n.priority === "urgent" ? "bg-[#d91f36] [&_*]:text-white" : "bg-foreground/[0.06]")}>
                        <NotificationIcon n={n} className="h-[26px] w-[26px]" />
                    </span>
                )}
            </Picture>
            <div className="min-w-0 flex-1">
                {isOrderLine(n) ? (
                    <div className="flex items-baseline gap-3">
                        <h4 className="flex min-w-0 flex-1">
                            <button type="button" onClick={onOpen} className={cn(WHOLE_ROW, "min-w-0 truncate text-[17px] leading-6 text-foreground", group.unread ? "font-extrabold" : "font-semibold")}>
                                <bdi>{n.order.customer ?? n.entity_label ?? t("notifications.kind.new_orders")}</bdi>
                            </button>
                        </h4>
                        <Age n={n} opening={opening} />
                    </div>
                ) : (
                    <h4>
                        <button type="button" onClick={onOpen} className={cn(WHOLE_ROW, "line-clamp-3 text-pretty text-start text-[16px] leading-[23px] text-foreground", group.unread ? "font-bold" : "font-medium")}>
                            {describe(n)}
                        </button>
                    </h4>
                )}
                <div className="mt-1 flex flex-col gap-1 empty:hidden">
                    {isOrderLine(n) ? <OrderLineWhat n={n} /> : from && to && <StatusMove from={from} to={to} />}
                    {/* An order that just came in, or one its shopper left half way, says what is in it. */}
                    {isOrderLine(n) && (n.type === "order.created" || n.type === "order.lead") && <OrderContents order={n.order} />}
                </div>
                <p className="mt-1 truncate text-[13.5px] leading-5 text-(--foreground-muted)">
                    {n.order?.city && <><bdi>{n.order.city}</bdi> · </>}
                    <bdi>{words.behind(n)}</bdi>
                    {isOrderLine(n) ? n.entity_label && <> · <bdi dir="ltr" className="tabular-nums">{n.entity_label}</bdi></> : <> · <Age n={n} opening={opening} /></>}
                    {group.rest.length > 0 && <> · {group.rest.length === 1 ? t("notifications.moreUpdatesOne") : t("notifications.moreUpdates", { count: group.rest.length })}</>}
                </p>
            </div>
        </li>
    );
}

/**
 * One person's moves to one status within an hour, as one line: how many, to
 * where, who, when. Opening it reads them and lists whose orders they were.
 */
function HourOfMoves({ group, start, openingId, onOpen, onRead }: { group: FeedGroup; start: Date } & Pick<PhoneFeedProps, "openingId" | "onOpen" | "onRead">) {
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();
    const describe = useDescribeNotification();
    const words = useNotificationWords();
    const [open, setOpen] = useState(false);
    const lines = linesOf(group);
    const to = payloadText(group.head, "new_status") ?? "";
    const orders = new Set(lines.map((n) => n.entity_id ?? n.id)).size;

    return (
        <li data-group-key={group.key} data-unread={group.unread} className={ROW}>
            <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                    const unread = unreadIds(group);
                    if (!open && unread.length > 0) onRead(unread);
                    setOpen(!open);
                }}
                className="flex w-full items-center gap-3 px-3.5 py-3 text-start active:bg-foreground/[0.05]"
            >
                <Picture unread={group.unread}>
                    <span className={cn("grid h-14 w-14 place-items-center rounded-[17px]", getStatusBadgeStyle(to as Order["status"]), "border-0 shadow-none ring-0")}>
                        <OrderStatusIcon status={to} className="h-[26px] w-[26px]" />
                    </span>
                </Picture>
                <span className="min-w-0 flex-1">
                    <span className={cn("block text-[16px] leading-[23px] text-foreground", group.unread ? "font-bold" : "font-medium")}>
                        {to ? t("notifications.msgBulkStatus", { count: orders, status: statusLabel(to) }) : t("notifications.statusHour", { count: orders })}
                    </span>
                    <span className="mt-0.5 block truncate text-[13.5px] leading-5 text-(--foreground-muted)">
                        <bdi>{words.actorName(group.head)}</bdi> · {words.hourRange(start)}
                    </span>
                </span>
                <ChevronDown className={cn("h-5 w-5 shrink-0 text-(--foreground-muted) transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
            </button>
            {open && (
                <ul className="pb-2">
                    {lines.map((n) => {
                        const now = n.order?.status;
                        return (
                            <li key={n.id} data-line={n.id}>
                                <button type="button" onClick={() => onOpen(n)} className="flex min-h-[56px] w-full items-center gap-3 px-3.5 py-2 text-start active:bg-foreground/[0.05]">
                                    <span className="grid w-14 shrink-0 place-items-center">
                                        {isOrderLine(n) && n.order.image && <OrderPhoto n={n} image={n.order.image} size="sm" />}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-baseline gap-3">
                                            <bdi className="min-w-0 flex-1 truncate text-[15.5px] font-semibold leading-6 text-foreground">{n.order?.customer ?? n.entity_label ?? describe(n)}</bdi>
                                            <Age n={n} opening={openingId === n.id} />
                                        </span>
                                        <span className="mt-0.5 flex items-center gap-2 text-[14px] leading-5 text-(--foreground-muted) empty:hidden">
                                            {n.order?.item && <bdi className="min-w-0 truncate">{n.order.item}</bdi>}
                                            {/* Where it stands, once it has moved on since. */}
                                            {now && now !== to && <StatusPill status={now} />}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </li>
    );
}

/** The row's picture, with a red dot on it while the line is not read. */
function Picture({ unread, children }: { unread: boolean; children: ReactNode }) {
    const { t } = useLanguage();
    return (
        <span className="relative shrink-0">
            {children}
            {unread && (
                <span className="absolute -start-1 -top-1 h-3.5 w-3.5 rounded-full border-[2.5px] border-(--card-bg) bg-[#d91f36]">
                    <span className="sr-only">{t("phone.bell.unread")}</span>
                </span>
            )}
        </span>
    );
}

/** When, or that its order is on the way. */
function Age({ n, opening }: { n: FeedNotification; opening: boolean }) {
    const { language } = useLanguage();
    if (opening) return <Loader2 className="inline-block h-4 w-4 shrink-0 animate-spin self-center text-(--foreground-muted)" aria-hidden="true" />;
    return <span className="shrink-0 text-[13.5px] text-(--foreground-muted)">{getOrderAge(n.created_at, language)}</span>;
}
