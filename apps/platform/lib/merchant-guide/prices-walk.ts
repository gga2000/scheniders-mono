// =====================================================================
// The delivery prices walk (phase «التوصيل»)
// =====================================================================
// On the store editor's delivery screen the light walks the merchant's own
// clicks (Ali, 19 Dec: the old stop only explained, nothing helped set the
// prices): pick how customers pay, check the price, publish. It moves on by
// itself from what the editor holds: the answer picked, then whether the
// store still has changes customers don't see. The price only waits for
// Next, because picking a paid answer already fills one in (5,000).
// =====================================================================

import type { ShippingMode } from "@/lib/shipping-mode";
import type { GuideLineId } from "./script";

export const PRICES_WALK = ["mode", "fee", "publish"] as const;
export type PricesWalkPart = (typeof PRICES_WALK)[number];

export const PRICES_WALK_PLACES: Record<PricesWalkPart, { selector: string; line: GuideLineId; labelKey: string }> = {
    mode: { selector: '[data-guide="shipping-modes"]', line: "courier.pricesMode", labelKey: "guide.prices.mode" },
    fee: { selector: '[data-guide="shipping-fee"]', line: "courier.pricesFee", labelKey: "guide.prices.fee" },
    publish: { selector: '[data-testid="publish-button"]', line: "courier.pricesPublish", labelKey: "guide.prices.publish" },
};

export interface PricesWalkState {
    /** The answer on the delivery screen ("unset" before one is picked). */
    mode: ShippingMode;
    /** The store has changes customers don't see yet. */
    unpublished: boolean;
    /** Next pressed on the price. */
    feeChecked: boolean;
}

const paid = (mode: ShippingMode): boolean => mode === "flat" || mode === "by_governorate";

/** Which parts are done. Free delivery has no price to type, so its price counts as done. */
export function pricesWalkFilled(state: PricesWalkState): Record<PricesWalkPart, boolean> {
    const mode = state.mode !== "unset";
    const fee = mode && (!paid(state.mode) || state.feeChecked);
    return { mode, fee, publish: mode && fee && !state.unpublished };
}

/** The part the light sits on; "done" once the prices are picked and live. */
export function pricesWalkPart(state: PricesWalkState): PricesWalkPart | "done" {
    const filled = pricesWalkFilled(state);
    return PRICES_WALK.find((part) => !filled[part]) ?? "done";
}

/** The line for the price: a price per governorate also has its table to fill. */
export function pricesFeeLine(mode: ShippingMode): GuideLineId {
    return mode === "by_governorate" ? "courier.pricesFeeByGov" : PRICES_WALK_PLACES.fee.line;
}
