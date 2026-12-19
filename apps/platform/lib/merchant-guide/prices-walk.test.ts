import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import { GUIDE_LINES } from "./script";
import { PRICES_WALK, PRICES_WALK_PLACES, pricesFeeLine, pricesWalkFilled, pricesWalkPart } from "./prices-walk";

const base = { mode: "unset" as const, unpublished: false, feeChecked: false };

describe("the delivery prices walk (Ali, 19 Dec: help the merchant set the prices, click by click)", () => {
    it("starts on how customers pay", () => {
        expect(pricesWalkPart(base)).toBe("mode");
    });

    it("a paid answer waits on the price until Next, then asks to publish", () => {
        expect(pricesWalkPart({ ...base, mode: "flat", unpublished: true })).toBe("fee");
        expect(pricesWalkPart({ ...base, mode: "by_governorate", unpublished: true })).toBe("fee");
        expect(pricesWalkPart({ mode: "flat", unpublished: true, feeChecked: true })).toBe("publish");
        expect(pricesWalkPart({ mode: "flat", unpublished: false, feeChecked: true })).toBe("done");
    });

    it("free delivery has no price to type", () => {
        expect(pricesWalkPart({ ...base, mode: "free", unpublished: true })).toBe("publish");
        expect(pricesWalkPart({ ...base, mode: "free" })).toBe("done");
        expect(pricesWalkFilled({ ...base, mode: "free", unpublished: true })).toEqual({ mode: true, fee: true, publish: false });
    });

    it("never ticks publish before the prices are picked", () => {
        expect(pricesWalkFilled(base)).toEqual({ mode: false, fee: false, publish: false });
        expect(pricesWalkFilled({ ...base, mode: "flat" }).publish).toBe(false);
    });

    it("a price per governorate also points at its table", () => {
        expect(pricesFeeLine("by_governorate")).toBe("courier.pricesFeeByGov");
        expect(pricesFeeLine("flat")).toBe("courier.pricesFee");
    });

    it("every part has its line and label in both languages", () => {
        for (const part of PRICES_WALK) {
            const place = PRICES_WALK_PLACES[part];
            expect(GUIDE_LINES).toHaveProperty(place.line);
            expect(translations.ar).toHaveProperty(place.labelKey);
            expect(translations.en).toHaveProperty(place.labelKey);
        }
        for (const line of ["courier.pricesFeeByGov", "courier.pricesDone"] as const) expect(GUIDE_LINES).toHaveProperty(line);
    });
});
