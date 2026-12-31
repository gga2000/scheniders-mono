import { daysAgo } from "./days";
import type { Melt } from "./schemas";

/** What the dollar took from the money that is out with the shops: the same dinars buy fewer goods than on the day they were owed. */

const CARTON = 36;
const HUNDRED = 100;

export interface MeltRow {
    id: string;
    shop: string;
    owed: number;
    /** Since its oldest debt. */
    days: number;
    /** Dinars more it would take to buy the same goods. */
    lost: number;
}

export interface Melted {
    owed: number;
    /** What it is counted in: cartons of his own goods, or hundreds of dollars where no cost is written. */
    unit: "cartons" | "hundreds";
    /** What it bought on the days it was owed, and what it buys at this dollar. */
    bought: number;
    buys: number;
    lost: number;
    /** The shops whose debt lost the most first. */
    shops: MeltRow[];
}

/** Whether the dollar moved since any of the open debts was written. Before that there is nothing to show. */
export const hasMelted = (melt: Melt): melt is Melt & { rate: number } => melt.rate !== null && melt.debts.some((debt) => debt.rate !== null && debt.rate !== melt.rate);

/** The open debts at this dollar. */
export function meltedAt(melt: Melt & { rate: number }, dollar: number): Melted {
    const unit = melt.piece_cost ? "cartons" : "hundreds";
    const priceNow = melt.piece_cost ? melt.piece_cost * CARTON : melt.rate * HUNDRED;
    /** Goods follow the dollar. */
    const priceAt = (rate: number) => (priceNow * rate) / melt.rate;
    const shops = new Map<string, MeltRow>();
    let owed = 0, bought = 0;
    for (const debt of melt.debts) {
        const then = debt.rate ?? melt.rate;
        owed += debt.owed;
        bought += debt.owed / priceAt(then);
        const row = shops.get(debt.shop_id) ?? { id: debt.shop_id, shop: debt.shop, owed: 0, days: 0, lost: 0 };
        shops.set(debt.shop_id, { ...row, owed: row.owed + debt.owed, days: Math.max(row.days, daysAgo(melt.today, debt.day)), lost: row.lost + debt.owed * (dollar / then - 1) });
    }
    const buys = owed / priceAt(dollar);
    return { owed, unit, bought, buys, lost: owed * (bought / buys - 1), shops: [...shops.values()].filter((row) => Math.round(row.lost) > 0).sort((a, b) => b.lost - a.lost) };
}

/** Blocks on the wall: one for each unit while they can be counted by eye, else a fixed number that stands for all. In three to six rows. */
export function wallOf({ bought, buys }: Pick<Melted, "bought" | "buys">): { blocks: number; standing: number; across: number } {
    const blocks = bought >= 12 && bought <= 72 ? Math.round(bought) : 48;
    return { blocks, standing: Math.max(0, Math.min(blocks, Math.round((buys / bought) * blocks))), across: blocks <= 18 ? 6 : blocks <= 32 ? 8 : 12 };
}

/** Whole from ten up, one place under that. */
export const roughly = (units: number): number => (units >= 10 ? Math.round(units) : Math.round(units * 10) / 10);
