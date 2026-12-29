/// <reference types="vitest/globals" />

// A shop changes its look and keeps itself. Checked from every look to every
// look: a new look needs no line here.

import { describe, expect, it } from "vitest";
import type { PageId, SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { LOOK_PLANS } from "@/lib/look-shops/plans";
import { getManifestEntry } from "@/lib/sections-manifest";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { STORE_TEMPLATES } from "@/lib/store-templates";
import { atomsOf, isBase, isLookField, isWords, type Base } from "./fields";
import { switchLook, type ShopFacts } from "./switch-look";

const LOOKS = STORE_TEMPLATES.map((t) => t.id);
const FACTS: ShopFacts = { packId: "general", categories: [], has: { reviews: false, afterOrderOffers: false } };
const words = (ar: string) => ({ ar });
const photo = (name: string) => `https://cdn.example/shop/${name}.webp`;

const open = (look: string, pack = LOOK_PLANS[look]?.pack ?? "general"): StoreConfigV2 =>
    buildStarterStoreConfigV2({ templateId: look, packId: pack, businessName: "متجر نور", whatsappNumber: "07701234567" });

function change(cfg: StoreConfigV2, look: string, options?: Parameters<typeof switchLook>[3], facts: ShopFacts = FACTS) {
    const out = switchLook(cfg, look, facts, options);
    if (!out) throw new Error(`no look ${look}`);
    return out;
}

const page = (cfg: StoreConfigV2, id: PageId): SectionInstance[] => cfg.pages.find((p) => p.page_id === id)?.sections ?? [];
const part = (cfg: StoreConfigV2, id: PageId, type: string): SectionInstance => {
    const found = page(cfg, id).find((s) => s.type === type);
    if (!found) throw new Error(`no ${type} on ${id}`);
    return found;
};
const shown = (cfg: StoreConfigV2) => {
    const live = [...cfg.pages.flatMap((p) => p.sections), ...Object.values(cfg.globals)].filter((s) => s?.enabled);
    return new Set(atomsOf(live.map((s) => s?.base), "", false).map((a) => a.value));
};
/** Fields in one order, so two texts of the same shop are the same text. */
const sorted = (_: string, value: unknown) => (isBase(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
/** A config without what is new every time: ids and the day of the change. */
const plain = (cfg: StoreConfigV2) =>
    JSON.parse(JSON.stringify(cfg, (key, value: unknown) => (key === "id" || key === "applied_at" ? undefined : value)));

/** Where a line of the merchant's was written. */
interface Written {
    page: PageId | "globals";
    type: string;
    field: string;
}

/** A shop whose merchant wrote every line of it and put up every photo. */
function rewritten(look: string): { cfg: StoreConfigV2; written: Map<string, Written> } {
    const cfg = open(look);
    const written = new Map<string, Written>();
    let n = 0;
    const visit = (value: unknown, key: string, at: Written): unknown => {
        if (Array.isArray(value)) return value.map((v) => visit(v, key, at));
        if (isWords(value)) {
            const mine = `كلام المتجر ${++n}`;
            written.set(mine, at);
            return words(mine);
        }
        if (isBase(value)) return within(value, at);
        if (typeof value === "string" && value !== "" && atomsOf(value, key)[0]?.kind === "photo") {
            const mine = photo(`${++n}`);
            written.set(mine, at);
            return mine;
        }
        return value;
    };
    const within = (base: Base, at: Written): Base =>
        Object.fromEntries(Object.entries(base).map(([k, v]) => [k, isLookField(k, v) ? v : visit(v, k, { ...at, field: k })]));
    for (const p of cfg.pages) for (const s of p.sections) s.base = within(s.base, { page: p.page_id, type: s.type, field: "" });
    for (const s of Object.values(cfg.globals)) if (s) s.base = within(s.base, { page: "globals", type: s.type, field: "" });
    return { cfg, written };
}

/** What an ordinary merchant does to a shop in its first weeks. */
function livedIn(look: string): StoreConfigV2 {
    const cfg = open(look);
    const home = cfg.pages.find((p) => p.page_id === "home");
    const row = getManifestEntry("product_grid")?.defaultProps;
    if (!home || !isBase(row)) throw new Error("no home");
    const added = (type: string, base: Base): SectionInstance => ({ id: `mine-${type}`, type, enabled: true, base });
    home.sections.push(
        added("product_grid", { ...row, mode: "auto", query: { sort: "newest", category_slug: "toys", limit: 8 }, heading_i18n: words("قسم الألعاب عدنا") }),
        added("image_gallery", { layout: "grid", images: [{ url: photo("shop-front") }, { url: photo("shop-inside") }] }),
    );
    const faq = part(cfg, "faq", "faq_contact_split");
    faq.base.items = [{ q_i18n: words("شوكت تفتحون؟"), a_i18n: words("كل يوم من العشرة") }];
    cfg.brand_kit.identity.logo_url = photo("logo");
    const footer = cfg.globals.footer;
    if (footer) footer.base.contact = { phone: "07701234567", address_i18n: words("المنصور، شارع الأميرات") };
    const header = cfg.globals.header;
    if (header) header.base.nav_links = [{ label_i18n: words("ألعاب البنات"), href: "/categories/girls" }];
    cfg.commerce = { ...cfg.commerce, shipping: { default_rate: { fee_iqd: 5000 } } };
    cfg.redirects = [{ from: "/old", to: "/products", permanent: true }];
    return cfg;
}

/** Every look, a few at a time: from each look to eight others, all of them
 *  met eight times over. */
const someLooks = (from: string) => LOOKS.filter((_, i) => i % 4 === LOOKS.indexOf(from) % 4);

describe.each(LOOKS)("from %s", (from) => {
    it("a shop nobody wrote in opens exactly as a new shop in the look would", () => {
        const pack = LOOK_PLANS[from].pack;
        for (const to of LOOKS) {
            const facts = { ...FACTS, categories: slugsOf(open(to, pack)) };
            const { config, leftovers, own, onlyInOld } = change(open(from), to, undefined, facts);
            const [is, want] = [config, open(to, pack)].map(plain);
            // Read as text first: telling two whole shops apart field by field is slow.
            if (JSON.stringify(is, sorted) !== JSON.stringify(want, sorted)) expect({ to, cfg: is }).toEqual({ to, cfg: want });
            expect({ to, leftovers, onlyInOld, own }).toEqual({ to, leftovers: [], onlyInOld: [], own: { words: 0, photos: 0 } });
        }
    });

    it("no line and no photo of the merchant's is lost, whatever the look", () => {
        const { cfg, written } = rewritten(from);
        for (const to of LOOKS) {
            const { config, onlyInOld } = change(cfg, to);
            const kept = new Set(atomsOf([config.pages, config.globals], "", false).map((a) => a.value));
            const lost = [...written].filter(([mine]) => !kept.has(mine));
            expect(new Set(onlyInOld.map((a) => a.value)), to).toEqual(new Set(lost.map(([mine]) => mine)));
            // Only the labels of parts the look does its own way.
            for (const [mine, at] of lost) if (!isLabel(at)) expect.fail(`${to}: «${mine}» of ${JSON.stringify(at)} is lost`);
        }
    });

    it("what a merchant added is on show in the new look", () => {
        const cfg = livedIn(from);
        const before = JSON.stringify(cfg);
        for (const to of someLooks(from)) {
            const { config } = change(cfg, to);
            const here = shown(config);
            for (const mine of ["قسم الألعاب عدنا", photo("shop-front"), photo("shop-inside"), "شوكت تفتحون؟", "كل يوم من العشرة", "المنصور، شارع الأميرات", "ألعاب البنات", "/categories/girls"]) {
                expect(here.has(mine), `${to}: ${mine}`).toBe(true);
            }
            // The added row of products stands under the look's own, in its card.
            const home = page(config, "home");
            const rows = home.filter((s) => s.type === "product_grid");
            const mine = home.findIndex((s) => s.id === "mine-product_grid");
            const query = home[mine].base.query;
            expect(isBase(query) && query.category_slug, to).toBe("toys");
            if (rows.length > 1) {
                expect(home[mine - 1].type, to).toBe("product_grid");
                expect(home[mine].base.card_style, to).toBe(rows[0].base.card_style);
            }
            expect(config.brand_kit.identity, to).toEqual(cfg.brand_kit.identity);
            expect(config.commerce, to).toEqual(cfg.commerce);
            expect(config.redirects, to).toEqual(cfg.redirects);
        }
        expect(JSON.stringify(cfg)).toBe(before);
    });

    it("every part of the new shop is one the platform can draw", () => {
        const { cfg } = rewritten(from);
        const read = new Map<string, string | null>();
        for (const to of someLooks(from)) {
            for (const p of change(cfg, to).config.pages) {
                for (const s of p.sections) {
                    const entry = getManifestEntry(s.type);
                    if (!entry?.valid_on.includes(p.page_id)) expect.fail(`${to}: ${s.type} on ${p.page_id}`);
                    // Most parts are the same from look to look: read each once.
                    const key = `${s.type}${JSON.stringify(s.base)}`;
                    if (!read.has(key)) read.set(key, entry.schema.safeParse(s.base).error?.message ?? null);
                    if (read.get(key)) expect.fail(`${to}: ${s.type} on ${p.page_id}: ${read.get(key)}`);
                }
                const ids = p.sections.map((s) => s.id);
                expect(new Set(ids).size, `${to}: ids on ${p.page_id}`).toBe(ids.length);
            }
        }
    });
});

/** The categories a config's own tiles open, as a shop that has them. */
function slugsOf(cfg: StoreConfigV2): ShopFacts["categories"] {
    const slugs = new Set([...JSON.stringify(cfg).matchAll(/\/categories\/([a-z0-9-]+)/g)].map((m) => m[1]));
    return [...slugs].map((slug) => ({ slug, name: slug, image_url: null }));
}

/** Is this one of the lines a look says its own way: a label of a part that
 *  runs the shop, a small line over a title, a button's words? */
function isLabel({ page: id, type, field }: Written): boolean {
    return (
        getManifestEntry(type)?.category === "page" ||
        RUNS_THE_SHOP.has(type) ||
        (type === "product_grid" && (id === "category" || id === "search")) ||
        /^(?:cta_label|link_label|button_label|second_label|secondary_cta_label|kicker|eyebrow|badge|highlight)_i18n$/.test(field)
    );
}
const RUNS_THE_SHOP = new Set([
    "booking_info", "booking_service", "booking_slots", "car_check", "delivery_when", "desk_row", "fit_preview", "order_confirmation",
    "piece_facts", "piece_story", "post_purchase_offer", "product_bundles", "product_facts", "product_reviews", "product_size",
    "product_stage", "product_story", "service_picker", "spec_bar", "staff_picker", "sticky_cta_bar", "usage_steps", "works_on",
]);
