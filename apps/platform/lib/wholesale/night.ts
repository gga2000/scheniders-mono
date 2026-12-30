import { daysAgo } from "./days";
import type { Money } from "./schemas";

/** Tonight's money as one picture: three layers over the day, each at the hour it really came in. */

const DAY_MINUTES = 24 * 60;
const BAGHDAD_AHEAD = 3 * 60;
/** Minutes since midnight in Baghdad, which keeps one clock all year. */
export const minuteOfDay = (at: string): number => {
    const date = new Date(at);
    return (date.getUTCHours() * 60 + date.getUTCMinutes() + BAGHDAD_AHEAD) % DAY_MINUTES;
};

/** "3:05" and whether it is the morning. */
export function clock(minute: number): { time: string; morning: boolean } {
    const hour = Math.floor(minute / 60) % 24;
    const past = Math.floor(minute % 60);
    return { time: `${hour % 12 || 12}${past ? `:${String(past).padStart(2, "0")}` : ""}`, morning: hour < 12 };
}

export const LAYERS = ["shops", "till", "online"] as const;
export type Layer = (typeof LAYERS)[number];

export interface Night {
    /** The minutes the picture covers. */
    from: number;
    to: number;
    totals: Record<Layer, number>;
    all: number;
    /** The top of each layer at a minute, the lower ones included: the shops lie at the bottom. */
    top: (layer: Layer, minute: number) => number;
    /** The hours written under it. */
    hours: number[];
    /** Every payment of a shop, with the height it reached. */
    pays: { id: string; shop: string; amount: number; minute: number; under: number; over: number }[];
}

const OPENS = 9 * 60;
const SHORTEST = 4 * 60;
/** A payment climbs over this share of the picture, so it reads as a step and not as a wall. */
export const CLIMB = 0.022;
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

export function nightOf(money: Pick<Money, "now" | "hours" | "pays">): Night {
    const now = minuteOfDay(money.now);
    const pays = money.pays.map((p) => ({ ...p, minute: Math.min(minuteOfDay(p.at), now) })).sort((a, b) => a.minute - b.minute);
    const first = Math.min(OPENS, ...money.hours.map((h) => h.hour * 60), ...pays.map((p) => Math.floor(p.minute / 60) * 60));
    const from = Math.max(0, Math.min(first, now - SHORTEST));
    const to = Math.max(now, from + SHORTEST);
    const climb = (to - from) * CLIMB;

    /** The money of an hour comes in evenly over it, the hour still running over what has passed of it. */
    const soFar = (kind: "online" | "till", minute: number) => money.hours.reduce((sum, h) => {
        const start = h.hour * 60;
        const length = Math.max(1, Math.min(60, now - start));
        return sum + h[kind] * Math.max(0, Math.min(1, (minute - start) / length));
    }, 0);
    const shops = (minute: number) => pays.reduce((sum, p) => sum + p.amount * smooth((minute - (p.minute - climb)) / climb), 0);
    // A refund can be larger than the sales before it; a layer never goes under the one it lies on.
    const till = (minute: number) => Math.max(0, soFar("till", minute));
    const online = (minute: number) => Math.max(0, soFar("online", minute));

    let under = 0;
    const step = (to - from) / 60 > 8 ? 2 : 1;
    const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => h * 60 > from + 20 && h * 60 < now - 35 && (h * 60 - Math.ceil(from / 60) * 60) % (step * 60) === 0);
    const totals = { shops: pays.reduce((s, p) => s + p.amount, 0), till: money.hours.reduce((s, h) => s + h.till, 0), online: money.hours.reduce((s, h) => s + h.online, 0) };
    return {
        from,
        to,
        totals,
        all: totals.shops + totals.till + totals.online,
        top: (layer, minute) => shops(minute) + (layer === "shops" ? 0 : till(minute)) + (layer === "online" ? online(minute) : 0),
        hours,
        pays: pays.map((p) => ({ id: p.id, shop: p.shop, amount: p.amount, minute: p.minute, under, over: (under += p.amount) })),
    };
}

export const AGES = ["new", "month", "old"] as const;
export type Age = (typeof AGES)[number];

/** How long the money has been out: under two weeks, up to a month, longer. */
export function debtAges({ today, debts }: Pick<Money, "today" | "debts">): Record<Age, { owed: number; shops: { id: string; name: string; owed: number }[] }> {
    const ages = { new: new Map(), month: new Map(), old: new Map() } as Record<Age, Map<string, { id: string; name: string; owed: number }>>;
    for (const debt of debts) {
        const days = daysAgo(today, debt.day);
        const age = ages[days < 14 ? "new" : days < 30 ? "month" : "old"];
        const known = age.get(debt.shop_id);
        age.set(debt.shop_id, { id: debt.shop_id, name: debt.shop, owed: (known?.owed ?? 0) + debt.owed });
    }
    const said = (age: Age) => {
        const shops = [...ages[age].values()].sort((a, b) => b.owed - a.owed);
        return { owed: shops.reduce((sum, s) => sum + s.owed, 0), shops };
    };
    return { new: said("new"), month: said("month"), old: said("old") };
}
