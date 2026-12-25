import { buildMonthlyInvoice, type InvoiceTransaction } from "./monthly-invoice";

export interface WalletMonthSummary {
    /** Top-ups and corrections in the shop's favour, less top-ups our staff took back. */
    moneyIn: number;
    /** What the shop paid, less the fees given back for deliveries that were undone. */
    fees: number;
    /** Orders charged, less the ones undone. Never below 0: a delivery undone here may have been charged the month before. */
    orders: number;
    /** The balance after the month's last movement. */
    left: number;
}

/** "2026-12" as «12/2026»: months are numbers here, not names (Ali, 24 Dec). */
export function monthNumber(month: string): string {
    const [y, m] = month.split("-");
    return `${m}/${y}`;
}

/** One month's line in the wallet history. The sums are the monthly invoice's, so the two always agree. */
export function summarizeWalletMonth(month: string, transactions: readonly InvoiceTransaction[], openingBalance: number): WalletMonthSummary {
    const inv = buildMonthlyInvoice({ month, storeName: "", displayId: null, transactions, openingBalance });
    const charged = inv.lines.reduce((n, l) => (l.kind === "delivered" || l.kind === "orderCharge" ? n + l.count : n), 0);
    return {
        moneyIn: inv.topups.reduce((n, topup) => n + topup.amount, 0) + inv.otherCredits - inv.takenBack,
        fees: inv.charged - inv.feeRefunds.total,
        orders: Math.max(0, charged - inv.feeRefunds.count),
        left: inv.closingBalance,
    };
}
