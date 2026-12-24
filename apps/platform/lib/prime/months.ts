import { primeRecentMonths } from "@/lib/prime/month-report";
import { primeGroupOutcome, primeShare } from "@/lib/prime/returns";

/** One row of prime_month_groups(): a Baghdad month's parcels that share Prime's status and step. */
export interface PrimeMonthGroup {
    /** YYYY-MM. */
    month: string;
    shipmentStatus: string | null;
    stepCode: string | null;
    cancelled: boolean;
    parcels: number;
}

export interface PrimeMonthRate {
    month: string;
    delivered: number;
    returned: number;
    /** Share delivered, 0–100 with one decimal; null for a month Prime finished nothing in. */
    deliveredRate: number | null;
}

export const PRIME_MONTHS_SHOWN = 6;

/** The last six months, oldest first (delivery page idea n10); a month without parcels stays, empty. */
export function primeMonthRates(groups: readonly PrimeMonthGroup[], now: number): PrimeMonthRate[] {
    const months = new Map(primeRecentMonths(now, PRIME_MONTHS_SHOWN).reverse().map((month) => [month, { delivered: 0, returned: 0 }]));
    for (const g of groups) {
        const month = months.get(g.month);
        const outcome = primeGroupOutcome(g);
        if (month && outcome) month[outcome] += g.parcels;
    }
    return [...months].map(([month, m]) => ({ month, ...m, deliveredRate: primeShare(m.delivered, m.delivered + m.returned) }));
}
