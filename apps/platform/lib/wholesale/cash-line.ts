import { planSteps } from "@scheniders/shared/wholesale";
import { dinarsLeft } from "./bill-money";
import { dayAfter, daysAgo } from "./days";
import type { HomeShop, OwedBill, Sides } from "./schemas";

/** What the merchant has, what comes and what goes, on one line for the next 30 days. */

export const DAYS_AHEAD = 30;

export interface Coming {
    shop: HomeShop;
    /** The day it is expected; null = late, with no new promise, so nobody knows. */
    day: string | null;
    amount: number;
    why: "promise" | "step" | "due" | "late";
    /** Since when it is late. */
    since: string | null;
}

/** What a shop owes, each part on its own day: the unpaid steps of an agreed plan, then the debts the plan does not cover. */
function owedByDay(debts: Sides["debts"], plan: HomeShop["plan"], today: string): { day: string; amount: number; step: boolean }[] {
    const steps = plan?.agreed_on && plan.still > 0 ? planSteps(plan, today).filter((step) => step.amount > step.paid).map((step) => ({ day: step.day, amount: step.amount - step.paid, step: true })) : [];
    // A plan stands for the oldest debts, as a payment does.
    let covered = steps.reduce((sum, step) => sum + step.amount, 0);
    const rest = debts.flatMap((debt) => {
        const inPlan = Math.min(covered, debt.owed);
        covered -= inPlan;
        return debt.owed > inPlan ? [{ day: debt.due_on, amount: debt.owed - inPlan, step: false }] : [];
    });
    return [...steps, ...rest].sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * Every dinar the shops owe, once. What a shop promised comes on the day it
 * said, and stands for what it owes since longest; the rest comes on its own
 * day. What is late with no promise has no day: nobody knows.
 */
export function comingFrom(sides: Pick<Sides, "today" | "debts">, shops: readonly HomeShop[]): Coming[] {
    const { today } = sides;
    return shops.flatMap((shop): Coming[] => {
        const parts = owedByDay(sides.debts.filter((debt) => debt.shop_id === shop.id), shop.plan, today);
        const owed = parts.reduce((sum, part) => sum + part.amount, 0);
        const coming: Coming[] = [];
        let promised = shop.promise_on && shop.promise_on >= today ? Math.min(shop.promise_amount ?? owed, owed) : 0;
        if (promised > 0) coming.push({ shop, day: shop.promise_on, amount: promised, why: "promise", since: null });
        for (const part of parts) {
            const said = Math.min(promised, part.amount);
            promised -= said;
            if (part.amount === said) continue;
            const late = part.day < today;
            coming.push({ shop, day: late ? null : part.day, amount: part.amount - said, why: late ? "late" : part.step ? "step" : "due", since: late ? part.day : null });
        }
        return coming;
    }).sort((a, b) => (a.day ?? LAST).localeCompare(b.day ?? LAST) || b.amount - a.amount);
}
/** After every day. */
const LAST = "9";

/** A bill he still owes, its dinars today, and the day it leaves his hand: a day that passed means now; null = no day written. */
export interface Going {
    bill: OwedBill;
    day: string | null;
    amount: number;
}

export function goingOut(sides: Pick<Sides, "today" | "bills" | "rate">, later: Readonly<Record<string, string>> = {}): Going[] {
    return sides.bills.filter((bill) => bill.paid_on === null).map((bill) => {
        const day = later[bill.id] ?? bill.due_on;
        return { bill, day: day !== null && day < sides.today ? sides.today : day, amount: dinarsLeft(bill, sides.rate) };
    });
}

export interface CashDay {
    day: string;
    /** In his hand when the day ends. */
    cash: number;
    in: Coming[];
    out: Going[];
}

export interface CashLine {
    days: CashDay[];
    /** The first day he is short, and the most he is short by in the whole month; null when it lasts. */
    short: { day: string; in_days: number; most: number } | null;
}

export function cashLine(sides: Pick<Sides, "today">, cash: { now: number; daily: number }, coming: readonly Coming[], going: readonly Going[]): CashLine {
    let hand = cash.now;
    const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i): CashDay => {
        const day = dayAfter(sides.today, i);
        const arrives = coming.filter((one) => one.day === day);
        const leaves = going.filter((one) => one.day === day);
        hand += (i ? cash.daily : 0) + arrives.reduce((sum, one) => sum + one.amount, 0) - leaves.reduce((sum, one) => sum + one.amount, 0);
        return { day, cash: hand, in: arrives, out: leaves };
    });
    const first = days.find((one) => one.cash < 0);
    return { days, short: first ? { day: first.day, in_days: daysAgo(first.day, sides.today), most: -Math.min(...days.map((one) => one.cash)) } : null };
}

const A_WEEK = 7;

/** The bill worth asking a week more for: the biggest of those that leave before he is short. The suppliers' own word is needed, so only one. */
export function billToDelay(line: CashLine, going: readonly Going[]): { bill: OwedBill; day: string } | null {
    if (!line.short) return null;
    const until = line.short.day;
    const [most] = going.filter((one) => one.day !== null && one.day <= until && one.amount > 0).sort((a, b) => b.amount - a.amount);
    return most?.day ? { bill: most.bill, day: dayAfter(most.day, A_WEEK) } : null;
}
