import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import type { I18nString, PageId, StoreConfigV2, StoreTemplateStamp } from "@scheniders/shared";
import { buildStarterStoreConfigV2 } from "../starter-store";
import { applyTemplateUpgrade, hasTemplateUpdate, planTemplateUpgrade, shippedBase, type TemplateUpgradePlan } from "./upgrade";
import { getStoreTemplate } from "./index";
import { getManifestEntry } from "@/lib/sections-manifest";
import {
    SEEDED_CART_LINES_COPY,
    SEEDED_CART_SUMMARY_COPY,
    SEEDED_CHECKOUT_COPY,
    SEEDED_CHECKOUT_SUMMARY_COPY,
    SEEDED_ORDER_FORM_COPY,
    SEEDED_POLICY_COPY,
    SEEDED_STICKY_BAR_COPY,
    SEEDED_THANK_YOU_COPY,
} from "@/lib/__fixtures__/seeded-copy";

/** Fails the test with a name instead of a TypeError when a lookup misses. */
function required<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`missing: ${what}`);
    return value;
}

function seeded(templateId = "scheniders_signature", industryId = "عطور"): StoreConfigV2 {
    return buildStarterStoreConfigV2({ templateId, industryId, businessName: "متجر" });
}
function page(cfg: StoreConfigV2, id: PageId) {
    return required(cfg.pages.find((p) => p.page_id === id), `page ${id}`);
}
function plan(cfg: StoreConfigV2): TemplateUpgradePlan {
    return required(planTemplateUpgrade(cfg), "upgrade plan");
}
function stamp(cfg: StoreConfigV2): StoreTemplateStamp {
    return required(cfg.template, "template stamp");
}
/** Drop every section of `type` from a page — simulating an older seed. */
function without(cfg: StoreConfigV2, id: PageId, type: string): StoreConfigV2 {
    const next = structuredClone(cfg);
    const p = page(next, id);
    p.sections = p.sections.filter((s) => s.type !== type);
    return next;
}
/** A store seeded before the thank-you, checkout, product order form, cart
 *  and policy copy was rewritten: those sections still hold the copy they
 *  were seeded with. */
function seededBeforeCopyRewrite(cfg: StoreConfigV2): StoreConfigV2 {
    const old = structuredClone(cfg);
    const lay = (id: PageId, type: string, copy: Record<string, unknown>): void => {
        const sections = page(old, id).sections.filter((s) => s.type === type);
        expect(sections.length).toBeGreaterThan(0);
        for (const s of sections) Object.assign(s.base, structuredClone(copy));
    };
    lay("checkout_success", "order_confirmation", SEEDED_THANK_YOU_COPY);
    lay("checkout", "checkout_form", SEEDED_CHECKOUT_COPY);
    lay("checkout", "checkout_order_summary", SEEDED_CHECKOUT_SUMMARY_COPY);
    // Only some directions put the direct order form on the product page.
    if (page(old, "product").sections.some((s) => s.type === "pdp_direct_order")) {
        lay("product", "pdp_direct_order", SEEDED_ORDER_FORM_COPY);
    }
    lay("cart", "cart_line_items", SEEDED_CART_LINES_COPY);
    lay("cart", "cart_summary", SEEDED_CART_SUMMARY_COPY);
    lay("cart", "sticky_cta_bar", SEEDED_STICKY_BAR_COPY);
    for (const id of ["policy_shipping", "policy_returns", "policy_privacy", "policy_terms"] as const) {
        lay(id, "policy_content", SEEDED_POLICY_COPY);
    }
    return old;
}
/** A store seeded before the platform's words had Kurdish. */
function seededBeforeKurdish<T>(value: T): T {
    if (Array.isArray(value)) return value.map(seededBeforeKurdish) as T;
    if (typeof value !== "object" || value === null) return value;
    const kept = Object.entries(value).filter(([key, v]) => !(key === "ku" && typeof v === "string"));
    return Object.fromEntries(kept.map(([key, v]) => [key, seededBeforeKurdish(v)])) as T;
}
/** A signature store seeded at v1, before product_attributes and post_purchase_offer were placed. */
function v1Signature(): StoreConfigV2 {
    let old = without(seeded(), "product", "product_attributes");
    old = without(old, "checkout_success", "post_purchase_offer");
    old.template = { ...stamp(old), version: 1 };
    return old;
}

describe("planTemplateUpgrade", () => {
    it("has nothing to offer a store just seeded from the current direction", () => {
        const p = plan(seeded());
        expect(p.direction_id).toBe("scheniders_signature");
        expect(p.additions).toEqual([]);
        expect(p.customised).toEqual([]);
        expect(hasTemplateUpdate(p)).toBe(false);
    });

    it("says nothing about a store of unknown origin rather than guessing", () => {
        const bare = emptyStoreConfigV2();
        expect(planTemplateUpgrade(bare)).toBeNull();
        const stray = { ...seeded(), template: { direction_id: "gone_forever", version: 1 } };
        expect(planTemplateUpgrade(stray)).toBeNull();
    });

    it("offers exactly the sections a v1 signature store is missing, in place", () => {
        const p = plan(v1Signature());
        expect(p.seeded_version).toBe(1);
        expect(p.current_version).toBe(required(getStoreTemplate("scheniders_signature"), "signature").version);
        expect(p.additions.map((a) => a.type).sort()).toEqual(["post_purchase_offer", "product_attributes"]);

        const attrs = required(p.additions.find((a) => a.type === "product_attributes"), "product_attributes");
        expect(attrs.page_id).toBe("product");
        expect(attrs.after_type).toBe("pdp_direct_order");
        expect(attrs.section.id).not.toMatch(/^__/); // fresh id, not a placeholder

        // v3: the order confirmation (and its call card) leads the thank-you
        // page; the offer follows it.
        const offer = required(p.additions.find((a) => a.type === "post_purchase_offer"), "post_purchase_offer");
        expect(offer.page_id).toBe("checkout_success");
        expect(offer.after_type).toBe("order_confirmation");
        expect(hasTemplateUpdate(p)).toBe(true);
    });

    it("leaves the merchant's own copy alone and says so", () => {
        const mine = structuredClone(seeded());
        const hero = required(page(mine, "home").sections.find((s) => s.type === "hero_card_float"), "hero");
        (hero.base as Record<string, unknown>).headline_i18n = { ar: "أهلاً بكم في متجري", en: "Welcome to my store" };

        const p = plan(mine);
        expect(p.customised).toContainEqual({ page_id: "home", type: "hero_card_float" });
        // Edited sections are never offered as additions — that would overwrite them.
        expect(p.additions.map((a) => a.type)).not.toContain("hero_card_float");
    });

    it("does not list the thank-you, checkout, product order form, cart and policy pages of a store seeded before their copy rewrite as edited", () => {
        for (const [templateId, industryId] of [["soft_light", "Coffee"], ["scheniders_signature", "عطور"]] as const) {
            const fresh = seeded(templateId, industryId);
            const p = plan(seededBeforeCopyRewrite(fresh));
            // Exactly what the same store seeded today reports (the starter
            // store's own personalisation, if any), nothing more.
            expect(p.customised).toEqual(plan(fresh).customised);
            for (const type of ["order_confirmation", "cart_line_items", "cart_summary", "sticky_cta_bar"]) {
                expect(p.customised.map((c) => c.type)).not.toContain(type);
            }
            expect(p.additions).toEqual([]);
        }
    });

    it("still lists a seeded section the merchant edited, or a policy they accepted, as theirs", () => {
        const fresh = seeded("soft_light", "Coffee");
        const old = seededBeforeCopyRewrite(fresh);
        const thanks = required(page(old, "checkout_success").sections.find((s) => s.type === "order_confirmation"), "order_confirmation");
        thanks.base.heading_i18n = { ar: "تسلم إيدك على الطلب", en: "Thanks a lot" };
        const returns = required(page(old, "policy_returns").sections.find((s) => s.type === "policy_content"), "returns policy");
        returns.base.reviewed_at = "2026-11-29T10:00:00.000Z";
        const baseline = plan(fresh).customised;
        const customised = plan(old).customised;
        expect(customised).toHaveLength(baseline.length + 2);
        expect(customised).toEqual(
            expect.arrayContaining([
                ...baseline,
                { page_id: "checkout_success", type: "order_confirmation" },
                { page_id: "policy_returns", type: "policy_content" },
            ]),
        );
    });

    it("does not list a store seeded before the words had Kurdish as edited, only what the merchant wrote", () => {
        const fresh = seeded("t2_livery", "سيارات");
        const old = seededBeforeKurdish(fresh);
        expect(JSON.stringify(old)).not.toBe(JSON.stringify(fresh));
        expect(plan(old).customised).toEqual(plan(fresh).customised);
        expect(plan(old).additions).toEqual([]);

        const list = (cfg: StoreConfigV2) => required(page(cfg, "home").sections.find((s) => s.type === "product_grid"), "home list").base;
        const heading = required(list(fresh).heading_i18n as I18nString | undefined, "heading");
        const mine = { page_id: "home", type: "product_grid" };
        for (const written of [{ ar: "عنواني", en: heading.en }, { ar: heading.ar, en: heading.en, ku: "ناونیشانی من" }]) {
            const edited = structuredClone(old);
            list(edited).heading_i18n = written;
            expect(plan(edited).customised).toContainEqual(mine);
        }
    });

    it("reports sections the merchant added, and never proposes removing them", () => {
        const mine = structuredClone(seeded());
        page(mine, "home").sections.push({ id: "custom-1", type: "faq_contact_split", enabled: true, base: {} });

        const p = plan(mine);
        expect(p.extra).toContainEqual({ page_id: "home", type: "faq_contact_split" });
        const applied = applyTemplateUpgrade(mine, p);
        expect(page(applied, "home").sections.some((s) => s.id === "custom-1")).toBe(true);
    });
});

describe("applyTemplateUpgrade", () => {
    it("inserts each section where the template puts it and re-stamps the version", () => {
        const old = without(seeded(), "product", "product_attributes");
        old.template = { ...stamp(old), version: 1 };
        const p = plan(old);

        const next = applyTemplateUpgrade(old, p);
        const types = page(next, "product").sections.map((s) => s.type);
        expect(types.indexOf("product_attributes")).toBe(types.indexOf("pdp_direct_order") + 1);
        expect(next.template?.version).toBe(p.current_version);
        // The original config is untouched — the caller owns undo.
        expect(page(old, "product").sections.some((s) => s.type === "product_attributes")).toBe(false);
    });

    it("puts the post-purchase offer under the order confirmation", () => {
        const old = v1Signature();
        const next = applyTemplateUpgrade(old, plan(old));
        expect(page(next, "checkout_success").sections.map((s) => s.type)).toEqual([
            "order_confirmation",
            "post_purchase_offer",
            "product_grid",
        ]);
    });

    it("adds only what was selected", () => {
        const old = v1Signature();
        const p = plan(old);
        const offerIndex = p.additions.findIndex((a) => a.type === "post_purchase_offer");

        const next = applyTemplateUpgrade(old, p, new Set([offerIndex]));
        expect(page(next, "checkout_success").sections.some((s) => s.type === "post_purchase_offer")).toBe(true);
        expect(page(next, "product").sections.some((s) => s.type === "product_attributes")).toBe(false);
    });

    it("is a no-op when nothing is selected", () => {
        const old = v1Signature();
        expect(applyTemplateUpgrade(old, plan(old), new Set())).toBe(old);
    });

    it("upgrades a store on a generic direction with its own pack's words", () => {
        const old = without(seeded("soft_light", "Coffee"), "home", "trust_badge_row");
        const add = required(plan(old).additions.find((a) => a.type === "trust_badge_row"), "trust_badge_row");
        // The re-added section carries the coffee pack's copy, not the template's.
        const items = (add.section.base as { items: { label_i18n: { ar?: string } }[] }).items;
        expect(items.map((p) => p.label_i18n.ar)).toContain("مطحونة على طلبك");
    });
});

describe("starter photos that were refreshed since the store was seeded", () => {
    const BASE = "https://example.supabase.co/storage/v1/object/public/tenant-assets/store-templates/packs/kids";
    const isTop = (c: { page_id: PageId; type: string }) => c.type === "hero_card_float";

    it("does not call an older starter photo, or a missing one, the merchant's own", () => {
        const cfg = seeded("scheniders_original", "kids");
        for (const [id, url] of [["home", `${BASE}/hero-0000000000.webp`], ["about", undefined]] as const) {
            const top = required(page(cfg, id).sections.find((s) => s.type === "hero_card_float"), `${id} top card`);
            top.base = { ...top.base, bg_image_url: url };
        }
        expect(plan(cfg).customised.filter(isTop)).toEqual([]);
    });

    it("still sees a photo the merchant put there", () => {
        const cfg = seeded("scheniders_original", "kids");
        const top = required(page(cfg, "home").sections.find((s) => s.type === "hero_card_float"), "home top card");
        top.base = { ...top.base, bg_image_url: "https://example.com/mine.webp" };
        expect(plan(cfg).customised.filter(isTop)).toEqual([{ page_id: "home", type: "hero_card_float" }]);
    });
});

describe("shippedBase (what a section's reset puts back)", () => {
    const edited = (id: PageId, type: string, turn = 0) => {
        const cfg = seeded("t2_volt", "إلكترونيات");
        const before = structuredClone(cfg);
        const at = (c: StoreConfigV2) => required(page(c, id).sections.filter((s) => s.type === type)[turn], `${type} on ${id}`);
        at(cfg).base = { heading_i18n: { ar: "عنواني" } };
        return { cfg, section: at(cfg), shipped: at(before).base };
    };

    it("is the template's own settings, not the definition's defaults", () => {
        // The products page: on its own defaults this grid is one row of cards.
        const grid = edited("search", "product_grid");
        expect(shippedBase(grid.cfg, grid.section.id)).toEqual(grid.shipped);
        expect(grid.shipped.look_id).toBe("t2_volt");
    });

    it("finds a section again after the page was reordered, by its turn among its type", () => {
        const { cfg, section, shipped } = edited("home", "product_grid");
        page(cfg, "home").sections.reverse();
        const grids = page(cfg, "home").sections.filter((s) => s.type === "product_grid");
        // One grid on the page: its turn is the same wherever it stands.
        expect(grids).toHaveLength(1);
        expect(shippedBase(cfg, section.id)).toEqual(shipped);
    });

    it("tells the template's own list from one the merchant added above it", () => {
        const cfg = seeded("t2_livery", "سيارات");
        const own = required(page(cfg, "home").sections.find((s) => s.type === "product_grid"), "home list");
        const shipped = structuredClone(own.base);
        own.base = { ...own.base, heading_i18n: { ar: "عنواني" } };
        const added = { id: "added", type: "product_grid", enabled: true, base: { ...required(getManifestEntry("product_grid"), "grid").defaultProps as Record<string, unknown>, look_id: "t2_livery" } };
        page(cfg, "home").sections.unshift(added);
        expect(shippedBase(cfg, own.id)).toEqual(shipped);
        expect(shippedBase(cfg, "added")).toBeNull();
    });

    it("finds a section of a store seeded before the words had Kurdish", () => {
        const fresh = seeded("t2_livery", "سيارات");
        const cfg = seededBeforeKurdish(fresh);
        const own = required(page(cfg, "home").sections.find((s) => s.type === "product_grid"), "home list");
        const added = { ...structuredClone(own), id: "added", base: { ...structuredClone(own.base), look_id: "t2_volt", heading_i18n: { ar: "عنواني" } } };
        page(cfg, "home").sections.unshift(added);
        expect(shippedBase(cfg, own.id)).toEqual(required(page(fresh, "home").sections.find((s) => s.type === "product_grid"), "shipped list").base);
        expect(shippedBase(cfg, "added")).toBeNull();
    });

    it("covers the header and footer", () => {
        const cfg = seeded("t2_volt", "إلكترونيات");
        const header = required(cfg.globals.header, "header");
        const shipped = structuredClone(header.base);
        header.base = { ...header.base, nav_links: [], show_search: false };
        expect(shippedBase(cfg, header.id)).toEqual(shipped);
    });

    it("says nothing about a section the merchant added, or a store of unknown origin", () => {
        const { cfg, section } = edited("home", "product_grid");
        page(cfg, "home").sections.push({ ...structuredClone(section), id: "added" });
        expect(shippedBase(cfg, "added")).toBeNull();
        expect(shippedBase(cfg, "nowhere")).toBeNull();
        expect(shippedBase({ ...cfg, template: undefined }, section.id)).toBeNull();
    });
});
