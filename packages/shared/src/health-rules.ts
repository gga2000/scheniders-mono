// =====================================================================
// Health-Score Launch Checklist — rules engine
// =====================================================================
// Pure, framework-free evaluator over `StoreConfigV2`. Produces a 0–100
// score, per-category sub-scores, and an ordered list of `CheckResult`s
// each with a fix action that deep-links to the right editor panel.
//
// Used by:
//  - apps/platform/components/store-builder-v2/health-checklist-screen.tsx
//  - apps/platform/components/store-builder-v2/editor-shell.tsx (to gate
//    the Publish button on `blocks_publish` failures)
// =====================================================================

import type { I18nString, LocaleCode, PageId, SectionInstance, StoreConfigV2 } from "./types/store-config-v2";
import { defaultGlobalSectionId, resolveI18n, SUPPORTED_LOCALES } from "./types/store-config-v2";
import { brandKitContrast, BUTTON_STANDS_OUT } from "./brand-kit-vars";
import { firstPlausiblePhone, isPlausiblePhone } from "./phone";
import { policyReviewState } from "./policy-pages";
import { starterPhotosToSwap } from "./starter-photos";
import {
    baghdadAndProvincesHours,
    deliveryCardOwnHours,
    deliveryTimeLine,
    hasOwnDeliveryLine,
    shownAnswer,
} from "./service-promises";

/* ─────────────────────────────────────────────────────────────────── */
/* Public types                                                        */
/* ─────────────────────────────────────────────────────────────────── */

export type RuleStatus = "pass" | "warn" | "fail";

export type HealthCategory =
    | "ad_compliance"
    | "seo"
    | "performance"
    | "conversion"
    | "trust"
    | "content";

export interface FixAction {
    /** Short button label. */
    label: string;
    /** Editor target — used by the platform to deep-link. */
    go_to:
        | {
              kind: "settings";
              key:
                  | "brand_kit"
                  | "versions"
                  | "scheduled"
                  | "experiments"
                  | "segments"
                  | "health"
                  | "pixels"
                  /** Delivery fees, where the store's delivery time is set too. */
                  | "shipping";
          }
        /** `tab: "seo"` opens the page's SEO panel instead of its sections;
         *  `open: "add_section"` lands on the page with the section picker
         *  open, for fixes whose remedy is "add a section here". */
        | { kind: "page"; page_id: PageId; tab?: "seo"; open?: "add_section" }

        /** `field` is the top-level field the fix is about, brought into view. */
        | { kind: "section"; page_id: PageId; section_id: string; field?: string }
        | { kind: "external"; href: string };
}

/** Why a check is in its state, when one status covers cases the merchant
 *  fixes differently. `no_section`: the page has no section that shows what
 *  the check looks for, so the merchant first adds one: a policy page with
 *  no section (to review the built policy), a product page with none that
 *  states the delivery time the shop set, a contact page with nothing that
 *  shows the store's number. `no_number`: the contact page shows shoppers
 *  no number to reach the shop by, and the store has none, which the
 *  merchant adds in Settings, not on the page. `not_in_footer`: the store
 *  has a call number and its footer's lockup has no phone line, which the
 *  merchant changes in the footer's layout. `footer_hidden`: the store has
 *  a call number and its footer is hidden, which shows none. */
export type CheckReason = "no_section" | "no_number" | "not_in_footer" | "footer_hidden";

export interface CheckResult {
    status: RuleStatus;
    /** Short message (English; can localize later). */
    message?: string;
    /** What the merchant should do. */
    fix_action?: FixAction;
    /** Hard block on publish (only allowed when status === "fail"). */
    blocks_publish?: boolean;
    /** Set when the localized copy must say which case this is. */
    reason?: CheckReason;
}

/**
 * Store facts that live outside `StoreConfigV2` but decide what shoppers
 * see. The storefront resolves its WhatsApp and call numbers from the config
 * first and then from older tenant fields (Settings, signup), so a check that
 * reads only the config warns about a number the store is already showing.
 * Callers resolve these with the storefront's own helpers
 * (`resolveTenantWhatsapp` / `resolveTenantPhone`) and pass them in; a
 * check given neither reads the config's own number (storeNumbers).
 */
export interface HealthContext {
    /** The store's WhatsApp number as the storefront resolves it for every
     *  button that opens it, or null when a shopper can reach none. */
    whatsapp?: string | null;
    /** The store's call number as the storefront resolves it, or null. */
    phone?: string | null;
    /** A share image the storefront uses from outside the config (older
     *  stores keep it in the legacy SEO settings), or null. */
    ogImage?: string | null;
}

export interface HealthCheck {
    id: string;
    category: HealthCategory;
    weight: number;
    evaluate: (cfg: StoreConfigV2, ctx: HealthContext) => CheckResult;
}

export interface HealthReport {
    /** 0–100 weighted score across all checks. */
    score: number;
    /** Per-category 0–100 score (same weighted formula scoped to the category). */
    category_scores: Record<HealthCategory, number>;
    /** All 30 checks evaluated, with merged metadata. */
    checks: Array<HealthCheck & CheckResult>;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Category weights                                                    */
/* ─────────────────────────────────────────────────────────────────── */

const CATEGORY_WEIGHT: Record<HealthCategory, number> = {
    ad_compliance: 10,
    conversion: 6,
    seo: 4,
    trust: 4,
    content: 3,
    performance: 2,
};

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers                                                             */
/* ─────────────────────────────────────────────────────────────────── */

function findPage(cfg: StoreConfigV2, id: PageId): PageId extends never ? never : ReturnType<typeof getPage> {
    return getPage(cfg, id) as never;
}

function getPage(cfg: StoreConfigV2, id: PageId) {
    return cfg.pages.find((p) => p.page_id === id);
}

function pageSections(cfg: StoreConfigV2, id: PageId): SectionInstance[] {
    return getPage(cfg, id)?.sections ?? [];
}

/** Enabled sections of one page: a hidden section shows the shopper nothing. */
function livePageSections(cfg: StoreConfigV2, id: PageId): SectionInstance[] {
    return pageSections(cfg, id).filter((s) => s.enabled !== false);
}

/** Section types that tell the shopper how buying here works (COD, delivery,
 *  returns): badges, a look's promises, or an order's steps to the door. */
const TRUST_SECTION_TYPES: ReadonlySet<string> = new Set([
    "trust_strip",
    "trust_badge_row",
    "shop_promises",
    "floor_plan_steps",
    "doily_steps",
    "ribbon_steps",
]);

/** Openings a store template brings next to the `hero_*` family. The section
 *  library files each under "hero"; packages/sections holds this list to it
 *  (_health-sections.test). A market opens on its search bar. */
const COVER_SECTION_TYPES: ReadonlySet<string> = new Set([
    "basket_list",
    "bear_outfits",
    "blister_pack",
    "book_world",
    "booking_hero",
    "bouquet_stage",
    "box_stack",
    "camp_hours",
    "car_picker",
    "clothes_rail",
    "cover_spin",
    "device_stage",
    "dress_spin",
    "drop_watch",
    "enamel_hero",
    "foam_shave",
    "hair_part",
    "hold_ride",
    "jacket_zip",
    "jewel_tray",
    "laptop_open",
    "letter_blocks",
    "lipstick_wall",
    "load_bar",
    "outfit_builder",
    "patch_quilt",
    "pegboard_hero",
    "perfume_bottle",
    "pile_dig",
    "pot_lid",
    "power_back",
    "press_drop",
    "ribbon_pull",
    "room_walk",
    "routine_switch",
    "scene_hero",
    "search_bar_live",
    "silk_touch",
    "size_lanes",
    "sound_up",
    "stitch_name",
    "stroke_pet",
    "sun_glasses",
    "sweet_tray_hero",
    "tea_strength",
    "turn_wrist",
    "wake_rooster",
    "water_grow",
    "zip_open",
]);

/** Whether a section opens a page as its cover. */
export function isCoverSection(s: Pick<SectionInstance, "type" | "base">): boolean {
    if (s.type.startsWith("hero_") || COVER_SECTION_TYPES.has(s.type)) return true;
    // A room photo with its pieces marked is a cover in its hero layout only.
    return s.type === "shop_the_look" && (s.base as { layout?: unknown }).layout === "hero";
}

/** Section types that put the shop's products, services or gifts on a page to
 *  choose from: the grid, and what some trades use in its place. */
const PRODUCT_LIST_SECTION_TYPES: ReadonlySet<string> = new Set([
    "product_grid",
    "menu_list",
    "age_grid",
    "service_picker",
    "gift_flow",
]);

/** Section types that show other people vouching for the store. */
const SOCIAL_PROOF_SECTION_TYPES: ReadonlySet<string> = new Set([
    "testimonials_carousel",
    "testimonial_cards",
    "founder_note",
    "press_quotes",
]);

/** Footer lockups that render the footer's newsletter row (bento has none). */
const FOOTER_LAYOUTS_WITH_NEWSLETTER: ReadonlySet<string> = new Set(["info_panel", "boutique"]);

/** True for a footer a store template draws itself (`look_id`): it shows the
 *  shop's call number, its WhatsApp and the sign-up row whatever layout is
 *  stored under it. packages/sections holds every look to that
 *  (_contact-reach.test). */
function drawnByLook(footer: SectionInstance): boolean {
    const id = (footer.base as { look_id?: unknown }).look_id;
    return typeof id === "string" && id !== "";
}

/** True when the shopper can sign up for news somewhere on the store. */
function hasNewsletterCapture(cfg: StoreConfigV2): boolean {
    if (livePageSections(cfg, "home").some((s) => s.type === "newsletter_inline")) return true;
    if (cfg.globals?.newsletter_popup) return true;
    const footer = cfg.globals?.footer;
    if (!footer || footer.enabled === false) return false;
    const base = footer.base as { layout?: unknown; newsletter?: { enabled?: unknown } };
    const hasRow =
        drawnByLook(footer) || (typeof base.layout === "string" && FOOTER_LAYOUTS_WITH_NEWSLETTER.has(base.layout));
    return hasRow && base.newsletter?.enabled === true;
}

/**
 * True when the product page says when an order arrives, as the storefront
 * shows it (service-promises): the delivery card with a time the shop set
 * in its settings or the merchant's own, an order card with the merchant's
 * own delivery line or, left empty, the time set in the settings, or the
 * buy box's cash-on-delivery card, which says the time set in the
 * settings. A card or line still holding a time the templates once seeded
 * says none. A product page with no sections shows the product's photos
 * and the store's own buy box (withDefaultSections), with that card.
 */
function productPageHasDeliveryPromise(cfg: StoreConfigV2): boolean {
    const settings = cfg.commerce;
    const card = baghdadAndProvincesHours(settings);
    const settingsLine = deliveryTimeLine(settings, cfg.default_locale) !== null;
    if (pageSections(cfg, "product").length === 0) return settingsLine;
    return livePageSections(cfg, "product").some((s) => {
        if (s.type === "delivery_promise") {
            const own = deliveryCardOwnHours(s.base);
            return [card.baghdad, card.provinces, own.baghdad, own.provinces].some((hours) => hours !== null);
        }
        if (hasOwnDeliveryLine((s.base as { delivery_sla_i18n?: unknown }).delivery_sla_i18n)) return true;
        if (s.type === "pdp_buy_box") return settingsLine && (s.base as { show_cod_card?: unknown }).show_cod_card !== false;
        return s.type === "pdp_direct_order" && settingsLine;
    });
}

function allEnabledSections(cfg: StoreConfigV2): SectionInstance[] {
    const out: SectionInstance[] = [];
    for (const p of cfg.pages) {
        for (const s of p.sections) {
            if (s.enabled !== false) out.push(s);
        }
    }
    // Globals as well.
    const g = cfg.globals ?? {};
    for (const k of Object.keys(g) as Array<keyof typeof g>) {
        const inst = g[k];
        if (inst && (inst as SectionInstance).enabled !== false) {
            out.push(inst as SectionInstance);
        }
    }
    return out;
}

function resolveStr(v: unknown): string {
    if (typeof v === "string") return v;
    if (v && typeof v === "object") {
        const o = v as Record<string, unknown>;
        const en = o.en;
        if (typeof en === "string") return en;
        for (const val of Object.values(o)) {
            if (typeof val === "string" && val.length > 0) return val;
        }
    }
    return "";
}

/** Walk an arbitrary object/array tree and yield every string prop value. */
function* walkStrings(value: unknown): Generator<string> {
    if (value == null) return;
    if (typeof value === "string") {
        yield value;
        return;
    }
    if (Array.isArray(value)) {
        for (const v of value) yield* walkStrings(v);
        return;
    }
    if (typeof value === "object") {
        for (const v of Object.values(value as Record<string, unknown>)) {
            yield* walkStrings(v);
        }
    }
}

/** Every string under `value`, and "" for a text field with no words in any
 *  language (`heading_i18n: {}`). */
function* walkTexts(value: unknown, key = ""): Generator<string> {
    if (typeof value === "string") {
        yield value;
        return;
    }
    if (value == null || typeof value !== "object") return;
    const entries = Object.entries(value);
    if (entries.length === 0 && key.endsWith("_i18n")) yield "";
    for (const [k, v] of entries) yield* walkTexts(v, k);
}

/** Walk an object looking for a key by name (deep). Returns first match. */
function findKey(value: unknown, predicate: (key: string) => boolean): unknown {
    if (value == null) return undefined;
    if (Array.isArray(value)) {
        for (const v of value) {
            const r = findKey(v, predicate);
            if (r !== undefined) return r;
        }
        return undefined;
    }
    if (typeof value === "object") {
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (predicate(k) && v != null && v !== "") return v;
            const r = findKey(v, predicate);
            if (r !== undefined) return r;
        }
    }
    return undefined;
}

/** Visit every plain-object node in a value (recursing through arrays). */
function walkObjects(
    value: unknown,
    visit: (obj: Record<string, unknown>) => void,
): void {
    if (value == null) return;
    if (Array.isArray(value)) {
        for (const v of value) walkObjects(v, visit);
        return;
    }
    if (typeof value === "object") {
        const obj = value as Record<string, unknown>;
        visit(obj);
        for (const v of Object.values(obj)) walkObjects(v, visit);
    }
}

/** Content pages that should stay indexable (functional pages excluded). */
const SEO_IMPORTANT_PAGES: readonly PageId[] = [
    "home",
    "about",
    "faq",
    "contact",
    "policy_shipping",
    "policy_returns",
    "policy_privacy",
    "policy_terms",
];

/** A link value that points nowhere (placeholder / dead). Empty is NOT dead —
 *  sections hide the CTA when a link is blank. */
function isDeadLink(value: unknown): boolean {
    if (typeof value !== "string") return false;
    const s = value.trim().toLowerCase();
    if (s === "") return false;
    return (
        s === "#" ||
        s === "javascript:void(0)" ||
        s.includes("localhost") ||
        s.includes("example.com") ||
        s.includes("yourdomain") ||
        s.includes("todo")
    );
}

const LOCALE_LABEL: Record<LocaleCode, string> = {
    ar: "Arabic",
    en: "English",
    ku: "Kurdish",
};

const LOCALE_KEY_SET = new Set<string>(SUPPORTED_LOCALES);

/** A translatable field: a plain object keyed ONLY by locale codes (e.g.
 *  `{ en, ar }`), with at least one string value. The all-keys-are-locales
 *  guard avoids false positives on ordinary objects that merely have an
 *  `en`/`ar` property. */
function isI18nObject(v: unknown): v is Record<string, unknown> {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    const keys = Object.keys(v as Record<string, unknown>);
    if (keys.length === 0 || !keys.every((k) => LOCALE_KEY_SET.has(k))) {
        return false;
    }
    return Object.values(v as Record<string, unknown>).some(
        (x) => typeof x === "string",
    );
}

/** Walk a props tree; for every i18n field, tally how many of `locales`
 *  have non-empty content. Does not recurse into an i18n leaf. */
function tallyI18n(
    value: unknown,
    locales: LocaleCode[],
    acc: { total: number; filled: Record<string, number> },
): void {
    if (value == null || typeof value !== "object") return;
    if (Array.isArray(value)) {
        for (const v of value) tallyI18n(v, locales, acc);
        return;
    }
    if (isI18nObject(value)) {
        acc.total += 1;
        for (const l of locales) {
            const cell = (value as Record<string, unknown>)[l];
            if (typeof cell === "string" && cell.trim().length > 0) {
                acc.filled[l] += 1;
            }
        }
        return;
    }
    for (const v of Object.values(value as Record<string, unknown>)) {
        tallyI18n(v, locales, acc);
    }
}

/* ─────────────────────────────────────────────────────────────────── */
/* Fix action helpers                                                  */
/* ─────────────────────────────────────────────────────────────────── */

function fixPage(page_id: PageId, label: string): FixAction {
    return { label, go_to: { kind: "page", page_id } };
}

/** Fix whose remedy is adding a section: opens the page with the picker up. */
function fixAddSection(page_id: PageId, label: string): FixAction {
    return { label, go_to: { kind: "page", page_id, open: "add_section" } };
}

function fixSettings(
    key: FixAction["go_to"] extends infer T ? T extends { kind: "settings"; key: infer K } ? K : never : never,
    label: string,
): FixAction {
    return { label, go_to: { kind: "settings", key } };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Individual checks                                                   */
/* ─────────────────────────────────────────────────────────────────── */

/** Convenience builder. */
function check(
    id: string,
    category: HealthCategory,
    weight: number,
    evaluate: (cfg: StoreConfigV2, ctx: HealthContext) => CheckResult,
): HealthCheck {
    return { id, category, weight, evaluate };
}

/**
 * A policy page counts as written when every policy section the shopper
 * sees holds the merchant's own text or a policy they accepted. A section
 * with neither shows the policy written from the shop's settings
 * (policy-pages): honest, but nobody has read it yet — a warning that
 * opens the section, where the merchant accepts it or writes their own.
 * A page with no sections at all shows that same built policy on the store
 * and in the preview (withBuiltPolicy), so it warns too; the merchant
 * reviews a policy in its section, so this warning (reason `no_section`)
 * asks for the policy section and lands on the page with the section
 * picker open. Hidden sections show the shopper
 * nothing, so they never count: a page whose sections are all hidden is
 * blank on the store and fails.
 */
function policyHasContent(cfg: StoreConfigV2, page_id: PageId, label: string): CheckResult {
    if (pageSections(cfg, page_id).length === 0) {
        return {
            status: "warn",
            message: `${label} page shows the policy written from your settings — add the policy section to read it, then accept it or write your own.`,
            fix_action: fixAddSection(page_id, "Add policy section"),
            reason: "no_section",
        };
    }
    const sections = livePageSections(cfg, page_id);
    if (sections.length === 0) {
        return {
            status: "fail",
            message: `${label} page has no content — required for ad platforms.`,
            blocks_publish: true,
            fix_action: fixPage(page_id, `Edit ${label}`),
        };
    }
    const unread = sections.find(
        (s) => s.type === "policy_content" && policyReviewState(s.base) === "pending",
    );
    if (unread) {
        return {
            status: "warn",
            message: `${label} page shows the policy written from your settings — read it, then accept it or write your own.`,
            fix_action: {
                label: `Review ${label}`,
                go_to: { kind: "section", page_id, section_id: unread.id },
            },
        };
    }
    return { status: "pass" };
}

/** A shop's WhatsApp and call numbers, each null when a shopper can reach
 *  none. */
interface ShopNumbers {
    whatsapp: string | null;
    phone: string | null;
}

/**
 * The store's own WhatsApp and call numbers, as every button that offers
 * them opens them: ctx, resolved by the storefront's helpers from the
 * config and the older tenant fields. A caller that resolved none leaves
 * the config's WhatsApp number, the one field both resolvers read from the
 * config. Either way a placeholder is no number (isPlausiblePhone), so no
 * check says a number is set that no button opens.
 */
function storeNumbers(cfg: StoreConfigV2, ctx: HealthContext): ShopNumbers {
    const own = firstPlausiblePhone(cfg.commerce?.whatsapp_number);
    return {
        whatsapp: ctx.whatsapp === undefined ? own : ctx.whatsapp,
        phone: ctx.phone === undefined ? own : ctx.phone,
    };
}

/** Footer lockups with a call number (site_footer): info_panel in its
 *  contact lines, boutique on its call button. The default bento footer
 *  has none. */
const FOOTER_LAYOUTS_WITH_PHONE: ReadonlySet<string> = new Set(["info_panel", "boutique"]);

/** The footer lockup with a WhatsApp button (the store's number). */
const FOOTER_LAYOUTS_WITH_WHATSAPP: ReadonlySet<string> = new Set(["boutique"]);

/** True when the footer is shown, in one of `layouts` or in a look's own
 *  drawing. A store without a footer of its own shows the default one, in the
 *  bento lockup. */
function footerLayoutIn(cfg: StoreConfigV2, layouts: ReadonlySet<string>): boolean {
    const footer = cfg.globals?.footer;
    if (!footer || footer.enabled === false) return false;
    if (drawnByLook(footer)) return true;
    const layout = (footer.base as { layout?: unknown }).layout;
    return typeof layout === "string" && layouts.has(layout);
}

/** The call number a footer lockup with a phone line shows: the footer's
 *  own when a shopper can reach it, else the store's — as the footer
 *  resolves it (resolveTenantPhone with the footer's number). */
function footerPhone(cfg: StoreConfigV2, store: ShopNumbers): string | null {
    const contact = (cfg.globals?.footer?.base as { contact?: { phone?: unknown } } | undefined)?.contact;
    const own = typeof contact?.phone === "string" ? contact.phone : null;
    return firstPlausiblePhone(own, store.phone);
}

/** The numbers the footer shows, on every page, the contact page too. */
function footerNumbers(cfg: StoreConfigV2, store: ShopNumbers): ShopNumbers {
    return {
        whatsapp: footerLayoutIn(cfg, FOOTER_LAYOUTS_WITH_WHATSAPP) ? store.whatsapp : null,
        phone: footerLayoutIn(cfg, FOOTER_LAYOUTS_WITH_PHONE) ? footerPhone(cfg, store) : null,
    };
}

/** The store's WhatsApp the header shows, on every page: only the floating
 *  pill on the overlay surface has one, in its menu drawer. */
function headerWhatsapp(cfg: StoreConfigV2, store: ShopNumbers): string | null {
    const header = cfg.globals?.header;
    if (!header || header.enabled === false) return null;
    const base = header.base as { layout?: unknown; surface?: unknown };
    return base.layout === "floating_pill" && base.surface === "overlay" ? store.whatsapp : null;
}

/** An I18n field as stored: a string, a per-locale map, or neither. */
function i18nOf(v: unknown): I18nString | string | undefined {
    return typeof v === "string" || (v !== null && typeof v === "object") ? (v as I18nString | string) : undefined;
}

/**
 * The WhatsApp a contact card on the contact page opens (faq_contact_split):
 * the card's own number when a shopper can reach it, else the store's (as
 * the card resolves it: resolveTenantWhatsapp with the card's number). The
 * section shows only beside a question it shows (shownFaqItems leaves out
 * a promise question the shop has nothing true to answer), and the card
 * only with a button label; both read in the store's language. A contact
 * page with no sections shows the store's own card (withDefaultSections),
 * which always asks about paying on delivery and opens the store's number.
 */
function contactCardWhatsapp(cfg: StoreConfigV2, store: ShopNumbers): string | null {
    if (pageSections(cfg, "contact").length === 0) return store.whatsapp;
    const locale = cfg.default_locale;
    for (const s of livePageSections(cfg, "contact")) {
        if (s.type !== "faq_contact_split") continue;
        const base = s.base as {
            items?: unknown;
            contact?: { whatsapp_number?: unknown; cta_label_i18n?: unknown };
        };
        const items: unknown[] = Array.isArray(base.items) ? base.items : [];
        const asks = items.some((item) => {
            const { q_i18n, a_i18n } = (item ?? {}) as { q_i18n?: unknown; a_i18n?: unknown };
            const question = resolveI18n(i18nOf(q_i18n), locale);
            return shownAnswer(question, resolveI18n(i18nOf(a_i18n), locale), cfg.commerce, locale) !== null;
        });
        if (!asks) continue;
        if (resolveI18n(i18nOf(base.contact?.cta_label_i18n), locale) === "") continue;
        const own = base.contact?.whatsapp_number;
        const number = firstPlausiblePhone(typeof own === "string" ? own : null, store.whatsapp);
        if (number !== null) return number;
    }
    return null;
}

export const HEALTH_CHECKS: HealthCheck[] = [
    /* ── Ad compliance (8) ───────────────────────────────────────── */
    check("privacy_policy_has_content", "ad_compliance", 1, (cfg) =>
        policyHasContent(cfg, "policy_privacy", "Privacy policy"),
    ),
    check("shipping_policy_has_content", "ad_compliance", 1, (cfg) =>
        policyHasContent(cfg, "policy_shipping", "Shipping policy"),
    ),
    check("returns_policy_has_content", "ad_compliance", 1, (cfg) =>
        policyHasContent(cfg, "policy_returns", "Returns policy"),
    ),
    check("terms_has_content", "ad_compliance", 1, (cfg) =>
        policyHasContent(cfg, "policy_terms", "Terms & conditions"),
    ),
    check("contact_phone_set", "ad_compliance", 1, (cfg, ctx) => {
        const store = storeNumbers(cfg, ctx);
        if (footerNumbers(cfg, store).phone !== null) return { status: "pass" };
        const own = cfg.globals?.footer;
        if (footerPhone(cfg, store) !== null && own?.enabled === false) {
            // A number to show, and a footer that shows nothing.
            return {
                status: "warn",
                message: "Your footer is hidden, so your phone number doesn't show.",
                fix_action: {
                    label: "Show footer",
                    go_to: { kind: "section", page_id: "home", section_id: own.id },
                },
                reason: "footer_hidden",
            };
        }
        if (footerPhone(cfg, store) !== null) {
            // A number to show, and a footer lockup with no phone line (the
            // default bento one). The footer's layout is where that changes.
            return {
                status: "warn",
                message: "Your footer doesn't show your phone number — its Light panel and Boutique layouts do.",
                fix_action: {
                    label: "Change footer layout",
                    go_to: {
                        kind: "section",
                        page_id: "home",
                        section_id: own?.id ?? defaultGlobalSectionId("footer"),
                        field: "layout",
                    },
                },
                reason: "not_in_footer",
            };
        }
        return {
            status: "warn",
            message: "No contact phone detected in footer — add one for ad-platform trust.",
            // The store call number is set in Settings → Business; the footer
            // shows it when it has no phone of its own.
            fix_action: {
                label: "Add store phone",
                go_to: { kind: "external", href: "/settings?section=business" },
            },
        };
    }),
    check("whatsapp_number_set", "ad_compliance", 1, (cfg, ctx) => {
        // The number the store's WhatsApp buttons open (storeNumbers: the
        // commerce config the onboarding wizard writes, else the older
        // Settings/signup fields), else a section's own number. Only one a
        // shopper can reach counts: a placeholder opens no chat.
        if (storeNumbers(cfg, ctx).whatsapp !== null) return { status: "pass" };
        for (const s of allEnabledSections(cfg)) {
            const w = findKey(
                s.base,
                (k) => /^wa_number$|^whatsapp_number$|^whatsapp$/.test(k),
            );
            if (isPlausiblePhone(resolveStr(w))) return { status: "pass" };
        }
        return {
            status: "warn",
            message: "No WhatsApp number set — strongly recommended for Iraq.",
            fix_action: fixPage("home", "Add WhatsApp number"),
        };
    }),
    check("pixel_or_gtm_configured", "ad_compliance", 1, (cfg) => {
        const pixels = cfg.globals?.analytics_pixels;
        if (!pixels) {
            return {
                status: "fail",
                message: "No analytics pixel configured — required for ad campaigns.",
                blocks_publish: true,
                fix_action: fixSettings("pixels", "Configure pixels"),
            };
        }
        let hasAny = false;
        for (const v of walkStrings(pixels.base)) {
            if (v.trim().length > 0) {
                hasAny = true;
                break;
            }
        }
        if (!hasAny) {
            return {
                status: "fail",
                message: "Pixel config is empty — fill in at least one pixel id.",
                blocks_publish: true,
                fix_action: fixSettings("pixels", "Configure pixels"),
            };
        }
        return { status: "pass" };
    }),
    check("og_image_set", "ad_compliance", 1, (cfg, ctx) => {
        // The storefront falls back to the home page's SEO image for every
        // page's link preview (storeOgImage), so either one is enough.
        const og =
            cfg.brand_kit?.identity?.og_image_url?.trim() ||
            ctx.ogImage?.trim() ||
            getPage(cfg, "home")?.meta?.og_image_url?.trim();
        if (og) return { status: "pass" };
        return {
            status: "fail",
            message: "No social-share image — ad previews will be ugly.",
            blocks_publish: true,
            fix_action: fixSettings("brand_kit", "Upload OG image"),
        };
    }),

    /* ── SEO (5) ─────────────────────────────────────────────────── */
    check("home_meta_title", "seo", 1, (cfg) => {
        const home = getPage(cfg, "home");
        const title = resolveStr(home?.meta?.title);
        if (title.trim().length > 0) return { status: "pass" };
        return {
            status: "fail",
            message: "Home has no meta title — search results will look broken.",
            fix_action: { label: "Edit Home SEO", go_to: { kind: "page", page_id: "home", tab: "seo" } },
        };
    }),
    check("home_meta_description", "seo", 1, (cfg) => {
        const home = getPage(cfg, "home");
        const desc = resolveStr(home?.meta?.description);
        if (desc.trim().length > 0) return { status: "pass" };
        return {
            status: "warn",
            message: "Home has no meta description — Google will guess one.",
            fix_action: { label: "Edit Home SEO", go_to: { kind: "page", page_id: "home", tab: "seo" } },
        };
    }),
    check("every_page_has_meta_title", "seo", 1, (cfg) => {
        // Functional pages (cart/checkout/search/404) aren't crawlable content
        // and don't need an SEO title. Every other defined page renders a real
        // crawlable URL — even with zero sections it falls back to a legacy
        // template — so it must be checked regardless of section count.
        // Product and category templates are titled per item by the
        // storefront ("<product> — <store>"), so a template title is never
        // used on any live URL and must not count as missing.
        const NON_SEO_PAGES: ReadonlySet<PageId> = new Set([
            "product",
            "category",
            "search",
            "cart",
            "checkout",
            "checkout_success",
            "track",
            "not_found",
        ]);
        const missing: PageId[] = [];
        for (const p of cfg.pages) {
            if (NON_SEO_PAGES.has(p.page_id)) continue;
            if (p.meta?.noindex) continue; // intentionally not indexed
            const t = resolveStr(p.meta?.title);
            if (!t.trim()) missing.push(p.page_id);
        }
        if (missing.length === 0) return { status: "pass" };
        return {
            status: "warn",
            message: `${missing.length} page(s) missing meta title: ${missing.join(", ")}.`,
            fix_action: {
                label: "Fix meta titles",
                go_to: { kind: "page", page_id: missing[0], tab: "seo" },
            },
        };
    }),
    check("business_name_set", "seo", 1, (cfg) => {
        const name = cfg.brand_kit?.identity?.name?.trim();
        if (name) return { status: "pass" };
        return {
            status: "fail",
            message: "Business name is empty — set it in Brand Kit.",
            fix_action: fixSettings("brand_kit", "Set business name"),
        };
    }),
    check("tagline_set", "seo", 1, (cfg) => {
        const tagline = resolveStr(cfg.brand_kit?.identity?.tagline);
        if (tagline.trim()) return { status: "pass" };
        return {
            status: "warn",
            message: "Tagline is empty — used as the store description when shoppers save it to their phone.",
            fix_action: fixSettings("brand_kit", "Add tagline"),
        };
    }),
    check("important_pages_indexable", "seo", 1, (cfg) => {
        // H3: an important content page set to noindex won't be listed by Google.
        // noindex on the home page is almost always a mistake → fail.
        const noindexed = SEO_IMPORTANT_PAGES.filter(
            (id) => getPage(cfg, id)?.meta?.noindex === true,
        );
        if (noindexed.length === 0) return { status: "pass" };
        const homeHidden = noindexed.includes("home");
        return {
            status: homeHidden ? "fail" : "warn",
            message: homeHidden
                ? "Home page is set to noindex — Google can't list your store. Remove it unless intentional."
                : `${noindexed.length} important page(s) set to noindex — Google won't list them.`,
            fix_action: fixPage(noindexed[0], "Review noindex"),
        };
    }),
    check("images_have_alt_text", "seo", 1, (cfg) => {
        // H5: only flag images on sections that DO expose an alt field but left
        // it empty (decorative images without an alt field are skipped).
        let missing = 0;
        for (const s of allEnabledSections(cfg)) {
            walkObjects(s.base, (obj) => {
                const imgKey = Object.keys(obj).find((k) =>
                    /(^image_url$|_image_url$|^image$|_image$)/.test(k),
                );
                if (!imgKey || !resolveStr(obj[imgKey]).trim()) return;
                const altKey = Object.keys(obj).find((k) =>
                    /(^alt$|^image_alt$|_alt$)/.test(k),
                );
                if (!altKey) return; // no alt field → decorative, skip
                if (!resolveStr(obj[altKey]).trim()) missing++;
            });
        }
        if (missing === 0) return { status: "pass" };
        return {
            status: "warn",
            message: `${missing} image${missing === 1 ? "" : "s"} missing alt text — hurts accessibility + image SEO.`,
            fix_action: fixPage("home", "Add image alt text"),
        };
    }),
    check("no_dead_cta_links", "conversion", 1, (cfg) => {
        // H6: CTA links pointing at placeholders ("#", localhost, example.com)
        // silently kill conversion. Empty links are intentional (CTA hidden).
        let dead = 0;
        for (const s of allEnabledSections(cfg)) {
            walkObjects(s.base, (obj) => {
                for (const [k, v] of Object.entries(obj)) {
                    // CTA/link fields only — not image_url etc.
                    if (/(href$|^url$|^link_url$)/.test(k) && isDeadLink(v)) {
                        dead++;
                    }
                }
            });
        }
        if (dead === 0) return { status: "pass" };
        return {
            status: "warn",
            message: `${dead} link${dead === 1 ? "" : "s"} point nowhere (#, localhost, placeholder) — fix before launch.`,
            fix_action: fixPage("home", "Fix broken links"),
        };
    }),

    /* ── Performance (4) ─────────────────────────────────────────── */
    check("home_section_count_reasonable", "performance", 1, (cfg) => {
        const n = pageSections(cfg, "home").length;
        if (n <= 12) return { status: "pass" };
        return {
            status: "warn",
            message: `Home has ${n} sections — consider trimming to ≤12 for faster loads.`,
            fix_action: fixPage("home", "Open Home"),
        };
    }),
    check("font_count_reasonable", "performance", 1, (cfg) => {
        const t = cfg.brand_kit?.typography;
        if (!t) return { status: "pass" };
        const fonts = new Set<string>();
        // Every family the storefront downloads, Arabic pairings included.
        for (const f of [t.display, t.body, t.display_ar, t.body_ar]) {
            if (f) fonts.add(f);
        }
        if (fonts.size > 2) {
            return {
                status: "warn",
                message: `Using ${fonts.size} distinct font families — heavier page load.`,
                fix_action: fixSettings("brand_kit", "Tune typography"),
            };
        }
        return { status: "pass" };
    }),
    check("brand_colors_readable", "conversion", 1, (cfg) => {
        // Conversion, not content: unreadable text and lost buttons cost
        // sales. Body text needs WCAG AA (4.5:1) on the page. The main colour
        // fills buttons, whose label always reads on it, and its words take a
        // readable shade (brandKitContrast), so all it needs is to stand out
        // from the page: a yellow button on cream does, a cream one doesn't.
        const { inkOnSurface, primaryFromSurface } = brandKitContrast(cfg.brand_kit);
        const textReads = inkOnSurface >= 4.5;
        if (textReads && primaryFromSurface >= BUTTON_STANDS_OUT) return { status: "pass" };
        // Text below 3:1, or buttons a hair away from the page colour, all but
        // vanish: shoppers can't use them, so it is a fault, not a hint.
        const lost = inkOnSurface < 3 || primaryFromSurface < 0.05;
        return {
            status: lost ? "fail" : "warn",
            message: textReads
                ? "The main color is too close to the page background: buttons don't stand out."
                : `The text is hard to read on the page background (${inkOnSurface.toFixed(2)}:1).`,
            fix_action: fixSettings("brand_kit", "Adjust colors"),
        };
    }),
    check("logo_uploaded", "performance", 1, (cfg) => {
        const logo = cfg.brand_kit?.identity?.logo_url;
        if (logo && logo.trim()) return { status: "pass" };
        return {
            status: "warn",
            message: "No logo uploaded.",
            fix_action: fixSettings("brand_kit", "Upload logo"),
        };
    }),
    check("favicon_uploaded", "performance", 1, (cfg) => {
        const fav = cfg.brand_kit?.identity?.favicon_url;
        if (fav && fav.trim()) return { status: "pass" };
        return {
            status: "warn",
            message: "No favicon — browser tab will show a generic icon.",
            fix_action: fixSettings("brand_kit", "Upload favicon"),
        };
    }),

    /* ── Conversion (7) ──────────────────────────────────────────── */
    check("home_has_hero", "conversion", 1, (cfg) => {
        if (pageSections(cfg, "home").some(isCoverSection)) return { status: "pass" };
        return {
            status: "fail",
            message: "Home has no hero — first impression is empty.",
            fix_action: fixAddSection("home", "Add a hero"),
        };
    }),
    check("home_has_trust_strip", "conversion", 1, (cfg) => {
        const hit = livePageSections(cfg, "home").some((s) => TRUST_SECTION_TYPES.has(s.type));
        if (hit) return { status: "pass" };
        return {
            status: "warn",
            message: "Home has no trust strip — adds credibility above the fold.",
            fix_action: fixAddSection("home", "Add trust strip"),
        };
    }),
    check("home_has_product_grid", "conversion", 1, (cfg) => {
        const hit = pageSections(cfg, "home").some((s) => PRODUCT_LIST_SECTION_TYPES.has(s.type));
        if (hit) return { status: "pass" };
        return {
            status: "fail",
            message: "Home has no product grid — visitors can't browse.",
            fix_action: fixAddSection("home", "Add product grid"),
        };
    }),
    check("home_has_testimonials", "conversion", 1, (cfg) => {
        const hit = livePageSections(cfg, "home").some((s) =>
            SOCIAL_PROOF_SECTION_TYPES.has(s.type),
        );
        if (hit) return { status: "pass" };
        return {
            status: "warn",
            message: "Home has no testimonials or founder note — social proof builds trust.",
            fix_action: fixAddSection("home", "Add testimonials"),
        };
    }),
    check("home_has_newsletter", "conversion", 1, (cfg) => {
        if (hasNewsletterCapture(cfg)) return { status: "pass" };
        return {
            status: "warn",
            message: "No newsletter capture — you're losing the visitors who don't buy today.",
            fix_action: fixAddSection("home", "Add newsletter"),
        };
    }),
    check("pdp_has_delivery_promise", "conversion", 1, (cfg) => {
        if (productPageHasDeliveryPromise(cfg)) return { status: "pass" };
        // No time set: the store's delivery time is set on Delivery fees.
        if (deliveryTimeLine(cfg.commerce, cfg.default_locale) === null) {
            return {
                status: "warn",
                message: "Product page does not say when an order arrives — boosts conversion.",
                fix_action: fixSettings("shipping", "Set a delivery time"),
            };
        }
        // A time is set and no section of the product page states it.
        return {
            status: "warn",
            message: "Product page has no section that states the delivery time you set.",
            fix_action: fixAddSection("product", "Add to Product page"),
            reason: "no_section",
        };
    }),
    check("cart_has_promo_or_upsell", "conversion", 1, (cfg) => {
        const cart = pageSections(cfg, "cart");
        const hit = cart.some(
            (s) =>
                s.type === "promo_banner" ||
                s.type === "product_grid" ||
                s.type === "free_gift_strip",
        );
        if (hit) return { status: "pass" };
        return {
            status: "warn",
            message: "Cart has no promo or upsell module — leave AOV on the table.",
            fix_action: fixAddSection("cart", "Add to Cart page"),
        };
    }),

    /* ── Trust (3) ───────────────────────────────────────────────── */
    check("at_least_one_testimonial", "trust", 1, (cfg) => {
        // Having the section at all counts; product reviews are shopper proof too.
        const hit = allEnabledSections(cfg).some(
            (s) => SOCIAL_PROOF_SECTION_TYPES.has(s.type) || s.type === "product_reviews",
        );
        if (hit) return { status: "pass" };
        return {
            status: "warn",
            message: "No testimonials anywhere on the store.",
            fix_action: fixAddSection("home", "Add testimonials"),
        };
    }),
    check("social_links_set", "trust", 1, (cfg) => {
        const footer = cfg.globals?.footer;
        if (!footer) {
            return {
                status: "warn",
                message: "No footer configured — add social links there.",
                fix_action: fixSettings("brand_kit", "Configure footer"),
            };
        }
        const hit = findKey(
            footer.base,
            (k) => /instagram|facebook|tiktok|twitter|youtube|telegram|social/.test(k),
        );
        if (hit && resolveStr(hit).trim()) return { status: "pass" };
        return {
            status: "warn",
            message: "Footer has no social links.",
            fix_action: fixSettings("brand_kit", "Edit footer"),
        };
    }),
    check("contact_page_populated", "trust", 1, (cfg, ctx) => {
        // What a shopper finds at /contact. A contact page with no sections
        // shows the store's own questions (withDefaultSections), so it is
        // not empty; one whose sections are all hidden is.
        if (pageSections(cfg, "contact").length > 0 && livePageSections(cfg, "contact").length === 0) {
            return {
                status: "warn",
                message: "Every section on your contact page is hidden, so shoppers see an empty page.",
                fix_action: fixPage("contact", "Edit contact page"),
            };
        }
        // The page helps only while it shows a number to reach the shop by:
        // its contact card's WhatsApp, the header menu's, or the footer's
        // WhatsApp or call number (the header and footer are on every page).
        const store = storeNumbers(cfg, ctx);
        const footer = footerNumbers(cfg, store);
        const shown = contactCardWhatsapp(cfg, store) ?? headerWhatsapp(cfg, store) ?? footer.whatsapp ?? footer.phone;
        if (shown !== null) return { status: "pass" };
        if (store.whatsapp !== null || store.phone !== null) {
            // The store has a number; nothing on the page shows it. A
            // contact card does, with the store's WhatsApp.
            return {
                status: "warn",
                message: "Your store has a number, but nothing on your contact page shows it, so shoppers can't reach you from there.",
                fix_action: fixAddSection("contact", "Add a contact card"),
                reason: "no_section",
            };
        }
        // Both numbers are set in Settings → Business.
        return {
            status: "warn",
            message: "No WhatsApp or phone number shows on your store, so shoppers can't reach you from your contact page.",
            fix_action: {
                label: "Add your number",
                go_to: { kind: "external", href: "/settings?section=business" },
            },
            reason: "no_number",
        };
    }),

    /* ── Content (4) ─────────────────────────────────────────────── */
    check("home_has_content", "content", 2, (cfg) => {
        // EC11: a home page with no ENABLED sections renders an empty
        // storefront (just header/footer chrome). Blocks publish — an empty
        // home is never intentional, and historically it silently fell back
        // to the legacy template (split-brain store). All-hidden counts as
        // empty: a section toggled off contributes nothing to the page.
        const enabled = pageSections(cfg, "home").filter((s) => s.enabled !== false);
        if (enabled.length === 0) {
            return {
                status: "fail",
                message: "Home page has no visible sections — add at least one.",
                blocks_publish: true,
                fix_action: fixPage("home", "Build home page"),
            };
        }
        return { status: "pass" };
    }),
    check("at_least_one_image_per_hero", "content", 1, (cfg) => {
        // Every image key a hero section stores its picture under, video
        // included (hero_card_float keeps it in `bg_image_url`).
        const IMAGE_KEY = /^(image_url|image|bg_url|bg_image_url|background_image_url|media_url|video_url|poster_url)$/;
        // The field a hero keeps its picture in, for a hero that has none yet.
        const IMAGE_FIELD: Record<string, string> = {
            hero_card_float: "bg_image_url",
            hero_video: "video_url",
        };
        const missing: Array<{ page_id: PageId; section_id: string; field: string }> = [];
        for (const page of cfg.pages) {
            for (const s of page.sections) {
                if (s.enabled === false || !s.type.startsWith("hero_")) continue;
                const img = findKey(s.base, (k) => IMAGE_KEY.test(k));
                if (!img || !resolveStr(img).trim()) {
                    missing.push({
                        page_id: page.page_id,
                        section_id: s.id,
                        field: IMAGE_FIELD[s.type] ?? "image_url",
                    });
                }
            }
        }
        const first = missing[0];
        if (!first) return { status: "pass" };
        return {
            status: "warn",
            message: `${missing.length} hero section(s) missing an image (${[...new Set(missing.map((m) => m.page_id))].join(", ")}).`,
            // Open the first hero that needs a picture, not always Home.
            fix_action: {
                label: "Add hero image",
                go_to: { kind: "section", page_id: first.page_id, section_id: first.section_id, field: first.field },
            },
        };
    }),
    check("every_section_enabled_has_content", "content", 1, (cfg) => {
        // A section with text of its own and none of it written. One that
        // keeps no text at all (a basket bar, a search bar) draws the shop's
        // data and has nothing to fill.
        const empty = allEnabledSections(cfg).filter((s) => {
            const texts = [...walkTexts(s.base)];
            return texts.length > 0 && texts.every((v) => v.trim() === "");
        });
        if (empty.length === 0) return { status: "pass" };
        return {
            status: "warn",
            message: `${empty.length} enabled section(s) have no text content.`,
            fix_action: fixPage("home", "Review empty sections"),
        };
    }),
    check("starter_photos_swapped", "content", 1, (cfg) => {
        // A store seeded from a template opens with its starter photos; each
        // is someone else's picture until the merchant puts their own in.
        const spots = starterPhotosToSwap(cfg);
        const first = spots[0];
        if (!first) return { status: "pass" };
        const total = spots.reduce((n, s) => n + s.count, 0);
        return {
            status: "warn",
            message: `${total} starter photo(s) from the template still show on your store.`,
            fix_action: {
                label: "Swap photo",
                go_to: { kind: "section", page_id: first.page_id, section_id: first.section_id, field: first.field },
            },
        };
    }),
    check("no_lorem_ipsum", "content", 1, (cfg) => {
        for (const p of cfg.pages) {
            for (const s of p.sections) {
                for (const v of walkStrings(s.base)) {
                    if (/lorem ipsum/i.test(v)) {
                        return {
                            status: "fail",
                            message: `Lorem ipsum placeholder text found on ${p.page_id}.`,
                            fix_action: { label: "Find & fix", go_to: { kind: "page", page_id: p.page_id } },
                        };
                    }
                }
            }
        }
        const globals = cfg.globals ?? {};
        for (const inst of Object.values(globals)) {
            if (!inst) continue;
            for (const v of walkStrings((inst as SectionInstance).base)) {
                if (/lorem ipsum/i.test(v)) {
                    return {
                        status: "fail",
                        message: "Lorem ipsum placeholder text found in a global section.",
                        fix_action: fixSettings("brand_kit", "Edit globals"),
                    };
                }
            }
        }
        return { status: "pass" };
    }),
    check("translations_complete", "content", 1, (cfg) => {
        // Warn (never block) when a merchant has ENABLED a secondary locale
        // but left it largely untranslated — those visitors would silently
        // get fallback text. The default locale is excluded (it's the source).
        const enabled =
            cfg.enabled_locales && cfg.enabled_locales.length > 0
                ? cfg.enabled_locales
                : // Same default the storefront serves (resolveVisitorLocale).
                  (["ar"] as const);
        const others = enabled.filter((l) => l !== cfg.default_locale);
        if (others.length === 0) return { status: "pass" };

        const acc = {
            total: 0,
            filled: Object.fromEntries(others.map((l) => [l, 0])) as Record<string, number>,
        };
        for (const s of allEnabledSections(cfg)) tallyI18n(s.base, others, acc);
        if (acc.total === 0) return { status: "pass" };

        const THRESHOLD = 0.6;
        let worst: LocaleCode | null = null;
        let worstPct = 1;
        for (const l of others) {
            const pct = acc.filled[l] / acc.total;
            if (pct < worstPct) {
                worstPct = pct;
                worst = l;
            }
        }
        if (worst && worstPct < THRESHOLD) {
            return {
                status: "warn",
                message: `${LOCALE_LABEL[worst]} content is only ${Math.round(worstPct * 100)}% translated — enabled-locale visitors see fallback text.`,
            };
        }
        return { status: "pass" };
    }),
    check("default_locale_enabled", "content", 1, (cfg) => {
        // The default locale is the source every other locale falls back to. If
        // it isn't itself in the enabled list, the storefront can never serve
        // the source language and visitors get unpredictable fallbacks.
        const enabled = cfg.enabled_locales ?? [];
        if (enabled.length === 0) return { status: "pass" };
        if (enabled.includes(cfg.default_locale)) return { status: "pass" };
        return {
            status: "warn",
            message: `Default language (${LOCALE_LABEL[cfg.default_locale]}) isn't in your enabled languages — add it or pick an enabled default.`,
        };
    }),
];

/* ─────────────────────────────────────────────────────────────────── */
/* Runner                                                              */
/* ─────────────────────────────────────────────────────────────────── */

function statusToPoints(s: RuleStatus): number {
    if (s === "pass") return 1;
    if (s === "warn") return 0.25;
    return 0;
}

export function runHealthChecks(cfg: StoreConfigV2, ctx: HealthContext = {}): HealthReport {
    const evaluated = HEALTH_CHECKS.map((c) => {
        const r = c.evaluate(cfg, ctx);
        return { ...c, ...r };
    });

    let total = 0;
    let max = 0;
    const catTotal: Record<HealthCategory, number> = {
        ad_compliance: 0,
        conversion: 0,
        seo: 0,
        trust: 0,
        content: 0,
        performance: 0,
    };
    const catMax: Record<HealthCategory, number> = {
        ad_compliance: 0,
        conversion: 0,
        seo: 0,
        trust: 0,
        content: 0,
        performance: 0,
    };

    for (const c of evaluated) {
        const w = c.weight * CATEGORY_WEIGHT[c.category];
        const pts = statusToPoints(c.status) * w;
        total += pts;
        max += w;
        catTotal[c.category] += pts;
        catMax[c.category] += w;
    }

    const category_scores: Record<HealthCategory, number> = {
        ad_compliance: 0,
        conversion: 0,
        seo: 0,
        trust: 0,
        content: 0,
        performance: 0,
    };
    for (const k of Object.keys(category_scores) as HealthCategory[]) {
        category_scores[k] = catMax[k] === 0 ? 0 : Math.round((100 * catTotal[k]) / catMax[k]);
    }

    const score = max === 0 ? 0 : Math.round((100 * total) / max);

    // Order: failing first, then warn, then pass; stable within group.
    evaluated.sort((a, b) => severity(a.status) - severity(b.status));

    return { score, category_scores, checks: evaluated };
}

function severity(s: RuleStatus): number {
    if (s === "fail") return 0;
    if (s === "warn") return 1;
    return 2;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers exposed for the editor-shell publish gate                   */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * The word a score earns. The number alone can hide a broken store: one
 * failing check in a light category barely moves a weighted score, so any
 * failing check caps the band at "almost", and a publish blocker at
 * "needs_work". Every surface that names the score uses this one rule.
 */
export type HealthBand = "needs_work" | "almost" | "ready" | "great";

export function healthBand(report: HealthReport): HealthBand {
    const fromScore: HealthBand =
        report.score < 40 ? "needs_work" : report.score < 70 ? "almost" : report.score < 85 ? "ready" : "great";
    if (blockingChecks(report).length > 0) return "needs_work";
    if (report.checks.some((c) => c.status === "fail") && (fromScore === "ready" || fromScore === "great")) {
        return "almost";
    }
    return fromScore;
}

export function blockingChecks(report: HealthReport): Array<HealthCheck & CheckResult> {
    return report.checks.filter((c) => c.status === "fail" && c.blocks_publish === true);
}
