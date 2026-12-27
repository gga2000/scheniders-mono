// =====================================================================
// Where a part's words go when the new look says it another way
// =====================================================================
// Two looks rarely share an opening: one is a photo with a card, the next a
// tray that turns. What the merchant wrote still has a place in both. Each
// part below says which of its fields takes the title, the line under it, the
// photo and so on, so words travel from any opening to any other, and the same
// for a story, a row of promises, steps and category tiles.
//
// An opening that works (pick your car, build an outfit) keeps its own words:
// its title tells the shopper what to do there. It gives and never takes.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { trustIcon } from "@/lib/store-templates/content-packs";
import { atomsOf, isBase, isEmptyValue, isWords, withCompanions, type Atom, type Base } from "./fields";
import { isPlatformPhoto } from "./platform-words";

export type Role = "opening" | "story" | "promises" | "steps" | "tiles" | "answers";

/** What a part says, whichever part says it. */
type Slot = "kicker" | "title" | "lead" | "body" | "photo" | "words" | "link";

interface Place {
    role: Role;
    /** The field that holds each thing. No field, no room for it. */
    slots: Partial<Record<Slot, string>>;
    /** The list the part repeats, and what each row's fields are called. A
     *  row with `only` set says something no other part can (a live count).
     *  `icon` picks the drawing beside a row from its words. */
    rows?: { field: string; item: Partial<Record<Slot, string>>; only?: string; icon?: (words: I18nString) => string };
    /** Keeps its own words: it only gives. */
    givesOnly?: true;
}

const opening = (slots: Place["slots"], more: Partial<Place> = {}): Place => ({ role: "opening", slots, ...more });
const works = (slots: Place["slots"]): Place => opening(slots, { givesOnly: true });
const CTA = { words: "cta_label_i18n", link: "cta_href" } as const;
const BUTTON = { words: "button_label_i18n", link: "button_href" } as const;
const LINK = { words: "link_label_i18n", link: "link_href" } as const;
const STEPS: Place["rows"] = { field: "steps", item: { title: "title_i18n", body: "body_i18n" } };
/** The five drawings of `shop_promises`, by the icon the other rows use. */
const EMBLEMS: Readonly<Record<string, string>> = { payments: "cash", local_shipping: "map", location_on: "map", chat: "chat", fact_check: "open" };
const DOORS: Place["rows"] = { field: "items", item: { title: "label_i18n", link: "href", photo: "image_url" } };

export const PLACES: Readonly<Record<string, Place>> = {
    // ── Openings that take the merchant's words ─────────────────────
    hero_card_float: opening({ kicker: "badge_i18n", title: "headline_i18n", lead: "sub_i18n", photo: "bg_image_url", ...CTA }),
    hero_image: opening({ kicker: "eyebrow_i18n", title: "title_i18n", lead: "subtitle_i18n", photo: "image_url", ...CTA }),
    hero_split: opening({ kicker: "eyebrow_i18n", title: "title_i18n", lead: "subtitle_i18n", photo: "image_url", ...CTA }),
    hero_video: opening({ title: "title_i18n", lead: "subtitle_i18n", photo: "poster_url", ...CTA }),
    hero_marquee: opening({ title: "marquee_text_i18n", ...CTA }),
    hero_color_block: opening({ title: "headline_i18n", lead: "sub_i18n", photo: "image_url", ...CTA }),
    hero_menu: opening({ title: "title_i18n", lead: "sub_i18n", photo: "image_url", ...CTA }),
    booking_hero: opening({ title: "title_i18n", lead: "sub_i18n", photo: "image_url" }),
    scene_hero: opening({ title: "headline_i18n", lead: "sub_i18n", photo: "image_url", ...CTA }),
    enamel_hero: opening({ title: "headline_i18n", lead: "sub_i18n", photo: "image_url", ...CTA }),
    pegboard_hero: opening({ title: "headline_i18n", lead: "sub_i18n", ...CTA }),
    device_stage: opening({ title: "headline_i18n" }),
    clothes_rail: opening({ title: "headline_i18n" }),
    patch_quilt: opening({ title: "heading_i18n", lead: "sub_i18n", ...BUTTON }),
    letter_blocks: opening({ title: "heading_i18n", lead: "sub_i18n", ...BUTTON }),
    room_walk: opening({ title: "heading_i18n" }),
    sweet_tray_hero: opening({ title: "heading_i18n", lead: "subheading_i18n", ...CTA }),
    basket_list: opening({ title: "heading_i18n" }),
    book_world: opening({ title: "heading_i18n", lead: "subheading_i18n" }),
    hold_ride: opening({ title: "heading_i18n", lead: "body_i18n" }),
    camp_hours: opening({ title: "heading_i18n" }),
    stroke_pet: opening({ title: "heading_i18n", ...BUTTON }),
    load_bar: opening({ title: "heading_i18n", ...BUTTON }),
    /** The merchant's photo is what the glasses look at. */
    sun_glasses: opening({ title: "heading_i18n", photo: "image_url", ...BUTTON }),
    /** One photo with its words is one story; more of them stay together. */
    hero_stories: opening({}, { rows: { field: "slides", item: { kicker: "kicker_i18n", title: "headline_i18n", photo: "image_url", words: "cta_label_i18n", link: "href" } } }),

    // ── Openings that work ──────────────────────────────────────────
    bear_outfits: works({ title: "heading_i18n" }),
    blister_pack: works({ title: "heading_i18n", lead: "sub_i18n" }),
    bouquet_stage: works({}),
    box_stack: works({ title: "heading_i18n" }),
    car_picker: works({ title: "headline_i18n", photo: "image_url" }),
    cover_spin: works({ title: "heading_i18n", ...BUTTON }),
    dress_spin: works({ title: "heading_i18n", ...CTA }),
    drop_watch: works({ title: "heading_i18n", photo: "image_url", ...BUTTON }),
    foam_shave: works({ title: "heading_i18n", photo: "image_url", ...BUTTON }),
    hair_part: works({ title: "heading_i18n", lead: "body_i18n", ...CTA }),
    hero_color_field: works({}),
    jacket_zip: works({ title: "heading_i18n", lead: "inside_i18n", ...CTA }),
    jewel_tray: works({ title: "title_i18n" }),
    laptop_open: works({ title: "heading_i18n", lead: "body_i18n" }),
    lipstick_wall: works({ title: "heading_i18n", ...CTA }),
    outfit_builder: works({ title: "heading_i18n" }),
    perfume_bottle: works({}),
    pile_dig: works({ title: "heading_i18n", ...CTA }),
    pot_lid: works({ title: "heading_i18n", ...CTA }),
    power_back: works({ title: "dark_heading_i18n", ...BUTTON }),
    press_drop: works({ title: "heading_i18n", ...BUTTON }),
    ribbon_pull: works({ title: "heading_i18n" }),
    routine_switch: works({ title: "morning_heading_i18n", lead: "morning_sub_i18n" }),
    shop_the_look: works({ title: "title_i18n", photo: "image_url" }),
    silk_touch: works({ title: "heading_i18n", ...CTA }),
    size_lanes: works({ title: "heading_i18n", lead: "sub_i18n" }),
    sound_up: works({ title: "heading_i18n", ...BUTTON }),
    stitch_name: works({ title: "heading_i18n" }),
    tea_strength: works({ title: "heading_i18n" }),
    turn_wrist: works({ title: "heading_i18n", photo: "image_url", ...BUTTON }),
    wake_rooster: works({ title: "heading_i18n", photo: "image_url", ...BUTTON }),
    water_grow: works({ title: "heading_i18n", lead: "body_i18n", ...CTA }),
    zip_open: works({ title: "heading_i18n" }),

    // ── A photo with a few lines about the shop ─────────────────────
    about_block: { role: "story", slots: { kicker: "eyebrow_i18n", title: "title_i18n", body: "body_i18n", photo: "image_url" } },
    about_spotlight: { role: "story", slots: { title: "title_i18n", body: "body_i18n", photo: "bg_image_url", ...CTA } },
    brand_story: { role: "story", slots: { kicker: "eyebrow_i18n", title: "title_i18n", body: "paragraphs_i18n", photo: "accent_image_url", ...LINK } },
    drip_band: { role: "story", slots: { title: "heading_i18n", body: "body_i18n", photo: "image_url", ...CTA } },
    outfit_scene: { role: "story", slots: { title: "heading_i18n", photo: "image_url", ...LINK } },
    photo_ask: { role: "story", slots: { title: "heading_i18n", body: "body_i18n", photo: "image_url", words: "button_label_i18n", link: "href" } },
    photo_passage: { role: "story", slots: { title: "headline_i18n", body: "body_i18n", photo: "image_url", ...LINK } },
    track_photo: { role: "story", slots: { title: "heading_i18n", photo: "image_url", ...CTA } },
    velvet_moment: { role: "story", slots: { title: "title_i18n", body: "body_i18n", photo: "image_url", ...LINK } },

    // ── Short promises in a row ─────────────────────────────────────
    shop_promises: { role: "promises", slots: {}, rows: { field: "promises", item: { title: "label_i18n" }, icon: (words) => EMBLEMS[trustIcon(words)] ?? "agree" } },
    trust_badge_row: { role: "promises", slots: {}, rows: { field: "items", item: { title: "label_i18n" }, only: "metric" } },
    trust_strip: { role: "promises", slots: {}, rows: { field: "pills", item: { title: "label_i18n" }, icon: trustIcon } },

    // ── How an order goes, step by step ─────────────────────────────
    doily_steps: { role: "steps", slots: { title: "heading_i18n" }, rows: STEPS },
    floor_plan_steps: { role: "steps", slots: { title: "heading_i18n" }, rows: STEPS },
    order_timeline: { role: "steps", slots: { kicker: "kicker_i18n", title: "heading_i18n", lead: "lead_i18n" }, rows: STEPS },
    ribbon_steps: { role: "steps", slots: { title: "heading_i18n" }, rows: STEPS },

    // ── Doors to the shop's categories, each with a photo ───────────
    bento_links: { role: "tiles", slots: { title: "heading_i18n" }, rows: DOORS },
    category_spotlight_pair: { role: "tiles", slots: { kicker: "eyebrow_i18n", title: "title_i18n" }, rows: DOORS },
    collection_trio: { role: "tiles", slots: { kicker: "eyebrow_i18n", title: "title_i18n" }, rows: { field: "items", item: { title: "title_i18n", lead: "sub_i18n", words: "cta_label_i18n", link: "href", photo: "image_url" } } },
    pet_doors: { role: "tiles", slots: { title: "heading_i18n" }, rows: DOORS },
    route_list: { role: "tiles", slots: { title: "heading_i18n" }, rows: DOORS },

    // ── Folded answers on the product page ──────────────────────────
    accordion_richtext: { role: "answers", slots: { kicker: "eyebrow_i18n", title: "heading_i18n" }, rows: { field: "items", item: { title: "title_i18n", body: "body_i18n" } } },
    pdp_info_tabs: { role: "answers", slots: {}, rows: { field: "tabs", item: { title: "label_i18n", body: "body_i18n" } } },
};

/** Small print around a part: a line over the title, a button's words. Alone
 *  they are no reason to keep the whole old part. */
const SMALL: ReadonlySet<Slot> = new Set(["kicker", "words", "link"]);

/** A part of the shop, and which of its fields are the merchant's. */
export interface OwnPart {
    type: string;
    base: Base;
    content: ReadonlySet<string>;
}

/**
 * The new look's part saying what the merchant's part said. An opening takes
 * what it has room for; every other part takes all of it or nothing, so a
 * story is never told in two halves. Null when nothing moves.
 */
export function moveWords(from: OwnPart, to: { type: string; base: Base }): Base | null {
    const source = PLACES[from.type];
    const target = PLACES[to.type];
    if (!source || !target || source.role !== target.role || target.givesOnly) return null;
    const said = sayings(source, from);
    const base: Base = structuredClone(to.base);
    let moved = false;

    for (const [slot, field] of entriesOf(target.slots)) {
        const value = said[slot];
        if (slot === "words" || slot === "link" || value === undefined) continue;
        base[field] = structuredClone(value);
        moved = true;
        // The look coloured a word of its own title; this title has others.
        if (slot === "title") delete base.highlight_i18n;
        // The look's second photo, cut for wide screens, would stay on them.
        if (slot === "photo") delete base.image_wide_url;
    }
    if (moveButton(said, target.slots, base)) moved = true;
    if (target.rows) {
        const rows = target.role === "opening" ? asSlide(said, target.rows.item) : asRows(source, from, target.rows, base[target.rows.field]);
        if (rows === "no room") return null;
        if (rows) {
            base[target.rows.field] = rows;
            moved = true;
        }
    }
    if (!moved || (target.role !== "opening" && missingFrom(base, from).length > 0)) return null;
    return base;
}

/** The merchant's words, photos and picks in a part, small print left out. */
export function weightOf(from: OwnPart): Atom[] {
    const place = PLACES[from.type];
    const small = new Set(entriesOf(place?.slots ?? {}).filter(([slot]) => SMALL.has(slot)).map(([, field]) => field));
    return [...from.content].flatMap((field) => {
        const value = from.base[field];
        if (small.has(field)) return [];
        if (place?.rows?.field !== field || !Array.isArray(value)) return atomsOf(value, field).filter((a) => a.kind !== "link");
        const slotOf = new Map(entriesOf(place.rows.item).map(([slot, name]) => [name, slot]));
        return value.filter(isBase).flatMap((row) =>
            Object.entries(row).flatMap(([name, said]) => {
                const slot = slotOf.get(name);
                if (slot) return SMALL.has(slot) ? [] : atomsOf(said, name);
                // Our icon beside a promise gives way to the new look's; a
                // picture the merchant put there does not.
                return atomsOf(said, name).filter((a) => a.kind === "photo" && !isPlatformPhoto(a.value));
            }),
        );
    });
}

/** What of a part's weight cannot be read in `base`. */
export function missingFrom(base: unknown, from: OwnPart): Atom[] {
    const there = new Set(atomsOf(base, "", false).map((a) => a.value));
    return weightOf(from).filter((atom) => !there.has(atom.value));
}

type Sayings = Partial<Record<Slot, unknown>>;

function entriesOf(slots: Partial<Record<Slot, string>>): Array<[Slot, string]> {
    return Object.entries(slots).filter((entry): entry is [Slot, string] => typeof entry[1] === "string");
}

/** What the merchant said in a part's single fields, and what goes along with
 *  it (the words of a button they led elsewhere). An opening made of one slide
 *  says it there. */
function sayings(source: Place, from: OwnPart): Sayings {
    const out: Sayings = {};
    const travels = withCompanions(from.content);
    const read = (slots: Partial<Record<Slot, string>>, base: Base, mine: (field: string) => boolean) => {
        for (const [slot, field] of entriesOf(slots)) if (mine(field) && !isEmptyValue(base[field])) out[slot] = base[field];
    };
    read(source.slots, from.base, (field) => travels.has(field));
    const slides = source.role === "opening" && source.rows && from.content.has(source.rows.field) ? from.base[source.rows.field] : null;
    if (source.rows && Array.isArray(slides) && slides.length === 1 && isBase(slides[0])) read(source.rows.item, slides[0], () => true);
    return out;
}

/** The merchant's button: its words with where they lead. Their words alone
 *  do not go on a button that opens the look's own part down the page. */
function moveButton(said: Sayings, slots: Place["slots"], base: Base): boolean {
    const { words, link } = slots;
    if (!words || said.words === undefined) return false;
    if (link && said.link !== undefined) base[link] = said.link;
    else if (link && typeof base[link] === "string" && base[link].startsWith("#")) return false;
    base[words] = structuredClone(said.words);
    return true;
}

/** The merchant's rows as the new part's rows. Each starts as the look's own
 *  row in that place, so what no merchant writes (a colour, a drawing) is
 *  still there. */
function asRows(source: Place, from: OwnPart, rows: NonNullable<Place["rows"]>, shape: unknown): Base[] | "no room" | null {
    const own = source.rows && from.content.has(source.rows.field) ? from.base[source.rows.field] : null;
    if (!source.rows || !Array.isArray(own)) return null;
    const looks: unknown[] = Array.isArray(shape) ? shape : [];
    const out: Base[] = [];
    for (const [i, row] of own.entries()) {
        if (!isBase(row) || (source.rows.only && !isEmptyValue(row[source.rows.only]))) return "no room";
        const like = looks.length > 0 ? looks[i % looks.length] : null;
        const made: Base = isBase(like) ? structuredClone(like) : {};
        for (const field of Object.values(rows.item)) delete made[field];
        for (const [slot, field] of entriesOf(source.rows.item)) {
            const into = rows.item[slot];
            if (into && !isEmptyValue(row[field])) made[into] = structuredClone(row[field]);
        }
        const title = rows.item.title ? made[rows.item.title] : null;
        if (rows.icon && isWords(title)) made.icon = rows.icon(title);
        out.push(made);
    }
    return out;
}

/** An opening made of photos takes the merchant's one photo as its slide,
 *  with the words on it. Without a photo there is nothing to stand on. */
function asSlide(said: Sayings, item: Partial<Record<Slot, string>>): Base[] | null {
    if (said.photo === undefined) return null;
    const slide: Base = {};
    for (const [slot, field] of entriesOf(item)) if (said[slot] !== undefined) slide[field] = structuredClone(said[slot]);
    return [slide];
}

/** Fields that name a part or a row in it. */
const NAMING = /(?:^|_)(?:title|heading|headline)_i18n$|^(?:label|name|q)_i18n$/;

/** The first words inside a value, its title before the rest: what a list of
 *  parts quotes. The order of the fields says nothing about that: the database
 *  hands them back shortest name first. */
export function firstWords(value: unknown): I18nString | null {
    if (isWords(value)) return isEmptyValue(value) ? null : value;
    const inside = Array.isArray(value) ? value : isBase(value) ? titleFirst(value) : [];
    for (const v of inside) {
        const words = firstWords(v);
        if (words) return words;
    }
    return null;
}

function titleFirst(base: Base): unknown[] {
    const names = Object.keys(base);
    return [...names.filter((n) => NAMING.test(n)), ...names.filter((n) => !NAMING.test(n))].map((n) => base[n]);
}
