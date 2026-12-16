import { hoursAndMinutes, ordersSavedMinutes } from "@/lib/merchant-guide/value";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The time Fermi gave back for this many real orders, in words: «ساعتين و10 دقايق». Empty with no orders. */
export function savedTimeText(t: Translate, orders: number): string {
    const saved = hoursAndMinutes(ordersSavedMinutes(orders));
    return [
        saved.hours > 0 ? t("guide.meter.hours", { count: saved.hours }) : null,
        saved.minutes > 0 ? t("guide.value.minutes", { count: saved.minutes }) : null,
    ]
        .filter((part): part is string => part !== null)
        .join(t("guide.meter.and"));
}
