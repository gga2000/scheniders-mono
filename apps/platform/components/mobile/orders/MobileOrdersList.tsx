"use client";

import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { memo, useMemo } from "react";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { useLanguage } from "@/hooks/use-language";
import type { Locale } from "@/lib/i18n";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import type { PhoneMarkFacts } from "@/lib/orders/phone-marks";
import { phoneRows, type PhoneRow } from "@/lib/orders/phone-rows";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { MobileOrderCard } from "./MobileOrderCard";

interface MobileOrdersListProps {
    orders: Order[];
    /** A heading over each day; not for a queue or a search, which come in their own order. */
    byDay: boolean;
    /** The rows are the first of a longer list: their numbers would be wrong. */
    partial: boolean;
    onViewDetails: (order: Order) => void;
    /** A card's status was tapped. */
    onOpenStatus: (order: Order) => void;
    onOpenTemplatePanel: (order: Order) => void;
    /** What the shop knows about an order (usePhoneMarkFacts). */
    factsOf: (order: Order) => PhoneMarkFacts;
}

/** A card with nothing special on it, and a day's heading; each row is measured once it is drawn. */
const CARD_HEIGHT_PX = 150;
const HEADING_HEIGHT_PX = 36;

export const MobileOrdersList = memo(function MobileOrdersList({
    orders,
    byDay,
    partial,
    onViewDetails,
    onOpenStatus,
    onOpenTemplatePanel,
    factsOf,
}: MobileOrdersListProps) {
    const rows = useMemo(() => phoneRows(orders, byDay), [orders, byDay]);
    const virtualizer = useWindowVirtualizer({
        count: rows.length,
        estimateSize: (index) => (rows[index].kind === "heading" ? HEADING_HEIGHT_PX : CARD_HEIGHT_PX),
        getItemKey: (index) => rows[index].id,
        overscan: 5,
        gap: 12,
    });

    return (
        <div className="w-full px-4 pb-5">
            <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
                {virtualizer.getVirtualItems().map(({ key, index, start }) => {
                    const row = rows[index];
                    return (
                        <div
                            key={key}
                            data-index={index}
                            ref={virtualizer.measureElement}
                            className="absolute left-0 top-0 w-full"
                            style={{ transform: `translateY(${start}px)` }}
                        >
                            {row.kind === "heading" ? (
                                <DayHeading {...row} partial={partial} />
                            ) : (
                                <MobileOrderCard
                                    order={row.order}
                                    onViewDetails={onViewDetails}
                                    onOpenStatus={onOpenStatus}
                                    onOpenTemplatePanel={onOpenTemplatePanel}
                                    {...factsOf(row.order)}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
});

const DAY_NAME: Record<Locale, Intl.DateTimeFormat> = {
    en: new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
    ar: new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
};

function DayHeading({ day, count, partial }: Extract<PhoneRow, { kind: "heading" }> & { partial: boolean }) {
    const { t, language } = useLanguage();
    const today = baghdadDayKey();
    const name = day === null ? t("orders.filter.scheduledLater")
        : day === today ? t("orders.dateLabel.today")
        : day === addDaysToDayKey(today, -1) ? t("orders.dateLabel.yesterday")
        : DAY_NAME[language].format(new Date(`${day}T00:00:00.000Z`));
    return (
        <div className="flex items-baseline justify-between gap-3 px-1.5 pt-2">
            <h2 className={cn(PHONE_DISPLAY, "min-w-0 truncate text-[19px] font-bold leading-7 text-foreground")}>{name}</h2>
            {!partial && <span className="shrink-0 text-[14px] text-(--foreground-muted)">{t("phone.orders.found", { count })}</span>}
        </div>
    );
}
