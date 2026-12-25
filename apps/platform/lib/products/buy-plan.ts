import type { Product, ProductSupplier } from "@/types/product";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/utils/supply-reorder";
import { sizesOnSale } from "./size-stock";
import { dailyRate, type PulseMap } from "./stock-pulse";

/** How long the merchant wants the new pieces to last. */
export const COVER_DAYS = [14, 30, 60] as const;
export type CoverDays = (typeof COVER_DAYS)[number];

export interface BuyUnit {
    /** The size's id; null for a product without sizes. */
    variantId: string | null;
    name: string | null;
    /** Pieces a day while it was on the shelf. */
    rate: number;
    /** Free to sell now. Below zero: already promised to orders. */
    have: number;
    /** On an order that was sent and has not arrived. */
    coming: number;
    /** Days until it runs out, counting what is coming; null when it does not sell. */
    daysLeft: number | null;
}

export interface BuyRow {
    product: Product;
    units: BuyUnit[];
    /** The soonest any size (or the product) runs out. */
    daysLeft: number;
    rate: number;
    leadDays: number;
    supplier: ProductSupplier | null;
    /** What to buy per unit, in the order of `units`. */
    suggested: number[];
}

/** Pieces still on their way, by size id, or by product id for a product without sizes. */
export type ComingMap = ReadonlyMap<string, number>;

const daysLeft = (have: number, rate: number): number | null => (rate > 0 ? Math.max(0, Math.floor(have / rate)) : null);

/** The supplier this product is bought from. */
export const mainSupplier = (suppliers: readonly ProductSupplier[] | undefined): ProductSupplier | null =>
    suppliers?.find((s) => s.is_primary) ?? suppliers?.[0] ?? null;

function buyUnits(product: Product, pulses: PulseMap, coming: ComingMap): BuyUnit[] {
    const sizes = sizesOnSale(product);
    const unit = (id: string, variantId: string | null, name: string | null, have: number): BuyUnit => {
        const rate = dailyRate(pulses.get(id));
        const onTheWay = coming.get(id) ?? 0;
        return { variantId, name, rate, have, coming: onTheWay, daysLeft: daysLeft(have + onTheWay, rate) };
    };
    // A count below zero is pieces sold and already gone, not pieces to buy again; the orders still waiting are in the reserved ones.
    const free = (s: { stock_quantity?: number; reserved_quantity?: number }) => Math.max(0, s.stock_quantity ?? 0) - (s.reserved_quantity ?? 0);
    if (sizes.length === 0) return [unit(product.id, null, null, free(product))];
    return sizes.map((s) => unit(s.id, s.id, s.name, free(s)));
}

/** What each unit needs to last until the order arrives and `cover` days after. */
function needs(units: readonly BuyUnit[], leadDays: number, cover: number): number[] {
    return units.map((u) => Math.max(0, Math.ceil(u.rate * (leadDays + cover) - u.have - u.coming)));
}

/** One product's line in an order, whether it is running out or the merchant added it. */
export function buyRow(product: Product, suppliers: readonly ProductSupplier[] | undefined, pulses: PulseMap, coming: ComingMap, cover: number): BuyRow {
    const units = buyUnits(product, pulses, coming);
    const supplier = mainSupplier(suppliers);
    const leadDays = supplier?.lead_time_days ?? DEFAULT_LEAD_TIME_DAYS;
    const wanted = needs(units, leadDays, cover);
    const total = wanted.reduce((n, x) => n + x, 0);
    const least = supplier?.minimum_order_quantity ?? 0;
    return {
        product,
        units,
        daysLeft: Math.min(...units.map((u) => u.daysLeft ?? Infinity)),
        rate: units.reduce((n, u) => n + u.rate, 0),
        leadDays,
        supplier,
        suggested: total > 0 && total < least ? splitOverSizes(least, units) : wanted,
    };
}

/**
 * What to order now, the soonest to run out first: anything that sells and
 * would run out within two deliveries, with what is on the way counted. A
 * product that stopped selling is never here, however few are left.
 */
export function buyRows(
    products: readonly Product[],
    suppliers: ReadonlyMap<string, ProductSupplier[]>,
    pulses: PulseMap,
    coming: ComingMap,
    cover: number,
): BuyRow[] {
    return products
        .filter((p) => !p.is_supply && !p.is_filler && !p.is_archived && p.product_type === "physical")
        .map((p) => buyRow(p, suppliers.get(p.id), pulses, coming, cover))
        .filter((r) => r.daysLeft <= r.leadDays * 2)
        .sort((a, b) => a.daysLeft - b.daysLeft || b.rate - a.rate);
}

/**
 * `total` pieces over the sizes so that they all run out around the same day:
 * the size that sells most and has least gets most. Always adds up to `total`.
 */
export function splitOverSizes(total: number, units: readonly Pick<BuyUnit, "rate" | "have" | "coming">[]): number[] {
    if (units.length === 0) return [];
    const selling = units.some((u) => u.rate > 0);
    // Nothing sold yet says nothing about sizes: the same of each.
    const rates = units.map((u) => (selling ? u.rate : 1));
    const stock = units.map((u) => (selling ? u.have + u.coming : 0));

    // Fill the shortest-lived sizes first, up to the day where the pieces run out.
    const order = units.map((_, i) => i).filter((i) => rates[i] > 0).sort((a, b) => stock[a] / rates[a] - stock[b] / rates[b]);
    let day = 0;
    let rateSum = 0;
    let stockSum = 0;
    for (const [n, i] of order.entries()) {
        rateSum += rates[i];
        stockSum += stock[i];
        day = (total + stockSum) / rateSum;
        const next = order[n + 1];
        if (next === undefined || day <= stock[next] / rates[next]) break;
    }

    // A size nobody asks for gets nothing, even when it owes pieces to orders.
    const exact = units.map((_, i) => (rates[i] > 0 ? Math.max(0, rates[i] * day - stock[i]) : 0));
    const pieces = exact.map(Math.floor);
    let left = total - pieces.reduce((n, x) => n + x, 0);
    const byRest = order.filter((i) => exact[i] > 0).sort((a, b) => exact[b] - pieces[b] - (exact[a] - pieces[a]));
    for (const i of byRest) {
        if (left <= 0) break;
        pieces[i] += 1;
        left -= 1;
    }
    return pieces;
}

/**
 * What one piece of each unit costs to buy: as typed for this order, else the
 * supplier's price, else the size's or the product's own cost. Null = unknown
 * (a cost of 0 means "not entered yet").
 */
export function unitCosts(row: Pick<BuyRow, "product" | "units" | "supplier">, typed: number | undefined): (number | null)[] {
    const entered = (cost: number | null | undefined) => (cost && cost > 0 ? Math.round(cost) : null);
    const sizes = new Map((row.product.variants ?? []).map((v) => [v.id, v.cost]));
    return row.units.map((u) =>
        typed !== undefined ? entered(typed) : (entered(row.supplier?.unit_cost) ?? entered(u.variantId ? sizes.get(u.variantId) : null) ?? entered(row.product.cost)),
    );
}

export const piecesOf = (pieces: readonly number[]): number => pieces.reduce((n, x) => n + x, 0);

export interface MessageLine {
    name: string;
    /** The whole line's amount as people say it: «40», «10 كغم». */
    amount: string;
    pieces: number;
    /** Sold by the kilo: its smallest amounts do not add up with pieces. */
    byAmount: boolean;
    sizes: ReadonlyArray<{ name: string; pieces: number }>;
}

/** The text for the supplier: a line per product, its sizes under it, and the pieces in all when every line is in pieces. */
export function supplierMessage(lines: readonly MessageLine[], words: { hello: string; total: (pieces: number) => string; note: string; shop: string }): string {
    const asked = lines.filter((l) => l.pieces > 0);
    const body = asked.map((l) => {
        const sizes = l.sizes.filter((s) => s.pieces > 0).map((s) => `${s.name} × ${s.pieces}`);
        return sizes.length > 0 ? `• ${l.name}\n   ${sizes.join("  |  ")}` : `• ${l.name} × ${l.amount}`;
    });
    const total = asked.some((l) => l.byAmount) ? "" : words.total(piecesOf(asked.map((l) => l.pieces)));
    const end = [total, words.note, words.shop].filter(Boolean);
    return [words.hello, body.join("\n"), ...end].join("\n\n");
}
