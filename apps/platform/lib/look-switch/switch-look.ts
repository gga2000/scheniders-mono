// =====================================================================
// Changing a shop's look
// =====================================================================
// The shop stays, only its clothes change. The new look brings its pages,
// colours, letters, header and footer. The merchant's words, photos, links,
// picks and settings move into them: into the same part where the new look
// has it, else into the part that says the same thing (places.ts). What has
// no part to go to stands at the end of its page with a switch, so nothing a
// merchant wrote is ever thrown away. Products, prices, orders, offers and
// delivery fees are not in here at all.
//
// Pure: a config in, a config out. Saving the old look, the draft and the
// publish are the routes' work.
// =====================================================================

import type { I18nString, PageId, SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { deepCloneJson } from "@/lib/section-ids";
import { baseAsShown, getManifestEntry } from "@/lib/sections-manifest";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { getStoreTemplate } from "@/lib/store-templates";
import { atomsOf, isBase, isEmptyValue, isLookField, sameValue, withCompanions, type Atom, type Base } from "./fields";
import { ownFields, type OwnFields } from "./own";
import { firstWords, missingFrom, moveWords, PLACES, weightOf, type OwnPart } from "./places";

export interface ShopFacts {
    /** The trade whose words fill what the merchant never wrote, for a shop
     *  that carries no trade of its own. */
    packId: string;
    /** The shop's shown categories, in its own order. */
    categories: Array<{ slug: string; name: string; image_url: string | null }>;
    /** Parts that show nothing without these. */
    has: { reviews: boolean; afterOrderOffers: boolean };
}

export interface SwitchOptions {
    /** Keep the shop's own colours over the look's. */
    keepColors?: boolean;
    /** Keep the page a product opens on as it is today. */
    keepProductPage?: boolean;
    /** Parts at the end of a page, shown or hidden by the merchant. */
    parts?: Readonly<Record<string, boolean>>;
}

/** A part of the old look that stands at the end of its page. */
export interface LeftoverPart {
    id: string;
    page_id: PageId;
    type: string;
    words: I18nString | null;
    photo: string | null;
    on: boolean;
}

export interface SwitchedLook {
    config: StoreConfigV2;
    leftovers: LeftoverPart[];
    /** The merchant's words that stay in the saved old look alone: the labels
     *  of parts the new look does another way. */
    onlyInOld: Atom[];
    /** How much of the shop is the merchant's own. */
    own: { words: number; photos: number };
}

/** Pages that are mostly the merchant's own writing. Once touched they stay
 *  as they are, dressed in the new look. */
const WRITTEN_PAGES: ReadonlySet<PageId> = new Set<PageId>([
    "about", "faq", "contact", "policy_shipping", "policy_returns", "policy_privacy", "policy_terms", "not_found",
]);

/** Parts that run the shop: every look brings its own, so an old one is never
 *  kept beside it. */
const WORKING_PARTS: ReadonlySet<string> = new Set([
    "ask_pill", "booking_bar", "booking_info", "booking_service", "booking_slots", "car_check", "cart_bar", "delivery_when",
    "fit_preview", "kids_buy", "order_confirmation", "piece_facts", "piece_story", "product_facts", "product_size",
    "product_stage", "product_story", "search_bar_live", "service_picker", "staff_picker", "sticky_cta_bar", "usage_steps",
]);

/** Parts that fill themselves from the shop, kept when it has what they show. */
const SELF_FILLING: Readonly<Record<string, (s: Switching) => boolean>> = {
    product_reviews: (s) => s.facts.has.reviews,
    product_bundles: (s) => (s.current.commerce?.bundles ?? []).some((b) => b.enabled !== false),
    post_purchase_offer: (s) => s.facts.has.afterOrderOffers,
};

/** Parts pinned over the page: always its last. */
const PINNED_PARTS: ReadonlySet<string> = new Set(["ask_pill", "booking_bar", "cart_bar", "sticky_cta_bar"]);

/** How a product's card is drawn. An old row of products takes the look's. */
const CARD_FIELDS = ["card_style", "card_tint", "card_stagger", "card_action", "look_id", "scribble_color"] as const;

/** One of the shop's parts, with what is the merchant's in it. */
interface Part {
    section: SectionInstance;
    base: Base;
    own: OwnFields;
    /** The merchant placed it: the look never had it here. */
    added: boolean;
}

interface Switching {
    current: StoreConfigV2;
    /** The shop as its look would open it today; null when that is unknown. */
    was: StoreConfigV2 | null;
    /** `was` is the very version the shop opened with, so a part missing from
     *  the shop was taken out by the merchant, not added to the look since. */
    sameVersion: boolean;
    next: StoreConfigV2;
    trustMarks: boolean;
    facts: ShopFacts;
    options: SwitchOptions;
    /** Every part of the shop, as it was read on the way. */
    read: Part[];
    leftovers: LeftoverPart[];
}

/** The shop in another look. Null for a look that does not exist. */
export function switchLook(current: StoreConfigV2, lookId: string, facts: ShopFacts, options: SwitchOptions = {}): SwitchedLook | null {
    const look = getStoreTemplate(lookId);
    if (!look) return null;
    const stamp = current.template;
    const oldLook = stamp ? getStoreTemplate(stamp.direction_id) : undefined;
    const oldKnown = oldLook !== undefined && oldLook.id === stamp?.direction_id;
    const open = (templateId: string) =>
        buildStarterStoreConfigV2({
            templateId,
            packId: stamp?.pack_id ?? facts.packId,
            businessName: current.brand_kit.identity.name ?? "",
            whatsappNumber: current.commerce?.whatsapp_number,
            enabledLocales: current.enabled_locales,
        });

    const s: Switching = {
        current,
        was: oldKnown ? open(oldLook.id) : null,
        sameVersion: oldKnown && stamp?.version === oldLook.version,
        next: open(look.id),
        trustMarks: stamp !== undefined && stamp.own_words !== true,
        facts,
        options,
        read: [],
        leftovers: [],
    };

    const config: StoreConfigV2 = {
        ...deepCloneJson(current),
        brand_kit: {
            ...s.next.brand_kit,
            identity: deepCloneJson(current.brand_kit.identity),
            voice: sameValue(current.brand_kit.voice, s.was?.brand_kit.voice) ? s.next.brand_kit.voice : deepCloneJson(current.brand_kit.voice),
            colors: options.keepColors ? withOwnColors(s) : s.next.brand_kit.colors,
        },
        pages: s.next.pages.map((page) => {
            const meta = current.pages.find((p) => p.page_id === page.page_id)?.meta ?? page.meta;
            return { page_id: page.page_id, sections: switchPage(s, page.page_id), ...(meta ? { meta: deepCloneJson(meta) } : {}) };
        }),
        globals: switchGlobals(s),
    };
    // Written for the old look's parts; it would bend the new one's.
    delete config.custom_css;
    if (s.next.template) config.template = { ...s.next.template, ...(s.trustMarks ? {} : { own_words: true }) };

    const mine = ownAtoms(s);
    const there = new Set(atomsOf(config, "", false).map((a) => a.value));
    return {
        config,
        leftovers: s.leftovers,
        onlyInOld: mine.filter((a) => !there.has(a.value)),
        own: { words: count(mine, "words", "text"), photos: count(mine, "photo") },
    };
}

/** The shop's own hand in the colours: the ones on its buttons and marks. The
 *  look keeps its grounds and inks, so the page stays readable. */
function withOwnColors(s: Switching): StoreConfigV2["brand_kit"]["colors"] {
    const { primary, secondary, accent } = s.current.brand_kit.colors;
    return { ...s.next.brand_kit.colors, primary, secondary, accent };
}

// ── Pages ─────────────────────────────────────────────────────────────

const sectionsOf = (cfg: StoreConfigV2 | null, pageId: PageId): SectionInstance[] =>
    cfg?.pages.find((p) => p.page_id === pageId)?.sections ?? [];

/** The part of the same type standing at the same turn: the second row of
 *  products answers the second row of products. */
function twin(list: readonly SectionInstance[], section: SectionInstance, among: readonly SectionInstance[]): SectionInstance | undefined {
    const turn = among.filter((x) => x.type === section.type).indexOf(section);
    return list.filter((x) => x.type === section.type)[turn];
}

function readPart(s: Switching, section: SectionInstance, was: SectionInstance | undefined): Part {
    const base = baseAsShown(section.type, section.base);
    const origin = {
        was: was ? baseAsShown(was.type, was.base) : null,
        blank: blankOf(section.type),
        trustMarks: s.trustMarks,
    };
    const part: Part = { section, base, own: ownFields(base, origin), added: s.was !== null && !was };
    s.read.push(part);
    return part;
}

const ownPart = (part: Part): OwnPart => ({ type: part.section.type, base: part.base, content: part.own.content });

function blankOf(type: string): Base {
    const blank: unknown = getManifestEntry(type)?.defaultProps;
    return isBase(blank) ? blank : {};
}

function switchPage(s: Switching, pageId: PageId): SectionInstance[] {
    const now = sectionsOf(s.current, pageId);
    const was = sectionsOf(s.was, pageId);
    const next = sectionsOf(s.next, pageId);
    // A part the platform no longer knows shows nothing anywhere.
    const parts = now.filter((x) => getManifestEntry(x.type)).map((x) => readPart(s, x, twin(was, x, now)));
    const takenOut = s.sameVersion ? was.filter((x) => !twin(now, x, was)) : [];

    const keep = pageId === "product" ? s.options.keepProductPage === true : WRITTEN_PAGES.has(pageId) && parts.some((p) => p.own.content.size > 0 || p.added);
    if (keep) return inNewClothes(parts, next);

    const placed = new Map<SectionInstance, SectionInstance>(next.map((n) => [n, withShopDoors(n, s.facts)]));
    const homeless: Part[] = [];
    for (const part of parts) {
        // A row of products the merchant added is one more row, not the look's.
        const extra = part.added && part.section.type === "product_grid";
        const same = extra ? undefined : twin(next, part.section, now);
        const base = same ? carried(same, part) : null;
        if (same && base) placed.set(same, { ...withShopDoors({ ...same, base }, part.own.content.size > 0 ? null : s.facts), ...heldBy(part, same, twin(was, part.section, now), pageId) });
        else homeless.push(part);
    }
    for (const x of takenOut) {
        const same = twin(next, x, was);
        if (same && isOptional(same.type, pageId)) placed.set(same, { ...(placed.get(same) ?? same), enabled: false });
    }

    const kept: SectionInstance[] = [];
    let openingTold = false;
    for (const part of homeless) {
        const from = ownPart(part);
        const isOpening = PLACES[from.type]?.role === "opening";
        let rest: Atom[] | null = null;
        if (part.section.enabled && part.own.content.size > 0 && !(isOpening && openingTold)) {
            const to = next.find((n) => n.type !== from.type && PLACES[n.type]?.role === PLACES[from.type]?.role && placed.get(n)?.base === n.base);
            const base = to ? moveWords(from, to) : null;
            if (to && base && isValid(to.type, base)) {
                placed.set(to, { ...to, base });
                rest = missingFrom(base, from);
            }
        }
        if (isOpening) openingTold = true;
        if (rest?.length === 0) continue;
        const section = keepAtEnd(s, pageId, part, next);
        if (section) kept.push(section);
    }
    return withKept(pageId, next.map((n) => placed.get(n) ?? n), kept);
}

/** The shop's page as it stands, each part drawn the new look's way. The
 *  look's own search bar comes and goes with it. */
function inNewClothes(parts: readonly Part[], next: readonly SectionInstance[]): SectionInstance[] {
    const now = parts.map((p) => p.section);
    const bars = next.filter((n) => n.type === "search_bar_live");
    return [
        ...bars,
        ...parts
            .filter((p) => p.section.type !== "search_bar_live")
            .map(({ section }) => {
                const like = twin(next, section, now);
                const dressed = like ? { ...withoutLook(section.base), ...lookOf(like.base) } : section.base;
                return { ...deepCloneJson(section), base: isValid(section.type, dressed) ? deepCloneJson(dressed) : deepCloneJson(section.base) };
            }),
    ];
}

const lookOf = (base: Base): Base => Object.fromEntries(Object.entries(base).filter(([k, v]) => isLookField(k, v)));
const withoutLook = (base: Base): Base => Object.fromEntries(Object.entries(base).filter(([k, v]) => !isLookField(k, v)));

/** The new look's part with the merchant's fields in it. Null when the part
 *  refuses them. */
function carried(same: SectionInstance, part: Part): Base | null {
    const fields = withCompanions(new Set([...part.own.content, ...part.own.settings]));
    if (fields.size === 0) return same.base;
    const base: Base = deepCloneJson(same.base);
    for (const key of fields) {
        const value = part.base[key];
        if (isLookField(key, value)) continue;
        if (value === undefined) delete base[key];
        // A group of settings: the look's own among them stay the look's.
        else if (isBase(value) && isBase(base[key]) && !key.endsWith("_i18n")) base[key] = { ...base[key], ...deepCloneJson(withoutLook(value)) };
        else base[key] = deepCloneJson(value);
    }
    return isValid(same.type, base) ? base : null;
}

/** What hangs on a part besides its words: hidden or shown by hand, its name
 *  in the editor, who sees it, and the tests running on it (which look for it
 *  by its id). */
function heldBy(part: Part, same: SectionInstance, was: SectionInstance | undefined, pageId?: PageId): Partial<SectionInstance> {
    const { section } = part;
    const turned = section.enabled !== (was?.enabled ?? true) && (section.enabled || isOptional(section.type, pageId));
    return {
        enabled: turned ? section.enabled : same.enabled,
        ...(section.label ? { label: section.label } : {}),
        ...(section.visibility?.length ? { visibility: deepCloneJson(section.visibility) } : {}),
        ...(section.variants?.length ? { id: section.id, variants: deepCloneJson(section.variants) } : {}),
    };
}

/** A page works without it, so a merchant who took it out keeps it out. The
 *  products are the page itself, except under a product or a placed order. */
function isOptional(type: string, pageId: PageId | undefined): boolean {
    if (type === "product_grid") return isClosedByProducts(pageId);
    const category = getManifestEntry(type)?.category;
    return category !== "page" && category !== "hero" && !WORKING_PARTS.has(type);
}

/** Pages that end on a row of other products. */
const isClosedByProducts = (pageId: PageId | undefined): boolean => pageId === "product" || pageId === "checkout_success";

function isValid(type: string, base: Base): boolean {
    return getManifestEntry(type)?.schema.safeParse(base).success ?? false;
}

// ── What has no part to go to ─────────────────────────────────────────

/** The old part, for the end of its page: shown when it still reads on its
 *  own there, hidden when it is an opening or a tool of the old look. Null
 *  when nothing in it is the merchant's. */
function keepAtEnd(s: Switching, pageId: PageId, part: Part, next: readonly SectionInstance[]): SectionInstance | null {
    const { section, own, added } = part;
    const fills = SELF_FILLING[section.type];
    if (fills) return section.enabled && fills(s) ? deepCloneJson(section) : null;
    const entry = getManifestEntry(section.type);
    const isProducts = section.type === "product_grid";
    // The list a category or a search opens is the look's own; the tabs beside
    // a product are words, unlike the rest of what runs a product page.
    if (WORKING_PARTS.has(section.type) || (entry?.category === "page" && section.type !== "pdp_info_tabs")) return null;
    if (isProducts && (pageId === "category" || pageId === "search")) return null;
    if (!added && weightOf(ownPart(part)).length === 0) return null;

    const readsAlone = entry?.category !== "hero" && (entry?.category !== "products" || isProducts || section.type === "shop_the_look");
    const on = section.enabled && (s.options.parts?.[section.id] ?? readsAlone);
    const like = isProducts ? (next.find((n) => n.type === "product_grid") ?? sectionsOf(s.next, "home").find((n) => n.type === "product_grid")) : undefined;
    const kept: SectionInstance = { ...deepCloneJson(section), enabled: on, base: like ? withCardOf(section.base, like.base) : deepCloneJson(section.base) };
    if (section.enabled) {
        const photo = [...own.content].flatMap((f) => atomsOf(section.base[f], f)).find((a) => a.kind === "photo");
        const quoted = [...own.content].map((f) => firstWords(section.base[f])).find((w) => w !== null);
        s.leftovers.push({
            id: section.id,
            page_id: pageId,
            type: section.type,
            words: quoted ?? firstWords(section.base),
            photo: photo?.value ?? null,
            on,
        });
    }
    return kept;
}

/** An old row of products with the look's own card. */
function withCardOf(base: Base, like: Base): Base {
    const out = deepCloneJson(base);
    for (const field of CARD_FIELDS) {
        if (like[field] === undefined) delete out[field];
        else out[field] = like[field];
    }
    return out;
}

/** The look's page with the kept parts: rows of products under the look's own
 *  row, the rest at the end, over a closing row of products and under nothing
 *  but what is pinned. */
function withKept(pageId: PageId, page: SectionInstance[], kept: readonly SectionInstance[]): SectionInstance[] {
    const out = [...page];
    const rows = kept.filter((x) => x.type === "product_grid");
    const rest = kept.filter((x) => x.type !== "product_grid");
    const lastRow = out.findLastIndex((x) => x.type === "product_grid");
    const end = () => {
        const last = out.findLastIndex((x) => !PINNED_PARTS.has(x.type));
        return isClosedByProducts(pageId) && out[last]?.type === "product_grid" ? last : last + 1;
    };
    if (lastRow >= 0) out.splice(lastRow + 1, 0, ...rows);
    else out.splice(end(), 0, ...rows);
    out.splice(end(), 0, ...rest);
    return out;
}

/** Tiles that open the example trade's categories open the shop's instead,
 *  or stay shut when it has too few. The other parts do this by themselves. */
function withShopDoors(section: SectionInstance, facts: ShopFacts | null): SectionInstance {
    if (!facts || (section.type !== "category_spotlight_pair" && section.type !== "collection_trio")) return section;
    const items = Array.isArray(section.base.items) ? section.base.items.filter(isBase) : [];
    const slugs = new Set(facts.categories.map((c) => `/categories/${c.slug}`));
    if (items.length > 0 && items.every((item) => typeof item.href === "string" && slugs.has(item.href))) return section;
    const pictured = facts.categories.filter((c) => c.image_url);
    const want = section.type === "collection_trio" ? 3 : 2;
    if (pictured.length < want) return { ...section, enabled: false };
    if (section.type === "category_spotlight_pair") {
        return { ...section, base: { ...section.base, source: "categories", category_slugs: pictured.slice(0, want).map((c) => c.slug) } };
    }
    // The pair above already shows the first two, when there is more to show.
    const three = pictured.length >= want + 2 ? pictured.slice(2, 2 + want) : pictured.slice(0, want);
    return {
        ...section,
        base: {
            ...section.base,
            items: three.map((c, i) => ({
                image_url: c.image_url,
                title_i18n: { ar: c.name },
                ...(isEmptyValue(items[i]?.cta_label_i18n) ? {} : { cta_label_i18n: items[i].cta_label_i18n }),
                href: `/categories/${c.slug}`,
            })),
        },
    };
}

// ── Header, footer and the bars ───────────────────────────────────────

function switchGlobals(s: Switching): StoreConfigV2["globals"] {
    const now = s.current.globals;
    const next = s.next.globals;
    const dress = (key: "header" | "footer"): SectionInstance | undefined => {
        const mine = now[key];
        const theirs = next[key];
        if (!mine || !theirs) return theirs ?? mine;
        const part = readPart(s, mine, s.was?.globals[key]);
        return { ...theirs, base: carried(theirs, part) ?? theirs.base, enabled: mine.enabled };
    };
    const { header: _header, footer: _footer, promo_bar: _bar, ...rest } = deepCloneJson(now);
    const header = dress("header");
    const footer = dress("footer");
    const promo_bar = switchPromoBar(s);
    return { ...rest, ...(header ? { header } : {}), ...(footer ? { footer } : {}), ...(promo_bar ? { promo_bar } : {}) };
}

/** The line over the header. The merchant's own words stay on it in any look;
 *  a merchant who took it down keeps it down. */
function switchPromoBar(s: Switching): SectionInstance | undefined {
    const mine = s.current.globals.promo_bar;
    const theirs = s.next.globals.promo_bar;
    const was = s.was?.globals.promo_bar;
    if (!mine) return was || !s.trustMarks ? undefined : theirs;
    const part = readPart(s, mine, was?.type === mine.type ? was : undefined);
    if (theirs?.type === mine.type) {
        return { ...theirs, base: carried(theirs, part) ?? theirs.base, ...heldBy(part, theirs, was) };
    }
    return part.own.content.size > 0 || part.added ? deepCloneJson(mine) : theirs;
}

// ── The count ─────────────────────────────────────────────────────────

/** Everything in the shop that is the merchant's, each said once. */
function ownAtoms(s: Switching): Atom[] {
    const seen = new Map<string, Atom>();
    for (const { base, own } of s.read) {
        for (const field of own.content) {
            for (const atom of atomsOf(base[field], field)) if (!seen.has(atom.value)) seen.set(atom.value, atom);
        }
    }
    return [...seen.values()];
}

const count = (atoms: readonly Atom[], ...kinds: Atom["kind"][]): number => atoms.filter((a) => kinds.includes(a.kind)).length;
