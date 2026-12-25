"use client";

import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { memo, useMemo } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PhoneMarkFacts } from "@/lib/orders/phone-marks";
import { dayHeading, phoneRows, type PhoneRow } from "@/lib/orders/phone-rows";
import type { Order } from "@/types/order";
import { MobileOrderCard } from "./MobileOrderCard";
import { DAY_HEADING, DayHeadingFrame } from "./order-card-frame";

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

function DayHeading({ day, count, partial }: Extract<PhoneRow, { kind: "heading" }> & { partial: boolean }) {
    const { t, language } = useLanguage();
    return (
        <DayHeadingFrame
            name={<h2 className={DAY_HEADING.name}>{dayHeading(day, { t, language })}</h2>}
            count={!partial && <span className={DAY_HEADING.count}>{t("phone.orders.found", { count })}</span>}
        />
    );
}
