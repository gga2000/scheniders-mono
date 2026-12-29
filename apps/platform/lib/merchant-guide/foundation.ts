// =====================================================================
// Merchant guide — the foundation phase, read from the real shop
// =====================================================================
// Phase 1 of the guide has three steps, and each one is "done" only when the
// shop itself says so. Nothing here is a button the merchant pressed:
//
//   shop      the store has a name and a logo
//   product   at least one live product has a photo, a price and stock
//   open      the merchant published the store, and the published store
//             passes `shop` too, so what shoppers see has a name and a logo
//
// Delivery prices are not part of it (Ali, 28 Nov: not important at the
// start). Until a shop sets them, checkout charges the platform's default
// fee; the follow-up delivery tour shows where to set them (tours.ts).
//
// `shop` reads the draft, because the editor saves there as the merchant
// types; `open` reads what is live. Every store is published once at
// sign-up, with the default look stamped "signup", and the guide's shop step
// saves the name and logo straight onto that live store
// (PATCH /api/tenant/identity). So a live store still carrying the stamp is
// not open yet: the merchant's own publish from the editor drops it.
// =====================================================================

import type { StoreConfigV2 } from "@scheniders/shared";
import { isSignupDefault } from "@/lib/store-onboarding-state";

export const FOUNDATION_STEPS = ["shop", "product", "open"] as const;
export type FoundationStep = (typeof FOUNDATION_STEPS)[number];

export type FoundationStatus = Record<FoundationStep, boolean>;

export interface FoundationInput {
    /** What the editor holds now (draft, else the live config). */
    working: StoreConfigV2 | null;
    /** What shoppers see: the sign-up default (stamped "signup") until the merchant publishes. */
    published: StoreConfigV2 | null;
    /** Live products that have a photo, a price above zero and stock. */
    readyProducts: number;
}

export function hasShopDetails(config: StoreConfigV2 | null): boolean {
    const identity = config?.brand_kit?.identity;
    return Boolean(identity?.name?.trim()) && Boolean(identity?.logo_url?.trim());
}

export function foundationStatus(input: FoundationInput): FoundationStatus {
    return {
        shop: hasShopDetails(input.working),
        product: input.readyProducts > 0,
        open: input.published !== null && !isSignupDefault(input.published) && hasShopDetails(input.published),
    };
}

/**
 * The product step, once done in the basics, stays done: hiding the shop's
 * only product or selling it out later doesn't send the owner back to the
 * product lesson (audit, 25 Dec). `productReadyBefore` is the saved moment
 * the first product was ready (phases.product_ready_at). The other steps
 * keep reading the shop as it is.
 */
export function withProductKept(status: FoundationStatus, productReadyBefore: boolean): FoundationStatus {
    return productReadyBefore && !status.product ? { ...status, product: true } : status;
}

/**
 * The order the steps come in. A merchant with no logo yet can put the shop
 * step off («بعدين», Ali 28 Nov): the product comes first, and the logo
 * comes back before the shop opens, since opening needs it.
 */
export function foundationOrder(logoLater: boolean): readonly FoundationStep[] {
    return logoLater ? ["product", "shop", "open"] : FOUNDATION_STEPS;
}

/** The first step still to do, or null when the foundation is finished. */
export function nextFoundationStep(status: FoundationStatus, logoLater = false): FoundationStep | null {
    return foundationOrder(logoLater).find((step) => !status[step]) ?? null;
}

export function foundationDoneCount(status: FoundationStatus): number {
    return FOUNDATION_STEPS.filter((step) => status[step]).length;
}

/**
 * A card of the basics: one of the three steps, the look right after the
 * logo, or the practice after the first product.
 */
export type BasicsCard = FoundationStep | "look" | "practice";

/**
 * The look card comes right after the logo (Ali's vote, 25 Dec): three whole
 * looks for what the shop sells, each one as it was drawn, until the
 * merchant picks one or carries on with the one the shop has. It is not a
 * fourth step: the shop already has a look, so nothing waits on it. A shop
 * its customers already see has a look they know, and is never asked.
 */
export function lookCardDue(status: FoundationStatus, lookPicked: boolean): boolean {
    return status.shop && !status.open && !lookPicked;
}

/**
 * Where «رجوع» goes from a basics card (Ali, 29 Nov: back on every step).
 * It retraces the way the merchant came: the welcome questions before the
 * first step, the look right after the logo, the practice before opening,
 * done or not (Ali, 16 Dec: it went past the practice to the product). A
 * logo put off for later comes back once the product and its practice are
 * done, so from there «رجوع» goes to the practice, and its look comes
 * before opening; before that, the shop step is still the first one, and
 * goes to the welcome.
 */
export function cardBefore(card: BasicsCard, { logoLater, practiceDone }: { logoLater: boolean; practiceDone: boolean }): BasicsCard | "welcome" {
    switch (card) {
        case "shop":
            return logoLater && practiceDone ? "practice" : "welcome";
        case "look":
            return "shop";
        case "product":
            return logoLater ? "shop" : "look";
        case "practice":
            return "product";
        case "open":
            return logoLater ? "look" : "practice";
    }
}

/**
 * Whether a step can be shown again over `next`: one that is finished, or
 * one the merchant passed on the way (the shop step whose logo was put off).
 */
export function canRevisit(step: FoundationStep, next: FoundationStep, status: FoundationStatus): boolean {
    return step !== next && (status[step] || FOUNDATION_STEPS.indexOf(step) < FOUNDATION_STEPS.indexOf(next));
}
