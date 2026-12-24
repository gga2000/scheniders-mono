/** How a Prime payment's money can reach the store. */
export const PRIME_RECEIVED_METHODS = ["cash", "qi", "transfer"] as const;
export type PrimeReceivedMethod = (typeof PRIME_RECEIVED_METHODS)[number];

/** The store's own tick on a payment: the money is here. */
export interface PrimeReceived {
    /** The Baghdad day it arrived, `YYYY-MM-DD`. */
    on: string;
    method: PrimeReceivedMethod;
    /** Who ticked it, when known. */
    by: string | null;
}

interface PaymentMoney {
    amount: number;
    /** Prime's own mark that the money was handed over (confirmedReception). */
    confirmed: boolean;
    received: PrimeReceived | null;
    /** Closed in our books, or null while it waits for the administrator. */
    approval: object | null;
}

/**
 * Where a payment's money is: `ticked` when the store said it arrived, `prime`
 * when only Prime says it was handed over, `out` when nobody has said so yet.
 */
export type PrimeMoneyPlace = "ticked" | "prime" | "out";

export function primeMoneyPlace(payment: Pick<PaymentMoney, "confirmed" | "received">): PrimeMoneyPlace {
    if (payment.received) return "ticked";
    return payment.confirmed ? "prime" : "out";
}

export interface PrimeMoneySum {
    count: number;
    amount: number;
}

/**
 * The two questions a payment asks, kept apart: `out` is money Prime paid that
 * has not reached the store, and `toApprove` is payments whose numbers nobody
 * has checked (most of them are long in the store's hands, so they are not
 * money Prime still holds).
 */
export function primePaymentSums(payments: readonly PaymentMoney[]): { out: PrimeMoneySum; toApprove: PrimeMoneySum } {
    const out = { count: 0, amount: 0 };
    const toApprove = { count: 0, amount: 0 };
    for (const p of payments) {
        if (primeMoneyPlace(p) === "out") {
            out.count += 1;
            out.amount += p.amount;
        }
        if (p.approval === null) {
            toApprove.count += 1;
            toApprove.amount += p.amount;
        }
    }
    return { out, toApprove };
}
