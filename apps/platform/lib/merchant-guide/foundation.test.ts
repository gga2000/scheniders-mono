import { describe, expect, it } from "vitest";
import type { StoreConfigV2 } from "@scheniders/shared";
import { canRevisit, cardBefore, foundationDoneCount, foundationStatus, hasShopDetails, lookCardDue, nextFoundationStep, withProductKept } from "./foundation";

function config(parts: {
    name?: string;
    logo?: string;
    shipping?: NonNullable<StoreConfigV2["commerce"]>["shipping"];
}): StoreConfigV2 {
    return {
        brand_kit: { identity: { name: parts.name, logo_url: parts.logo } },
        commerce: parts.shipping ? { shipping: parts.shipping } : undefined,
    } as unknown as StoreConfigV2;
}

const complete = config({ name: "Perfume House", logo: "https://cdn/logo.png" });

describe("hasShopDetails", () => {
    it("needs both a name and a logo", () => {
        expect(hasShopDetails(config({ name: "Shop" }))).toBe(false);
        expect(hasShopDetails(config({ logo: "https://cdn/l.png" }))).toBe(false);
        expect(hasShopDetails(config({ name: "  ", logo: "https://cdn/l.png" }))).toBe(false);
        expect(hasShopDetails(config({ name: "Shop", logo: "https://cdn/l.png" }))).toBe(true);
        expect(hasShopDetails(null)).toBe(false);
    });
});

describe("foundationStatus", () => {
    it("an empty new shop has every step to do, starting with the shop details", () => {
        const status = foundationStatus({ working: null, published: null, readyProducts: 0 });
        expect(status).toEqual({ shop: false, product: false, open: false });
        expect(nextFoundationStep(status)).toBe("shop");
        expect(foundationDoneCount(status)).toBe(0);
    });

    it("reads shop details from the draft, but opening from what is live", () => {
        const status = foundationStatus({ working: complete, published: null, readyProducts: 1 });
        expect(status).toEqual({ shop: true, product: true, open: false });
        expect(nextFoundationStep(status)).toBe("open");
    });

    it("a published store without its logo live is not open yet", () => {
        const live = config({ name: "Perfume House" });
        expect(foundationStatus({ working: complete, published: live, readyProducts: 1 }).open).toBe(false);
    });

    it("the sign-up store is not open until the merchant publishes it, even with the name and logo live", () => {
        // The guide's shop step saves straight onto the live sign-up store.
        const signup = { ...complete, template: { direction_id: "soft_light", version: 1, source: "signup" } } as unknown as StoreConfigV2;
        const status = foundationStatus({ working: signup, published: signup, readyProducts: 1 });
        expect(status).toEqual({ shop: true, product: true, open: false });
        expect(nextFoundationStep(status)).toBe("open");
        // The publish drops the stamp.
        const published = { ...complete, template: { direction_id: "soft_light", version: 1 } } as unknown as StoreConfigV2;
        expect(foundationStatus({ working: published, published, readyProducts: 1 }).open).toBe(true);
    });

    it("doesn't wait on delivery prices: checkout charges the default fee until they are set (Ali, 28 Nov)", () => {
        const status = foundationStatus({ working: complete, published: complete, readyProducts: 3 });
        expect(complete.commerce).toBeUndefined();
        expect(nextFoundationStep(status)).toBeNull();
        expect(foundationDoneCount(status)).toBe(3);
    });

    it("skips done steps: a shop with a product but no name still starts at the shop details", () => {
        const status = foundationStatus({ working: config({}), published: null, readyProducts: 2 });
        expect(nextFoundationStep(status)).toBe("shop");
        expect(foundationDoneCount(status)).toBe(1);
    });

    it("a logo put off for later comes after the product, before opening", () => {
        const none = { shop: false, product: false, open: false };
        expect(nextFoundationStep(none, true)).toBe("product");
        expect(nextFoundationStep({ ...none, product: true }, true)).toBe("shop");
        expect(nextFoundationStep({ shop: true, product: true, open: false }, true)).toBe("open");
    });
});

describe("withProductKept: the product step, once done, stays done (audit, 25 Dec)", () => {
    it("keeps the step done when the only product is hidden or sold out later", () => {
        const now = foundationStatus({ working: complete, published: null, readyProducts: 0 });
        const kept = withProductKept(now, true);
        expect(kept).toEqual({ shop: true, product: true, open: false });
        expect(nextFoundationStep(kept)).toBe("open");
    });

    it("reads the shop as it is until a product was ready once", () => {
        const now = foundationStatus({ working: complete, published: null, readyProducts: 0 });
        expect(withProductKept(now, false)).toBe(now);
        expect(nextFoundationStep(withProductKept(now, false))).toBe("product");
    });

    it("keeps reading the other steps from the shop", () => {
        const now = foundationStatus({ working: null, published: null, readyProducts: 0 });
        expect(withProductKept(now, true)).toEqual({ shop: false, product: true, open: false });
    });
});

describe("cardBefore: «رجوع» on every card (Ali, 29 Nov)", () => {
    const plain = { logoLater: false, practiceDone: true };

    it("goes from the first step back to the welcome questions, so it is never switched off", () => {
        expect(cardBefore("shop", plain)).toBe("welcome");
        expect(cardBefore("shop", { logoLater: false, practiceDone: false })).toBe("welcome");
    });

    it("retraces shop, look, product, practice, open, and never skips a done practice (Ali, 16 Dec)", () => {
        expect(cardBefore("look", plain)).toBe("shop");
        expect(cardBefore("product", plain)).toBe("look");
        expect(cardBefore("practice", { logoLater: false, practiceDone: false })).toBe("product");
        expect(cardBefore("open", { logoLater: false, practiceDone: false })).toBe("practice");
        expect(cardBefore("open", plain)).toBe("practice");
    });

    it("with the logo put off, the logo and its look come after the product's practice and go back to it", () => {
        const later = { logoLater: true, practiceDone: true };
        expect(cardBefore("shop", later)).toBe("practice");
        expect(cardBefore("look", later)).toBe("shop");
        expect(cardBefore("open", later)).toBe("look");
        // Before the product and its practice, the shop step is still the first one, and no look was asked yet.
        expect(cardBefore("shop", { logoLater: true, practiceDone: false })).toBe("welcome");
        expect(cardBefore("product", { logoLater: true, practiceDone: false })).toBe("shop");
    });
});

describe("lookCardDue: the look right after the logo (Ali's vote, 25 Dec)", () => {
    it("comes once the shop has its name and logo, until a look is picked or kept", () => {
        expect(lookCardDue({ shop: false, product: false, open: false }, false)).toBe(false);
        expect(lookCardDue({ shop: true, product: false, open: false }, false)).toBe(true);
        expect(lookCardDue({ shop: true, product: false, open: false }, true)).toBe(false);
    });

    it("comes after a logo that was put off too, whatever else is done by then", () => {
        expect(lookCardDue({ shop: true, product: true, open: false }, false)).toBe(true);
    });

    it("never asks a shop its customers already see", () => {
        expect(lookCardDue({ shop: true, product: true, open: true }, false)).toBe(false);
    });
});

describe("canRevisit", () => {
    it("shows a finished step, or one passed on the way, but never the one still to do", () => {
        const status = { shop: true, product: false, open: false };
        expect(canRevisit("shop", "product", status)).toBe(true);
        expect(canRevisit("product", "product", status)).toBe(false);
        expect(canRevisit("open", "product", status)).toBe(false);
    });

    it("reaches the finished product from the logo put off for later", () => {
        const status = { shop: false, product: true, open: false };
        expect(canRevisit("product", "shop", status)).toBe(true);
        // The shop step with only its name is passed on the way to the product.
        expect(canRevisit("shop", "product", { shop: false, product: false, open: false })).toBe(true);
    });
});
