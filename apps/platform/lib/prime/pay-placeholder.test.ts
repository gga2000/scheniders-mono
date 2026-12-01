import { describe, expect, it } from "vitest";
import { PRIME_PAY_PLACEHOLDER_IQD, primeCollectIqd } from "./pay-placeholder";

/*
 * Money N-04: a parcel where the driver pays the customer goes to Prime with
 * the 1 IQD placeholder on its receipt, which the Orders page's Prime row
 * added to the cash on the road. Nothing is collected on such a parcel.
 */

const sale = { price: 25_000, delivery_fee: 5_000, payment_status: "cod" };
const refund = { price: -20_000, delivery_fee: 0, payment_status: "cod", is_return: true };
const cheaperSwap = { price: -5_000, delivery_fee: 0, payment_status: "cod", is_replacement: true };
const dearerSwap = { price: 7_000, delivery_fee: 3_000, payment_status: "cod", is_replacement: true };

describe("primeCollectIqd", () => {
    it("counts what Prime's receipt carries on a sale, else the cash at the door", () => {
        expect(primeCollectIqd(30_000, sale)).toBe(30_000);
        expect(primeCollectIqd(null, sale)).toBe(30_000);
    });

    it("counts 0 for the placeholder on a refund, where the driver pays the customer", () => {
        expect(PRIME_PAY_PLACEHOLDER_IQD).toBe(1);
        expect(primeCollectIqd(PRIME_PAY_PLACEHOLDER_IQD, refund)).toBe(0);
        expect(primeCollectIqd(null, refund)).toBe(0);
    });

    it("counts 0 for the placeholder on a replacement that pays the customer the difference", () => {
        expect(primeCollectIqd(PRIME_PAY_PLACEHOLDER_IQD, cheaperSwap)).toBe(0);
    });

    it("still counts a replacement that collects the difference", () => {
        expect(primeCollectIqd(10_000, dearerSwap)).toBe(10_000);
        expect(primeCollectIqd(null, dearerSwap)).toBe(10_000);
    });

    it("keeps a real 1 IQD on a sale: only a parcel that pays the customer carries the placeholder", () => {
        expect(primeCollectIqd(1, sale)).toBe(1);
    });
});
