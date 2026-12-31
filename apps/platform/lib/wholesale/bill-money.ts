import { formatCount } from "@/lib/utils";
import type { BillCurrency } from "./landed";
import type { OwedBill } from "./schemas";

/** Money in a supplier's own currency. A debt in dollars stays in dollars. */

const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «$4,560», «$9.50», «750,000». */
export const billMoney = (amount: number, currency: BillCurrency): string => {
    if (currency === "iqd") return formatCount(Math.round(amount));
    const rounded = Math.round(amount * 100) / 100;
    return `$${Number.isInteger(rounded) ? formatCount(rounded) : cents.format(rounded)}`;
};

/** Printed prices are rounded: a hair apart is the same number. */
export const sameMoney = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(0.02, Math.max(a, b) * 0.005);

/** What is still owed on it, in its own money. Two payments of a third each leave no hair behind. */
export const leftOf = (bill: Pick<OwedBill, "total" | "paid">): number => Math.max(0, Math.round((bill.total - bill.paid) * 100) / 100);

/** The same in dinars: a debt in dollars at today's dollar, or at its own when none is written. */
export const dinarsLeft = (bill: Pick<OwedBill, "total" | "paid" | "currency" | "rate">, rate: number | null): number =>
    Math.round(leftOf(bill) * (bill.currency === "usd" ? rate ?? bill.rate ?? 0 : 1));
