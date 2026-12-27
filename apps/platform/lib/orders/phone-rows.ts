import type { Locale } from "@/lib/i18n";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { isParked } from "@/lib/orders/list-sort";
import type { Order } from "@/types/order";

/** One line of the phone's orders list: an order, or the heading over the orders of one day. */
export type PhoneRow =
    | { kind: "order"; id: string; order: Order }
    | {
        kind: "heading";
        id: string;
        /** The Baghdad day these orders arrived; null over the ones put off to a later day, which wait at the end of the list. */
        day: string | null;
        count: number;
    };

/**
 * The phone's list in its own order (sortMobileList: newest first, orders put
 * off to a later day last), with a heading over each day. A list that is all
 * one day, the usual «اليوم», needs none; nor does one that is not by day (a
 * Prime queue, a search).
 */
export function phoneRows(orders: readonly Order[], byDay: boolean, now: number = Date.now()): PhoneRow[] {
    if (!byDay) return orders.map((order) => ({ kind: "order", id: order.id, order }));
    const groups: { day: string | null; orders: Order[] }[] = [];
    for (const order of orders) {
        const day = isParked(order, now) ? null : baghdadDayKey(new Date(order.created_at));
        const last = groups.at(-1);
        if (last && last.day === day) last.orders.push(order);
        else groups.push({ day, orders: [order] });
    }
    const headed = groups.length > 1;
    return groups.flatMap((group): PhoneRow[] => [
        ...(headed ? [{ kind: "heading" as const, id: `heading-${group.day ?? "later"}`, day: group.day, count: group.orders.length }] : []),
        ...group.orders.map((order) => ({ kind: "order" as const, id: order.id, order })),
    ]);
}

const DAY_NAME: Record<Locale, Intl.DateTimeFormat> = {
    en: new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
    ar: new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
};

/** The name over one day's orders: «اليوم», «البارحة», or the day itself. */
export function dayHeading(day: string | null, { t, language, now = Date.now() }: { t: (key: string) => string; language: Locale; now?: number }): string {
    if (day === null) return t("orders.filter.scheduledLater");
    const today = baghdadDayKey(now);
    if (day === today) return t("orders.dateLabel.today");
    if (day === addDaysToDayKey(today, -1)) return t("orders.dateLabel.yesterday");
    return DAY_NAME[language].format(new Date(`${day}T00:00:00.000Z`));
}
