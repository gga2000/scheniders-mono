/**
 * The money rules of wholesale («الجملة») that a screen needs before anything is
 * saved: the price of a piece for one shop, which debts a payment closes, and
 * what a return is worth. The database holds the same rules and has the last
 * word (packages/supabase/migrations/*_wholesale_round_*.sql); its test,
 * tests/behaviour/wholesale.test.sql, and this file's test share their examples.
 *
 * Import it as "@scheniders/shared/wholesale", never through the barrel: only
 * the wholesale pages need it.
 */

export const DOZEN = 12;
/** Prices are written in steps of 250 dinars, the smallest note in use. */
export const PRICE_STEP = 250;

/** A plain shop, or a big one that gets every piece a little cheaper. */
export type ShopLevel = "small" | "big";

export interface PriceRules {
    /** The wholesale price as a share of the online price: 50 = half. */
    price_percent: number;
    /** How much less a big shop pays for a piece. */
    big_off: number;
    /** From how many dozens of one product the piece gets cheaper by itself. */
    bulk_dozens: number;
    /** How much cheaper. 0 = never. */
    bulk_off: number;
    /** The dollar the prices stand at today; null = they never followed it. */
    price_rate: number | null;
    /** The dollar on the day the percent was written. */
    percent_rate: number | null;
}

export interface PricedGood {
    /** The price in the merchant's online store. */
    online: number;
    /** What it cost the merchant; null when never written. */
    cost: number | null;
    /** The wholesale price written by hand; null = it follows the percent. */
    price: number | null;
    /** The dollar on the day it was written by hand. */
    at_rate: number | null;
}

const toStep = (n: number) => Math.round(n / PRICE_STEP) * PRICE_STEP;
const upToStep = (n: number) => Math.ceil(n / PRICE_STEP) * PRICE_STEP;

/**
 * The price of a piece for a plain shop: the one written by hand, else the
 * percent of the online price, never under the cost and never under one step.
 *
 * It moves with the dollar from the day it was written, always counted from what
 * was written, so ten small steps end where one big step does. The dollar alone
 * never takes it over the online price.
 */
export function shopPrice(good: PricedGood, rules: PriceRules): number {
    const byHand = good.price !== null;
    const raw = good.price ?? (good.online * rules.price_percent) / 100;
    const from = byHand ? good.at_rate : rules.percent_rate;
    const to = rules.price_rate;
    let price = good.price ?? toStep(raw);
    if (from !== null && to !== null && from !== to) price = Math.max(Math.min(Math.max(good.online, price), toStep((raw * to) / from)), PRICE_STEP);
    return byHand ? price : Math.max(price, upToStep(good.cost ?? 0), PRICE_STEP);
}

/** Costs are kept to the nearest five dinars. */
const COST_STEP = 5;

/** What a good costs once the dollar goes from one rate to another. */
export function costAtRate(cost: number | null, from: number | null, to: number): number | null {
    if (cost === null || cost <= 0 || from === null || from === to) return cost;
    return Math.round((cost * to) / from / COST_STEP) * COST_STEP || cost;
}

/** Something the app takes off by itself never takes a price under the cost. Only the merchant's own hand does. */
function takeOff(good: PricedGood, base: number, off: number): number {
    const floor = Math.min(base, Math.max(good.cost ?? 0, PRICE_STEP));
    return Math.max(floor, base - off);
}

/** The price of a piece for a shop of this level, whatever the quantity. */
export function levelPrice(good: PricedGood, rules: PriceRules, level: ShopLevel): number {
    const base = shopPrice(good, rules);
    return level === "big" ? takeOff(good, base, rules.big_off) : base;
}

/** Whether this many pieces of one product earn the quantity price. A price agreed with the shop stays as agreed. */
export function getsBulk(rules: PriceRules, special: number | null | undefined, qty: number): boolean {
    return rules.bulk_off > 0 && special == null && qty >= rules.bulk_dozens * DOZEN;
}

/** The price of a piece on a list: the one agreed with this shop, else its level's, less what the quantity earns. */
export function priceFor(good: PricedGood, rules: PriceRules, level: ShopLevel, special: number | null | undefined, qty: number): number {
    if (special != null) return special;
    const off = (level === "big" ? rules.big_off : 0) + (getsBulk(rules, special, qty) ? rules.bulk_off : 0);
    return off ? takeOff(good, shopPrice(good, rules), off) : shopPrice(good, rules);
}

export function splitDozens(pieces: number): { dozens: number; pieces: number } {
    return { dozens: Math.floor(pieces / DOZEN), pieces: pieces % DOZEN };
}

/** Which debts a payment closes: the oldest first, as they are given. `over` is what is left of it after all of them. */
export function closeOldestFirst<D extends { left: number }>(debts: readonly D[], amount: number): { debts: (D & { pays: number; after: number })[]; over: number } {
    let rest = Math.max(0, amount);
    const closed = debts.map((debt) => {
        const pays = Math.min(rest, debt.left);
        rest -= pays;
        return { ...debt, pays, after: debt.left - pays };
    });
    return { debts: closed, over: rest };
}

/** Pieces of one product a shop still holds from one list, at that list's price. */
export interface HeldLot {
    source_id: string;
    product_id: string;
    variant_id: string | null;
    price: number;
    pieces: number;
}

/** A list's discount, and how much of it earlier returns already took back. */
export interface ListDiscount {
    source_id: string;
    off: number;
    /** The list before its discount. */
    total: number;
    back_value: number;
    back_off: number;
}

export interface ReturnPick {
    product_id: string;
    variant_id: string | null;
    qty: number;
}

/**
 * What a return is worth. Goods go back at the price of the list they came
 * from, the newest list first (`lots` is in that order), and take their share of
 * that list's discount with them: all of a list back is exactly zero.
 */
export function worthOfReturn(lots: readonly HeldLot[], discounts: readonly ListDiscount[], picks: readonly ReturnPick[]): { value: number; off: number; amount: number; pieces: number } {
    const bySource = new Map<string, number>();
    let pieces = 0;
    for (const pick of picks) {
        let want = pick.qty;
        for (const lot of lots) {
            if (want <= 0) break;
            if (lot.product_id !== pick.product_id || lot.variant_id !== pick.variant_id) continue;
            const take = Math.min(want, lot.pieces);
            want -= take;
            pieces += take;
            bySource.set(lot.source_id, (bySource.get(lot.source_id) ?? 0) + take * lot.price);
        }
    }
    let value = 0, off = 0;
    for (const [source, worth] of bySource) {
        value += worth;
        const list = discounts.find((d) => d.source_id === source);
        if (list && list.total > 0) off += Math.round(list.off * Math.min(1, (list.back_value + worth) / list.total)) - list.back_off;
    }
    return { value, off, amount: value - off, pieces };
}

const DAY_MS = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** How many days `day` is before `today`, both "2026-12-30"; under zero when it is still to come. */
export function daysAgo(today: string, day: string): number {
    return Math.round((at(today) - at(day)) / DAY_MS);
}

/** The day `days` after this one. */
export function dayAfter(day: string, days: number): string {
    return new Date(at(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday. */
export const weekdayOf = (day: string): number => new Date(at(day)).getUTCDay();

/** "30/12" */
export function shortDay(day: string): string {
    const [, month, date] = day.split("-");
    return `${Number(date)}/${Number(month)}`;
}

/** Iraq keeps the same hour all year. */
const BAGHDAD_MS = 3 * 3_600_000;

export type PartOfDay = "morning" | "noon" | "afternoon" | "night";

/** A moment as people in Baghdad say it: its day, "10:30", and the part of the day it falls in; English says am or pm. */
export function clockOf(moment: string | number): { day: string; time: string; part: PartOfDay; half: "am" | "pm" } {
    const here = new Date(new Date(moment).getTime() + BAGHDAD_MS);
    const hour = here.getUTCHours();
    return {
        day: here.toISOString().slice(0, 10),
        time: `${hour % 12 || 12}:${String(here.getUTCMinutes()).padStart(2, "0")}`,
        part: hour < 5 || hour >= 18 ? "night" : hour < 12 ? "morning" : hour < 15 ? "noon" : "afternoon",
        half: hour < 12 ? "am" : "pm",
    };
}

export interface AccountDay {
    day: string;
    balance: number;
    /** Where it stands across the hill, 0 to 1: every day has the same width. */
    at: number;
    /** The day before the first move, there only so that one move has something to climb from. */
    before?: true;
}

const DAYS_SHOWN = 7;
/** Two days close together still get room for their dots. */
const LEAST_GAP = 0.05;
const FROM = 0.055, TO = 0.925;

/**
 * An account as a hill: what was owed at the end of each of the last days
 * something moved, always ending today. `moves` are the ones that change the
 * account, the oldest first.
 */
export function accountHill(moves: readonly { day: string; balance: number }[], today: string): AccountDay[] {
    const byDay = new Map(moves.map((move) => [move.day, move.balance]));
    const days: { day: string; balance: number; before?: true }[] = [...byDay].map(([day, balance]) => ({ day, balance })).slice(-DAYS_SHOWN);
    if (days.at(-1)?.day !== today) days.push({ day: today, balance: days.at(-1)?.balance ?? 0 });
    if (days.length < 2) days.unshift({ day: days[0].day, balance: 0, before: true });
    const gaps = days.map((d, i) => (i ? Math.max(0, daysAgo(d.day, days[i - 1].day)) : 0));
    const all = gaps.reduce((sum, gap) => sum + gap, 0) || 1;
    let along = 0;
    const places = gaps.map((gap, i) => (along += i ? Math.max(gap, all * LEAST_GAP) : 0));
    const width = places[places.length - 1] || 1;
    return days.map((d, i) => ({ ...d, at: FROM + (places[i] / width) * (TO - FROM) }));
}

/** A debt that comes down a step every week. `still` is what is left of it. */
export interface Plan {
    total: number;
    step: number;
    first_on: string;
    still: number;
}

export interface PlanStep {
    day: string;
    amount: number;
    /** How much of it is already paid. */
    paid: number;
    /** Its day has passed and it is not all paid. */
    late: boolean;
}

/** What is paid closes the first steps, as in the database (wholesale_plan_state). The last step is what is left over. */
export function planSteps(plan: Plan, today: string): PlanStep[] {
    const done = plan.total - plan.still;
    return Array.from({ length: Math.ceil(plan.total / plan.step) }, (_, i) => {
        const day = dayAfter(plan.first_on, i * 7);
        const amount = Math.min(plan.step, plan.total - i * plan.step);
        const paid = Math.min(Math.max(done - i * plan.step, 0), amount);
        return { day, amount, paid, late: paid < amount && day < today };
    });
}

/** The notes a step is paid in. */
const STEP_NOTE = 5_000;

/** One step of a debt over this many weeks: the same every week, in whole notes. */
export const weeklyStep = (total: number, weeks: number): number => Math.min(total, Math.ceil(total / weeks / STEP_NOTE) * STEP_NOTE);
