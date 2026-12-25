import type { HillPoint } from "@scheniders/ui/hill-chart";
import { formatIqdCompact } from "@scheniders/shared";
import { toBaghdadDayKey } from "@/lib/order-window";
import { shortDay } from "@/lib/offers/offer-dates";

/** Money over time as a hill, with the point that matters. */
export interface MoneyHill {
    points: HillPoint[];
    highlight: number;
    /** What each point is: one payment, or one day of orders. */
    of: "payments" | "days";
}

/** Fewer points than this make a step, not a hill. */
const FEWEST = 3;

const point = (day: string, amount: number): HillPoint => ({ label: shortDay(day), value: amount, text: formatIqdCompact(amount) });

const MOST_PAYMENTS = 8;

/** A courier's latest payments up to this one, which stands out at the end. */
export function paymentsHill(payments: readonly { id: number; amount: number; at: string | null }[], id: number): MoneyHill | null {
    const dated = payments
        .flatMap((p) => {
            const day = toBaghdadDayKey(p.at);
            return p.at !== null && day !== null ? [{ id: p.id, amount: p.amount, time: Date.parse(p.at), day }] : [];
        })
        .sort((a, b) => a.time - b.time);
    const upTo = dated.slice(0, dated.findIndex((p) => p.id === id) + 1).slice(-MOST_PAYMENTS);
    if (upTo.length < FEWEST) return null;
    return { points: upTo.map((p) => point(p.day, p.amount)), highlight: upTo.length - 1, of: "payments" };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOST_DAYS = 12;

/** What each day's orders brought in one payment file, the best day standing out. */
export function daysHill(rows: readonly { entryDate: string; netToMerchant: number }[]): MoneyHill | null {
    const byDay = new Map<string, number>();
    for (const { entryDate, netToMerchant } of rows) {
        if (DAY.test(entryDate)) byDay.set(entryDate, (byDay.get(entryDate) ?? 0) + netToMerchant);
    }
    const days = [...byDay].sort(([a], [b]) => a.localeCompare(b)).slice(-MOST_DAYS);
    if (days.length < FEWEST) return null;
    const best = Math.max(...days.map(([, amount]) => amount));
    return { points: days.map(([day, amount]) => point(day, amount)), highlight: days.findIndex(([, amount]) => amount === best), of: "days" };
}
