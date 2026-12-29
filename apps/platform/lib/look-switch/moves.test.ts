/// <reference types="vitest/globals" />

// Where a merchant's words go in particular looks, and what the switches on
// the page do. That nothing is lost between any two looks is in
// switch-look.test.ts.

import { describe, expect, it, onTestFinished } from "vitest";
import type { PageId, SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { STORE_TEMPLATES } from "@/lib/store-templates";
import { sameValue } from "./fields";
import { switchLook, type ShopFacts, type SwitchOptions } from "./switch-look";

const FACTS: ShopFacts = { packId: "general", categories: [], has: { reviews: false, afterOrderOffers: false } };
const words = (ar: string) => ({ ar });
const PHOTO = "https://cdn.example/shop/opening.webp";

const open = (look: string, pack = "kids") => buildStarterStoreConfigV2({ templateId: look, packId: pack, businessName: "مكابات" });
const change = (cfg: StoreConfigV2, look: string, options?: SwitchOptions, facts: ShopFacts = FACTS) => {
    const out = switchLook(cfg, look, facts, options);
    if (!out) throw new Error(`no look ${look}`);
    return out;
};
/** As the database hands it back: the fields of every part, shortest name first. */
const fromDatabase = (cfg: StoreConfigV2): StoreConfigV2 =>
    JSON.parse(JSON.stringify(cfg), (_, value: unknown) =>
        typeof value === "object" && value !== null && !Array.isArray(value)
            ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1)))
            : value,
    );
const on = (cfg: StoreConfigV2, id: PageId): SectionInstance[] => cfg.pages.find((p) => p.page_id === id)?.sections ?? [];
const part = (cfg: StoreConfigV2, id: PageId, type: string): SectionInstance => {
    const found = on(cfg, id).find((s) => s.type === type);
    if (!found) throw new Error(`no ${type} on ${id}`);
    return found;
};

describe("the opening", () => {
    const shop = open("scheniders_original");
    Object.assign(part(shop, "home", "hero_card_float").base, {
        headline_i18n: words("مكابات، كل شي لطفلك"),
        sub_i18n: words("ألعاب وملابس لباب البيت"),
        cta_label_i18n: words("شوف الجديد"),
        cta_href: "/categories/new",
        bg_image_url: PHOTO,
        focal_x: "left",
    });

    it("says the merchant's words with the merchant's photo and button", () => {
        const { config, leftovers } = change(shop, "one_product");
        expect(on(config, "home")[0]).toMatchObject({
            type: "hero_color_block",
            base: { headline_i18n: words("مكابات، كل شي لطفلك"), sub_i18n: words("ألعاب وملابس لباب البيت"), cta_label_i18n: words("شوف الجديد"), cta_href: "/categories/new", image_url: PHOTO },
        });
        expect(leftovers).toEqual([]);
    });

    it("drops the coloured word of a title that is gone", () => {
        expect(part(change(shop, "menu").config, "home", "hero_menu").base).not.toHaveProperty("highlight_i18n");
    });

    it("becomes the first story of a look that opens on stories", () => {
        const base = part(change(shop, "boutique").config, "home", "hero_stories").base;
        expect(base.slides).toEqual([{ image_url: PHOTO, headline_i18n: words("مكابات، كل شي لطفلك"), cta_label_i18n: words("شوف الجديد"), href: "/categories/new" }]);
    });

    it("keeps a photo the new opening has no room for, hidden at the end", () => {
        const { config, leftovers } = change(shop, "t4_siniya");
        expect(part(config, "home", "sweet_tray_hero").base).toMatchObject({ heading_i18n: words("مكابات، كل شي لطفلك"), subheading_i18n: words("ألعاب وملابس لباب البيت") });
        const old = part(config, "home", "hero_card_float");
        expect(old.enabled).toBe(false);
        expect(leftovers).toEqual([{ id: old.id, page_id: "home", type: "hero_card_float", words: words("مكابات، كل شي لطفلك"), photo: PHOTO, on: false }]);
        // Pinned to the bottom of the screen, whatever is added.
        expect(on(config, "home").at(-1)?.type).toBe("cart_bar");
    });

    it("leaves an opening that works its own words, and shows the old one when asked", () => {
        const { config, leftovers } = change(shop, "t2_livery");
        const opening = on(config, "home")[0];
        expect(opening).toMatchObject({ type: "car_picker", base: part(open("t2_livery"), "home", "car_picker").base });
        expect(leftovers.map((l) => [l.type, l.on])).toEqual([["hero_card_float", false]]);
        const asked = change(shop, "t2_livery", { parts: { [leftovers[0].id]: true } });
        expect(part(asked.config, "home", "hero_card_float").enabled).toBe(true);
        expect(asked.leftovers[0].on).toBe(true);
    });

    it("is called by its title in the list of what is left, not by the line under it", () => {
        expect(change(fromDatabase(shop), "t2_livery").leftovers.map((l) => l.words)).toEqual([words("مكابات، كل شي لطفلك")]);
    });

    it("goes to another look and comes back with its words", () => {
        const there = change(shop, "t2_enamel").config;
        const back = change(there, "scheniders_original").config;
        expect(part(back, "home", "hero_card_float").base).toMatchObject({ headline_i18n: words("مكابات، كل شي لطفلك"), bg_image_url: PHOTO, cta_href: "/categories/new" });
    });
});

describe("the other parts", () => {
    it("promises move with an icon for what each one says", () => {
        const shop = open("souq");
        part(shop, "home", "trust_strip").base.pills = [
            { label_i18n: words("الدفع بعد ما تفتح الطلب"), icon: "verified" },
            { label_i18n: words("توصيل لكل العراق بيومين"), icon: "verified" },
            { label_i18n: words("ضمان سنة"), icon: "verified" },
        ];
        const { config, leftovers } = change(shop, "t2_volt");
        expect(part(config, "home", "shop_promises").base.promises).toEqual([
            { label_i18n: words("الدفع بعد ما تفتح الطلب"), icon: "cash" },
            { label_i18n: words("توصيل لكل العراق بيومين"), icon: "map" },
            { label_i18n: words("ضمان سنة"), icon: "agree" },
        ]);
        expect(leftovers).toEqual([]);
    });

    it("a story moves whole or stays whole", () => {
        const shop = open("t1_rail");
        Object.assign(part(shop, "home", "photo_passage").base, { headline_i18n: words("بدينا ببسطة"), body_i18n: words("وهسه عدنا محل بالكرادة"), image_url: PHOTO });
        const whole = change(shop, "t4_siniya");
        expect(part(whole.config, "home", "drip_band").base).toMatchObject({ heading_i18n: words("بدينا ببسطة"), body_i18n: words("وهسه عدنا محل بالكرادة"), image_url: PHOTO });
        expect(whole.leftovers).toEqual([]);
        // This look's photo has a title and no lines under it.
        const kept = change(shop, "t1_outfit");
        expect(part(kept.config, "home", "outfit_scene").base.heading_i18n).not.toEqual(words("بدينا ببسطة"));
        expect(kept.leftovers.map((l) => [l.type, l.on])).toEqual([["photo_passage", true]]);
    });

    it("a page the merchant wrote on stays as it is, in the new clothes", () => {
        const shop = open("scheniders_original");
        part(shop, "about", "hero_card_float").base.headline_i18n = words("مكابات من ٢٠١٩");
        const now = on(shop, "about").map((s) => [s.id, s.type]);
        const { config } = change(shop, "souq");
        expect(on(config, "about").map((s) => [s.id, s.type]).slice(1)).toEqual(now);
        expect(on(config, "about")[0].type).toBe("search_bar_live");
        // Untouched, it is the look's own.
        expect(on(config, "contact").map((s) => s.type)).toEqual(on(open("souq"), "contact").map((s) => s.type));
    });

    it("what the merchant hid, emptied or took out stays out", () => {
        const shop = open("souq");
        part(shop, "cart", "trust_strip").enabled = false;
        const checkout = shop.pages.find((p) => p.page_id === "checkout");
        if (checkout) checkout.sections = checkout.sections.filter((s) => s.type !== "trust_strip");
        const faq = part(shop, "faq", "faq_contact_split").base;
        const questions = Array.isArray(faq.items) ? faq.items : [];
        faq.items = questions.slice(1);
        const { config } = change(shop, "t2_volt");
        expect(part(config, "cart", "trust_strip").enabled).toBe(false);
        expect(part(config, "checkout", "trust_strip").enabled).toBe(false);
        expect(part(config, "faq", "faq_contact_split").base.items).toEqual(questions.slice(1));
        // The products are never one of them.
        part(shop, "home", "product_grid").enabled = false;
        expect(part(change(shop, "t2_volt").config, "home", "product_grid").enabled).toBe(true);
    });

    it("the line over the header stays the merchant's, up or down", () => {
        const offer = words("توصيل مجاني فوق ٥٠ ألف");
        const wrong: string[] = [];
        // One look to leave for each way a look starts: no line, its line on, its line off.
        const starts = new Map(STORE_TEMPLATES.map((t) => [JSON.stringify([t.globals.promo_bar?.type, t.globals.promo_bar?.enabled]), t]));
        for (const from of starts.values()) {
            for (const enabled of [true, false]) {
                const shop = open(from.id);
                // Written on the look's own line, or on one the merchant added.
                const line = shop.globals.promo_bar ?? { id: "bar", type: "announcement_bar", enabled, base: { bg: "ink", speed: "slow" } };
                shop.globals.promo_bar = { ...line, enabled, base: { ...line.base, messages_i18n: [offer] } };
                for (const to of STORE_TEMPLATES) {
                    const bar = change(shop, to.id).config.globals.promo_bar;
                    if (bar?.enabled !== enabled || !sameValue(bar.base.messages_i18n, [offer])) wrong.push(`${from.id} to ${to.id}, ${enabled ? "on" : "off"}`);
                }
            }
        }
        expect(wrong).toEqual([]);
    });

    it("a line over the header nobody wrote on is the look's, unless the merchant turned it", () => {
        // No look shows its line by itself today; for this test one does.
        const line = STORE_TEMPLATES.find((t) => t.id === "t1_track")?.globals.promo_bar;
        if (!line) throw new Error("t1_track has no line over its header");
        line.enabled = true;
        onTestFinished(() => {
            line.enabled = false;
        });
        const shown = open("t1_track");
        const hidden = open("t2_volt");
        expect([shown, hidden].map((s) => s.globals.promo_bar?.enabled)).toEqual([true, false]);
        expect(change(shown, "t2_volt").config.globals.promo_bar?.enabled).toBe(false);
        expect(change(hidden, "t1_track").config.globals.promo_bar?.enabled).toBe(true);
        if (shown.globals.promo_bar) shown.globals.promo_bar.enabled = false;
        expect(change(shown, "t1_track").config.globals.promo_bar?.enabled).toBe(false);
        delete shown.globals.promo_bar;
        expect(change(shown, "t2_volt").config.globals.promo_bar).toBeUndefined();
    });

    it("a part the merchant put up stays up in a look that keeps its own hidden", () => {
        const shop = open("kids");
        on(shop, "home").push({ id: "mine", type: "promo_banner", enabled: true, base: { ...part(open("souq"), "home", "promo_banner").base, heading_i18n: words("خصم العيد") } });
        expect(part(open("souq"), "home", "promo_banner").enabled).toBe(false);
        expect(part(change(shop, "souq").config, "home", "promo_banner")).toMatchObject({ enabled: true, base: { heading_i18n: words("خصم العيد") } });
    });

    it("customers' reviews keep their place when the shop has some", () => {
        const shop = open("scheniders_original");
        const types = (facts: ShopFacts) => on(change(shop, "t4_dar", {}, facts).config, "product").map((s) => s.type);
        expect(types(FACTS)).not.toContain("product_reviews");
        const withReviews = types({ ...FACTS, has: { ...FACTS.has, reviews: true } });
        expect(withReviews.slice(-2)).toEqual(["product_reviews", "product_grid"]);
    });

    it("a test on a part goes on with it, under the same id", () => {
        const shop = open("souq");
        const grid = part(shop, "home", "product_grid");
        grid.variants = [{ id: "v1", label: "B", conditions: [], override: { heading_i18n: words("الأكثر طلب") }, priority: 1 }];
        expect(part(change(shop, "t2_volt").config, "home", "product_grid")).toMatchObject({ id: grid.id, variants: grid.variants });
    });
});

describe("category tiles", () => {
    const cat = (slug: string, image = true) => ({ slug, name: slug.toUpperCase(), image_url: image ? `https://cdn.example/${slug}.webp` : null });
    const tiles = (categories: ShopFacts["categories"]) => {
        const home = on(change(open("souq"), "scheniders_signature", {}, { ...FACTS, categories }).config, "home");
        return ["category_spotlight_pair", "collection_trio"].map((type) => home.find((s) => s.type === type));
    };

    it("open the shop's own categories", () => {
        const [pair, trio] = tiles(["a", "b", "c", "d", "e"].map((s) => cat(s)));
        expect(pair).toMatchObject({ enabled: true, base: { source: "categories", category_slugs: ["a", "b"] } });
        expect(trio).toMatchObject({ enabled: true, base: { items: [{ href: "/categories/c", title_i18n: { ar: "C" } }, { href: "/categories/d" }, { href: "/categories/e" }] } });
    });

    it("stay hidden when the shop has too few with a photo", () => {
        const [pair, trio] = tiles([cat("a"), cat("b", false)]);
        expect([pair?.enabled, trio?.enabled]).toEqual([false, false]);
    });
});

describe("the merchant's choices", () => {
    it("own colours stay on the buttons, over the look's own grounds", () => {
        const shop = open("souq");
        Object.assign(shop.brand_kit.colors, { primary: "#123456", accent: "#abcdef" });
        const look = open("t1_lapis").brand_kit.colors;
        expect(change(shop, "t1_lapis").config.brand_kit.colors).toEqual(look);
        expect(change(shop, "t1_lapis", { keepColors: true }).config.brand_kit.colors).toEqual({ ...look, primary: "#123456", accent: "#abcdef", secondary: shop.brand_kit.colors.secondary });
    });

    it("the page a product opens on can stay as it is", () => {
        const shop = open("scheniders_original");
        const now = on(shop, "product").map((s) => [s.id, s.type]);
        expect(on(change(shop, "t2_volt").config, "product").map((s) => s.type)).not.toContain("pdp_direct_order");
        expect(on(change(shop, "t2_volt", { keepProductPage: true }).config, "product").map((s) => [s.id, s.type])).toEqual(now);
    });
});

describe("a shop that wrote every word before it took a look", () => {
    const shop = open("scheniders_original");
    delete shop.template;
    part(shop, "home", "about_spotlight").base.body_i18n = words("نختار عطورنا بأيدينا");

    it("keeps even the words we use too, now and at the next change", () => {
        const first = change(shop, "t2_volt");
        expect(first.config.template).toMatchObject({ direction_id: "t2_volt", own_words: true });
        const second = change(first.config, "t4_dar");
        expect(second.config.template).toMatchObject({ direction_id: "t4_dar", own_words: true });
        for (const { config } of [first, second]) {
            const text = JSON.stringify(on(config, "home"));
            expect(text).toContain("نختار عطورنا بأيدينا");
            expect(text).toContain(JSON.stringify(part(shop, "home", "hero_card_float").base.headline_i18n).slice(1, -1));
        }
    });
});

it("knows no look by that name", () => {
    expect(switchLook(open("souq"), "nothing", FACTS)).toBeNull();
});
