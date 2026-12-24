import { primeCountedReason } from "@/lib/prime/reasons";
import { primeGroupOutcome, primeShare, primeSortReasons, type PrimeReturnsReason } from "@/lib/prime/returns";

/** One row of prime_returns_products(): the last 30 days' parcels holding one product that share every field but the count. */
export interface PrimeProductGroup {
    productId: string;
    name: string | null;
    imageUrl: string | null;
    shipmentStatus: string | null;
    stepCode: string | null;
    cancelled: boolean;
    reason: string | null;
    parcels: number;
}

export interface PrimeProductReturns {
    productId: string;
    name: string | null;
    imageUrl: string | null;
    /** Parcels with it that Prime finished: delivered or coming back. */
    finished: number;
    returned: number;
    rate: number;
    /** Why most of them came back; null when nothing was recorded. */
    topReason: PrimeReturnsReason | null;
    /** Comes back far more than the store's parcels do. */
    high: boolean;
}

/** Fewer finished parcels than this prove nothing about a product. */
const HIGH_MIN_FINISHED = 20;
/** Points above the store's own rate that earn the red mark. */
const HIGH_POINTS = 8;

/** Which product comes back (delivery page idea n3): the marked ones first, then the most returned. */
export function primeProductReturns(groups: readonly PrimeProductGroup[], storeRate: number | null): PrimeProductReturns[] {
    const products = new Map<string, { name: string | null; imageUrl: string | null; finished: number; returned: number; reasons: Map<string | null, number> }>();
    for (const g of groups) {
        const outcome = primeGroupOutcome(g);
        if (outcome === null) continue;
        const p = products.get(g.productId) ?? { name: null, imageUrl: null, finished: 0, returned: 0, reasons: new Map<string | null, number>() };
        p.name ??= g.name;
        p.imageUrl ??= g.imageUrl;
        p.finished += g.parcels;
        if (outcome === "returned") {
            p.returned += g.parcels;
            const reason = primeCountedReason(g.reason);
            p.reasons.set(reason, (p.reasons.get(reason) ?? 0) + g.parcels);
        }
        products.set(g.productId, p);
    }
    return [...products]
        .map(([productId, { reasons, ...p }]) => {
            const rate = primeShare(p.returned, p.finished) ?? 0;
            return {
                productId,
                ...p,
                rate,
                topReason: primeSortReasons(reasons).find((r) => r.reason !== null) ?? null,
                high: storeRate !== null && p.finished >= HIGH_MIN_FINISHED && rate >= storeRate + HIGH_POINTS,
            };
        })
        .sort((a, b) => Number(b.high) - Number(a.high) || b.returned - a.returned || b.finished - a.finished);
}
