import { comingFrom, type Coming } from "./cash-line";
import { dayAfter, daysAgo } from "./days";
import type { Goal, HomeShop, Sides } from "./schemas";

/**
 * «I need ten million by Thursday»: the fewest shops that can get him there.
 * First the ones that promised, then the ones whose debt is due and who pay,
 * then the others. A guess from how each one paid before, never a promise.
 */

export interface Asked {
    shop: HomeShop;
    /** What to ask it for: what is due, and never more than it ever paid in one day. */
    amount: number;
    why: Coming["why"];
    /** The nearest day of that debt, or since when it is late. */
    day: string;
    /** How it pays: null when it never did. */
    gap: number | null;
    paid: boolean;
    trust: Trust;
}

/** Promised it; pays, and it is due; due, but it is slow or new; not due yet, so it is a favour. */
export type Trust = 0 | 1 | 2 | 3;

const PAYS: Trust = 1;

/** Nobody is asked for less: the message is not worth it. */
const LEAST = 10_000;
/** A shop that let this pass since it last paid, with a debt that is due, does not keep its word. */
const QUIET = 45;

export function askable(sides: Sides, shops: readonly HomeShop[], by: string): Asked[] {
    const { today } = sides;
    const coming = comingFrom(sides, shops);
    return shops.flatMap((shop): Asked[] => {
        const mine = coming.filter((one) => one.shop.id === shop.id);
        const due = mine.filter((one) => one.day === null || one.day <= by);
        const from = due.length ? due : mine;
        if (!from.length) return [];
        const habit = sides.habits.find((one) => one.shop_id === shop.id);
        const promised = due.find((one) => one.why === "promise");
        const owed = from.reduce((sum, one) => sum + one.amount, 0);
        // What it promised is its own word, whatever it paid before.
        const amount = Math.min(owed, Math.max(promised?.amount ?? 0, habit ? habit.most : owed));
        if (amount < Math.min(LEAST, owed)) return [];
        const broke = shop.promise_on !== null && shop.promise_on < today;
        const quiet = shop.last_pay === null || daysAgo(today, shop.last_pay) > QUIET;
        const lead = promised ?? from.find((one) => one.why === "late") ?? from[0];
        return [{
            shop, amount, why: lead.why, day: lead.since ?? lead.day ?? today, gap: habit?.gap ?? null, paid: !!habit,
            trust: promised ? 0 : !due.length ? 3 : habit && !broke && !quiet ? 1 : 2,
        }];
    }).sort((a, b) => a.trust - b.trust || b.amount - a.amount || a.shop.id.localeCompare(b.shop.id));
}

const sumOf = (asked: readonly Asked[]): number => asked.reduce((sum, one) => sum + one.amount, 0);

/**
 * Who to ask for this much. `hand`: the shops he put in (true) or took out
 * (false) himself. Of each kind the biggest first, and the last one is the
 * smallest that still reaches. Whoever turned out not to be needed is left
 * alone, but no good payer makes room for a doubtful one.
 */
export function pickShops(all: readonly Asked[], amount: number, hand: Readonly<Record<string, boolean>> = {}): { picked: Asked[]; sum: number } {
    let picked = all.filter((one) => hand[one.shop.id] === true);
    const rest = all.filter((one) => hand[one.shop.id] === undefined);
    while (rest.length && sumOf(picked) < amount) {
        const left = amount - sumOf(picked);
        const enough = rest.filter((one) => one.trust === rest[0].trust && one.amount >= left);
        const next = enough.at(-1) ?? rest[0];
        rest.splice(rest.indexOf(next), 1);
        picked.push(next);
    }
    if (sumOf(picked) >= amount) {
        for (const one of [...picked].sort((a, b) => b.trust - a.trust || a.amount - b.amount)) {
            const others = picked.filter((other) => other !== one);
            if (hand[one.shop.id] === undefined && sumOf(others.filter((other) => other.trust <= Math.max(PAYS, one.trust) || hand[other.shop.id])) >= amount) picked = others;
        }
    }
    picked = picked.sort((a, b) => a.trust - b.trust || b.amount - a.amount);
    return { picked, sum: sumOf(picked) };
}

const STEP = 250_000;
const LEAST_GOAL = 500_000;

/** What the slider goes over: up to everything the shops can bring, in quarter millions. */
export function goalRange(all: readonly Asked[]): { least: number; most: number; step: number } {
    const step = sumOf(all) < LEAST_GOAL * 4 ? 50_000 : STEP;
    const most = Math.max(step * 2, Math.ceil(sumOf(all) / step) * step);
    return { least: step, most, step };
}

/** The days he can choose from: a few near ones by name. */
export const goalDays = (today: string): string[] => [1, 2, 3, 4, 5, 6, 7].map((days) => dayAfter(today, days));

export interface GoalShop extends Pick<Goal["shops"][number], "amount" | "sent_on" | "link_code" | "got"> {
    shop: HomeShop;
    got: number;
}

export interface GoalView {
    amount: number;
    got: number;
    /** Paid ones first, then the asked ones, then the ones not asked yet. */
    shops: GoalShop[];
    /** Came from shops he did not ask. */
    others: number;
    /** Paid something since. */
    paid: number;
    /** Not asked yet and did not pay. */
    waiting: GoalShop[];
    reached: boolean;
    /** Its day has passed. */
    over: boolean;
}

export function goalView(goal: Goal, shops: readonly HomeShop[], today: string): GoalView {
    const rows = goal.shops.flatMap((one): GoalShop[] => {
        const shop = shops.find((known) => known.id === one.shop_id);
        return shop ? [{ ...one, shop }] : [];
    });
    const place = (one: GoalShop) => (one.got > 0 ? 0 : one.sent_on ? 1 : 2);
    return {
        amount: goal.amount, got: goal.got, shops: rows.toSorted((a, b) => place(a) - place(b) || b.got - a.got || b.amount - a.amount),
        others: Math.max(0, goal.got - goal.shops.reduce((sum, one) => sum + one.got, 0)),
        paid: rows.filter((one) => one.got > 0).length, waiting: rows.filter((one) => !one.sent_on && one.got <= 0),
        reached: goal.got >= goal.amount, over: goal.by_on < today,
    };
}
