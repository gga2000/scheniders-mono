/**
 * What one piece of a supplier's bill really cost at the merchant's door, in
 * dinars. The database counts it the same way when the bill is saved and has
 * the last word (wholesale_save_bill); its test and this file's test share
 * their examples.
 */

export type BillCurrency = "usd" | "iqd";

export interface BillCosts {
    /** Dinars for one of the bill's own money: the dollar, or 1. */
    rate: number;
    /** What the supplier is owed. Less than its lines come to when he gave a discount. */
    total: number;
    /** In the bill's money. */
    shipping: number;
    /** A share of the goods: 5 = 5%. */
    customs: number;
    /** The porters and the truck here, in dinars. */
    work: number;
    /** Shipping and porters by what a piece is worth, or the same on every piece. */
    spread: "value" | "piece";
}

export function landedCosts(bill: BillCosts, lines: readonly { qty: number; unit: number }[]): number[] {
    const worth = lines.reduce((sum, line) => sum + line.qty * line.unit, 0);
    const pieces = lines.reduce((sum, line) => sum + line.qty, 0);
    if (worth <= 0 || pieces <= 0) return lines.map(() => 0);
    const extra = bill.shipping * bill.rate + bill.work;
    return lines.map(({ unit }) => Math.round((unit * bill.total * bill.rate * (1 + bill.customs / 100)) / worth + extra * (bill.spread === "piece" ? 1 / pieces : unit / worth)));
}
