/// <reference types="vitest/globals" />

// Choosing a look and going back: what is written to the live store and to
// the draft, for a shop that is open, one still being set up, and one whose
// merchant left something unpublished.

import { describe, expect, it } from "vitest";
import type { SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { hasUnpublishedDraft } from "@/lib/store-draft";
import { isSignupDefault } from "@/lib/store-onboarding-state";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { deepCloneJson } from "@/lib/section-ids";
import { lookOf } from "@/lib/store-dress";
import { afterChange, lookStatus, planChange, planReturn, shownCopy, type LookChange, type ShopLooks } from "./change";
import type { ShopFacts } from "./switch-look";

const FACTS: ShopFacts = { packId: "general", categories: [], has: { reviews: false, afterOrderOffers: false } };
const words = (ar: string) => ({ ar });

const opening = (cfg: StoreConfigV2): SectionInstance => {
    const first = cfg.pages.find((p) => p.page_id === "home")?.sections.find((s) => s.type === "hero_card_float");
    if (!first) throw new Error("no opening");
    return first;
};
/** A shop in the look every shop is signed up with, with the merchant's own title. */
function shopSaying(title: string): StoreConfigV2 {
    const cfg = buildStarterStoreConfigV2({ templateId: "scheniders_original", packId: "kids", businessName: "مكابات" });
    opening(cfg).base.headline_i18n = words(title);
    return cfg;
}
const edited = (cfg: StoreConfigV2, edit: (copy: StoreConfigV2) => void): StoreConfigV2 => {
    const copy = deepCloneJson(cfg);
    edit(copy);
    return copy;
};
const says = (cfg: StoreConfigV2 | null, line: string) => JSON.stringify(cfg ?? null).includes(line);

const after = (shop: ShopLooks, change: LookChange | null): ShopLooks => {
    if (!change) throw new Error("nothing to change");
    return afterChange(shop, change);
};
/** The shop after its merchant published the draft in the editor. */
const published = (shop: ShopLooks): ShopLooks => ({ ...shop, live: shop.draft ?? shop.live, draft: null });

const TITLE = "مكابات، كل شي لطفلك";
const openShop = (draft: StoreConfigV2 | null = null): ShopLooks => ({ live: shopSaying(TITLE), draft, previous: null });

describe("a look for an open shop", () => {
    it("dresses the live store, says what the shop said, and leaves no draft", () => {
        const shop = after(openShop(), planChange(openShop(), "t2_livery", "live", FACTS));
        expect(lookOf(shop.live)).toBe("t2_livery");
        expect(says(shop.live, TITLE)).toBe(true);
        expect(shop.draft).toBeNull();
        expect(lookStatus(shop)).toEqual({ open: true, look: "t2_livery", waiting: null, back: { look: "scheniders_original" }, unpublished: false });
    });

    it("keeps an edit nobody published unpublished, in the new look too", () => {
        const start = openShop();
        start.draft = edited(shopSaying(TITLE), (c) => void (opening(c).base.headline_i18n = words("تنزيلات نهاية السنة")));
        const shop = after(start, planChange(start, "t2_livery", "live", FACTS));
        expect(says(shop.live, "تنزيلات نهاية السنة")).toBe(false);
        expect(says(shop.draft, "تنزيلات نهاية السنة")).toBe(true);
        expect(lookOf(shop.draft)).toBe("t2_livery");
        expect(lookStatus(shop)).toMatchObject({ unpublished: true, waiting: null });
    });

    it("chosen to edit first, waits in the draft while customers see the old one", () => {
        const start = openShop();
        const shop = after(start, planChange(start, "t3_dawn", "draft", FACTS));
        expect(shop.live).toBe(start.live);
        expect(lookOf(shop.draft)).toBe("t3_dawn");
        expect(lookStatus(shop)).toEqual({ open: true, look: "scheniders_original", waiting: "t3_dawn", back: { look: "scheniders_original" }, unpublished: true });
    });

    it("has nothing to do for the look the shop has, one that waits in the draft, or one that does not exist", () => {
        const start = openShop();
        expect(planChange(start, "scheniders_original", "live", FACTS)).toBeNull();
        expect(planChange(start, "no_such_look", "live", FACTS)).toBeNull();
        const waiting = after(start, planChange(start, "t3_dawn", "draft", FACTS));
        expect(planChange(waiting, "t3_dawn", "live", FACTS)).toBeNull();
        expect(planChange({ live: null, draft: null, previous: null }, "t3_dawn", "live", FACTS)).toBeNull();
    });

    it("leaves nothing of a look that only waited, when nothing was written in it", () => {
        const waiting = after(openShop(), planChange(openShop(), "t3_dawn", "draft", FACTS));
        const shop = after(waiting, planChange(waiting, "t2_livery", "live", FACTS));
        expect(lookOf(shop.live)).toBe("t2_livery");
        expect(shop.draft).toBeNull();
        expect(lookStatus(shop).back).toEqual({ look: "scheniders_original" });
    });

    it("carries on what was written, or set, in a look that only waited", () => {
        const waiting = after(openShop(), planChange(openShop(), "scheniders_signature", "draft", FACTS));
        const wrote = { ...waiting, draft: edited(waiting.draft ?? shopSaying(""), (c) => void (c.pages[0].meta = { title: words("مكابات للأطفال") })) };
        expect(says(after(wrote, planChange(wrote, "t2_livery", "live", FACTS)).draft, "مكابات للأطفال")).toBe(true);
        const set = { ...waiting, draft: edited(waiting.draft ?? shopSaying(""), (c) => void (c.redirects = [{ from: "/old", to: "/new" }])) };
        expect(after(set, planChange(set, "t2_livery", "live", FACTS)).draft?.redirects).toHaveLength(1);
    });
});

describe("going back", () => {
    it("puts the old look on again exactly, and forward to the new one after that", () => {
        const start = openShop();
        const changed = after(start, planChange(start, "t2_livery", "live", FACTS));
        const back = after(changed, planReturn(changed));
        expect(back.live).toEqual(start.live);
        expect(back.draft).toBeNull();
        expect(lookStatus(back).back).toEqual({ look: "t2_livery" });
        expect(after(back, planReturn(back)).live).toEqual(changed.live);
    });

    it("keeps everything that is not a look as it is today", () => {
        const start = openShop();
        const changed = after(start, planChange(start, "t2_livery", "live", FACTS));
        const today = {
            ...changed,
            live: edited(changed.live ?? shopSaying(""), (c) => {
                c.brand_kit.identity = { ...c.brand_kit.identity, name: "مكابات بغداد", logo_url: "https://cdn.example/logo.webp" };
                c.commerce = { ...c.commerce, whatsapp_number: "9647700000000" };
                c.redirects = [{ from: "/old", to: "/new" }];
                c.pages[0].meta = { title: words("مكابات للأطفال") };
            }),
        };
        const back = after(today, planReturn(today)).live;
        expect(back?.brand_kit.identity).toMatchObject({ name: "مكابات بغداد", logo_url: "https://cdn.example/logo.webp" });
        expect(back?.commerce?.whatsapp_number).toBe("9647700000000");
        expect(back?.redirects).toHaveLength(1);
        expect(back?.pages[0].meta).toEqual({ title: words("مكابات للأطفال") });
        expect(lookOf(back)).toBe("scheniders_original");
        expect(back?.brand_kit.colors).toEqual(start.live?.brand_kit.colors);
    });

    it("from a look that only waited leaves the live store alone and drops the draft", () => {
        const start = openShop();
        const waiting = after(start, planChange(start, "t3_dawn", "draft", FACTS));
        expect(planReturn(waiting)).toEqual({ live: null, draft: null, keepEarlier: false });
    });

    it("from the second look that only waited still finds the first, own draft and all", () => {
        const start = openShop();
        start.draft = edited(shopSaying(TITLE), (c) => void (opening(c).base.headline_i18n = words("تنزيلات نهاية السنة")));
        const first = after(start, planChange(start, "t3_dawn", "draft", FACTS));
        const second = after(first, planChange(first, "t2_livery", "draft", FACTS));
        expect(lookStatus(second)).toMatchObject({ waiting: "t2_livery", back: { look: "scheniders_original" } });
        expect(planReturn(second)).toEqual({ live: null, draft: start.draft, keepEarlier: false });
    });

    it("works after the waiting look was published from the editor", () => {
        const start = openShop();
        const shop = published(after(start, planChange(start, "t3_dawn", "draft", FACTS)));
        expect(lookStatus(shop)).toMatchObject({ look: "t3_dawn", waiting: null, back: { look: "scheniders_original" } });
        expect(after(shop, planReturn(shop)).live).toEqual(start.live);
    });

    it("gives a shop its own design back, which was no look of ours", () => {
        const own = edited(shopSaying(TITLE), (c) => {
            delete c.template;
            c.custom_css = ".mine { color: red }";
        });
        const start: ShopLooks = { live: own, draft: null, previous: null };
        const changed = after(start, planChange(start, "t3_dawn", "live", FACTS));
        expect(changed.live?.custom_css).toBeUndefined();
        expect(lookStatus(changed).back).toEqual({ look: null });
        expect(after(changed, planReturn(changed)).live).toEqual(own);
    });

    it("has nothing to go back to before the first change", () => {
        expect(planReturn(openShop())).toBeNull();
        expect(lookStatus(openShop()).back).toBeNull();
    });
});

describe("a shop its merchant has not opened yet", () => {
    const signedUp = edited(shopSaying("مكابات"), (c) => void (c.template = { ...c.template, direction_id: "scheniders_original", version: 1, source: "signup" }));
    const start: ShopLooks = { live: signedUp, draft: shopSaying(TITLE), previous: null };

    it("takes a look in its draft alone, however it is chosen", () => {
        for (const how of ["live", "draft"] as const) {
            const shop = after(start, planChange(start, "t3_dawn", how, FACTS));
            expect(shop.live).toBe(signedUp);
            expect(says(shop.draft, TITLE)).toBe(true);
            expect(lookStatus(shop)).toEqual({ open: false, look: "t3_dawn", waiting: null, back: { look: "scheniders_original" }, unpublished: false });
        }
    });

    it("is shown from what is being set up, an open one from what customers see", () => {
        expect(shownCopy(start)).toBe(start.draft);
        const open = openShop(shopSaying("مسودة"));
        expect(shownCopy(open)).toBe(open.live);
    });

    it("never goes back to being a shop nobody set up", () => {
        const noDraft: ShopLooks = { live: signedUp, draft: null, previous: null };
        const opened = published(after(noDraft, planChange(noDraft, "t3_dawn", "draft", FACTS)));
        const back = after(opened, planReturn(opened));
        expect(lookOf(back.live)).toBe("scheniders_original");
        expect(isSignupDefault(back.live)).toBe(false);
        expect(hasUnpublishedDraft(back.draft, back.live)).toBe(false);
    });
});
