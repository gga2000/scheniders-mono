import { expect, it } from "vitest";
import type { AdLimit } from "@/lib/ads-products";
import type { OfferProduct } from "@/lib/offers/offers-view";
import type { AdsRow } from "../page/ads-rows";
import type { RowProduct } from "./use-ads-and-products";
import { worstLosingAd } from "./losing-ad";

const oud = { id: "oud", name: "Oud Royal 100ml", short_name: "Oud" } as OfferProduct;
const measured: AdLimit = { kind: "measured", amount: 10000, from: { ended: 20, paid: 15, refused: 3, cancelled: 2, uncosted: 0, kept: 200000, productId: "oud" } };
const ad = (name: string, spendIqd: number, orders: number, over: { limit?: AdLimit; lastSpendDate?: string } = {}) => ({
    row: { id: name, name, spendIqd, lastSpendDate: over.lastSpendDate ?? "2026-12-24" } as AdsRow,
    answer: {
        sells: { kind: "product", productId: "oud", own: true },
        product: oud,
        guessed: false,
        limit: over.limit ?? measured,
        reading: orders ? { cost: spendIqd / orders, verdict: "losing" } : { cost: null, verdict: "silent" },
    } satisfies RowProduct,
});

it("names the running ad that lost the most past its limit, not the one with the highest cost", () => {
    const small = ad("small", 60000, 3); // 20,000 an order, 30,000 lost
    const big = ad("big", 600000, 40); // 15,000 an order, 200,000 lost
    expect(worstLosingAd([small, big], "2026-12-23")).toEqual({ name: "big", product: "Oud", cost: 15000, limit: 10000, spendIqd: 600000 });
});

it("leaves out an ad that stopped, one with only an estimate, and one that wins", () => {
    const stopped = ad("stopped", 600000, 40, { lastSpendDate: "2026-12-10" });
    const guess = ad("guess", 600000, 40, { limit: { kind: "estimate", amount: 10000, paidShare: 0.7 } });
    const winning = { ...ad("winning", 60000, 10), answer: { ...ad("winning", 60000, 10).answer, reading: { cost: 6000, verdict: "winning" as const } } };
    expect(worstLosingAd([stopped, guess, winning, { row: ad("new", 1, 0).row, answer: null }], "2026-12-23")).toBeNull();
    expect(worstLosingAd([ad("a", 600000, 40)], null)).toBeNull();
});

it("counts all the spend of an ad no order was seen from", () => {
    expect(worstLosingAd([ad("none", 90000, 0), ad("some", 60000, 3)], "2026-12-23")).toMatchObject({ name: "none", cost: null });
});
