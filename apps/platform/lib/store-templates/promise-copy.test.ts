// =====================================================================
// Stores seeded before the service-promise rewrite
// =====================================================================
// The packs, the directions and some section defaults once seeded
// promises only the merchant can make (helpers/promise-copy in
// @scheniders/sections). A store keeps the copy it was seeded with, so
// every reader of a stored base reads such text as today's words. For
// every direction × pack, every page template and every section default:
//   - a store seeded today reads exactly as seeded: no word it is seeded
//     with is taken for a retired one;
//   - every retired text reads as words a store is seeded with today, so
//     a later rewrite of a pack that forgets the table fails here;
//   - a store still holding the retired copy is not listed as edited by
//     the template upgrade planner.
// =====================================================================

import { describe, expect, it } from "vitest";
import type { I18nString, SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import {
    PROMISE_COPY,
    type CopyChange,
    type ItemChange,
    type PromiseCopySection,
    type ShippedCopy,
} from "@scheniders/sections/helpers/promise-copy";
import { isDeliveryTimeLabel, isDoorCheckText, SEEDED_DELIVERY_CARD_HOURS } from "@scheniders/shared/service-promises";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { PAGE_TEMPLATES } from "@/lib/page-templates";
import { baseAsShown, getManifestEntry } from "@/lib/sections-manifest";
import { applyContentPack, CONTENT_PACKS } from "./content-packs";
import { withShippedLanguages } from "./shipped-languages";
import { planTemplateUpgrade } from "./upgrade";
import { STORE_TEMPLATES } from "./index";

const LOCALES = ["ar", "en", "ku"] as const;
const TABLES = Object.keys(PROMISE_COPY) as PromiseCopySection[];
type Base = Record<string, unknown>;

function isRecord(value: unknown): value is Base {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Comparable form of a base, as the planner compares them: key order
 *  aside, and an empty object said as little as an absent key. */
function stable(value: unknown): string {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
    const entries = Object.entries(value)
        .filter(([, v]) => v !== undefined && !(isRecord(v) && Object.keys(v).length === 0))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
}

function sectionsOf(cfg: StoreConfigV2): SectionInstance[] {
    const globals = Object.values(cfg.globals).filter((s): s is SectionInstance => isRecord(s) && "base" in s);
    return [...cfg.pages.flatMap((p) => p.sections), ...globals];
}

const STORES = STORE_TEMPLATES.flatMap((t) =>
    CONTENT_PACKS.map((p) => ({
        label: `${t.id} × ${p.id}`,
        cfg: buildStarterStoreConfigV2({ templateId: t.id, packId: p.id, businessName: "متجر" }),
    })),
);
/** The sections the general looks opened with before Dec 2026. No template
 *  seeds them now, but stores still hold them and a merchant can add them,
 *  so each pack's words are laid over their defaults here. */
const EARLIER_TYPES = ["hero_split", "hero_image", "hero_video", "marquee_strip", "announcement_bar", "delivery_promise", "brand_story", "about_block", "faq_accordion", "feature_grid"];
const EARLIER_STORES = CONTENT_PACKS.map((pack) => {
    const cfg = buildStarterStoreConfigV2({ templateId: "souq", packId: pack.id, businessName: "متجر" });
    for (const page of cfg.pages) {
        if (page.page_id !== "home" && page.page_id !== "about") continue;
        page.sections = EARLIER_TYPES.map((type) => ({
            id: `earlier-${page.page_id}-${type}`,
            type,
            enabled: true,
            base: structuredClone(getManifestEntry(type)?.defaultProps ?? {}) as Base,
        }));
    }
    applyContentPack(cfg, pack);
    return { label: `earlier sections × ${pack.id}`, cfg };
});
const TEMPLATE_SECTIONS = PAGE_TEMPLATES.flatMap((t) => t.sections as SectionInstance[]);
const DEFAULT_SECTIONS: SectionInstance[] = TABLES.map((type) => ({
    id: `default-${type}`,
    type,
    enabled: true,
    base: structuredClone(getManifestEntry(type)?.defaultProps ?? {}) as Base,
}));
const SEEDED: { label: string; section: SectionInstance }[] = [
    ...[...STORES, ...EARLIER_STORES].flatMap(({ label, cfg }) => sectionsOf(cfg).map((section) => ({ label, section }))),
    ...TEMPLATE_SECTIONS.map((section) => ({ label: "page template", section })),
    ...DEFAULT_SECTIONS.map((section) => ({ label: "defaults", section })),
];

// ── Texts, per section type, field and language ───────────────────────

/** Every text in a base, as `field|locale|text` (a list's index as []). */
function textsIn(value: unknown, path: string, out: Set<string>): void {
    if (Array.isArray(value)) {
        for (const v of value) textsIn(v, `${path}[]`, out);
        return;
    }
    if (!isRecord(value)) return;
    const keys = Object.keys(value);
    if (keys.length > 0 && keys.every((k) => (LOCALES as readonly string[]).includes(k))) {
        for (const k of keys) if (typeof value[k] === "string") out.add(`${path}|${k}|${(value[k] as string).trim()}`);
        return;
    }
    for (const k of keys) textsIn(value[k], path ? `${path}.${k}` : k, out);
}

/** Today's words each table reads its retired texts as, per field. */
function nowTexts(copy: ShippedCopy, prefix = ""): { field: string; locale: string; text: string }[] {
    const out: { field: string; locale: string; text: string }[] = [];
    const add = (field: string, now: I18nString | undefined) => {
        for (const locale of LOCALES) {
            const text = now?.[locale];
            if (typeof text === "string" && text.trim()) out.push({ field: prefix + field, locale, text: text.trim() });
        }
    };
    for (const [field, changes] of Object.entries(copy.fields ?? {})) for (const c of changes) add(field, c.now);
    for (const [list, fields] of Object.entries(copy.items ?? {})) {
        for (const [field, changes] of Object.entries(fields)) for (const c of changes) add(`${list}[].${field}`, c.now);
    }
    for (const [list, changes] of Object.entries(copy.itemSets ?? {})) {
        for (const c of changes) for (const [field, now] of Object.entries(c.now)) add(`${list}[].${field}`, now);
    }
    for (const [field, changes] of Object.entries(copy.lists ?? {})) for (const c of changes) add(`${field}[]`, c.now);
    for (const [obj, nested] of Object.entries(copy.nested ?? {})) out.push(...nowTexts(nested, `${prefix}${obj}.`));
    return out;
}

// ── A store seeded before the rewrite ─────────────────────────────────

function isEmptyText(value: unknown): boolean {
    return value === undefined || (isRecord(value) && LOCALES.every((l) => !String(value[l] ?? "").trim()));
}

/** Puts a retired text back where today's seed holds its replacement (or
 *  holds nothing, for a text now left to the settings), per language.
 *  Returns the stored value and whether it put anything back. */
function agedText(stored: unknown, changes: readonly CopyChange[]): { value: unknown; aged: boolean } {
    for (const c of changes) {
        if (c.now === undefined ? !isEmptyText(stored) : !isRecord(stored)) continue;
        const next: Base = isRecord(stored) ? { ...stored } : {};
        let aged = false;
        for (const locale of LOCALES) {
            const was = c.was[locale];
            if (was === undefined) continue;
            const now = c.now?.[locale];
            const held = typeof next[locale] === "string" ? (next[locale] as string) : "";
            if (now === undefined ? !held.trim() : held === now) {
                next[locale] = was;
                aged = true;
            }
        }
        if (aged) return { value: next, aged };
    }
    return { value: stored, aged: false };
}

/** Puts a retired item back where today's seed holds the item it reads as. */
function agedItem(item: unknown, changes: readonly ItemChange[]): { value: unknown; aged: boolean } {
    if (!isRecord(item)) return { value: item, aged: false };
    const matches = (c: ItemChange) =>
        Object.entries(c.was).every(([field, was]) =>
            LOCALES.every((l) => {
                if (was[l] === undefined) return true;
                const held = isRecord(item[field]) ? String((item[field] as Base)[l] ?? "") : "";
                if (!(field in c.now)) return held === was[l];
                const now = c.now[field]?.[l];
                return now === undefined ? !held.trim() : held === now;
            }),
        );
    const change = changes.find(matches);
    if (!change) return { value: item, aged: false };
    return { value: { ...item, ...structuredClone(change.was) }, aged: true };
}

/** `base` as a store seeded before the rewrite holds it, by the section's
 *  table; `count` counts what was put back. */
function aged(base: Base, copy: ShippedCopy, count: { n: number }): Base {
    const next: Base = { ...base };
    const put = (r: { value: unknown; aged: boolean }) => {
        if (r.aged) count.n++;
        return r.value;
    };
    for (const [field, changes] of Object.entries(copy.fields ?? {})) next[field] = put(agedText(next[field], changes));
    for (const [list, changes] of Object.entries(copy.itemSets ?? {})) {
        const items = next[list];
        if (Array.isArray(items)) next[list] = items.map((item) => put(agedItem(item, changes)));
    }
    for (const [list, fields] of Object.entries(copy.items ?? {})) {
        const items = next[list];
        if (!Array.isArray(items)) continue;
        next[list] = items.map((item) => {
            if (!isRecord(item)) return item;
            const out: Base = { ...item };
            for (const [field, changes] of Object.entries(fields)) out[field] = put(agedText(out[field], changes));
            return out;
        });
    }
    for (const [field, changes] of Object.entries(copy.lists ?? {})) {
        const list = next[field];
        if (Array.isArray(list)) next[field] = list.map((entry) => put(agedText(entry, changes)));
    }
    for (const [obj, nested] of Object.entries(copy.nested ?? {})) {
        if (isRecord(next[obj])) next[obj] = aged(next[obj] as Base, nested, count);
    }
    return next;
}

function agedSection(
    section: SectionInstance,
    count: { n: number },
    tables: Readonly<Record<PromiseCopySection, ShippedCopy>> = PROMISE_COPY,
): SectionInstance {
    const type = section.type as PromiseCopySection;
    if (!TABLES.includes(type)) return section;
    let base = aged(section.base, tables[type], count);
    if (type === "delivery_promise") {
        base = { ...base, ...SEEDED_DELIVERY_CARD_HOURS };
        count.n++;
    }
    return { ...section, base };
}

/** Text in the digits the templates wrote Arabic in until 16 Nov 2026,
 *  when #1206 moved them to Latin ones («١–٣ أيام», «١٢ ساعة»). */
function arabicIndic(text: string): string {
    return text.replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)));
}

/** A table as a store seeded before 16 Nov 2026 holds it: every retired
 *  Arabic text in Arabic-Indic digits, the English as it is. */
function beforeLatinDigits(copy: ShippedCopy): ShippedCopy {
    const was = (text: I18nString): I18nString => (text.ar === undefined ? text : { ...text, ar: arabicIndic(text.ar) });
    const changes = (list: readonly CopyChange[]) => list.map((c) => ({ ...c, was: was(c.was) }));
    const map = <T,>(record: Readonly<Record<string, T>> | undefined, f: (value: T) => T) =>
        record && Object.fromEntries(Object.entries(record).map(([k, v]) => [k, f(v)]));
    return {
        fields: map(copy.fields, changes),
        items: map(copy.items, (fields) => map(fields, changes) ?? {}),
        itemSets: map(copy.itemSets, (list) =>
            list.map((c) => ({ ...c, was: map(c.was, was) ?? {} })),
        ),
        lists: map(copy.lists, changes),
        nested: map(copy.nested, beforeLatinDigits),
    };
}

const TABLES_BEFORE_LATIN_DIGITS = Object.fromEntries(
    TABLES.map((type) => [type, beforeLatinDigits(PROMISE_COPY[type])]),
) as Record<PromiseCopySection, ShippedCopy>;

/** Promises only the shop's settings may make, and the reason. */
const NOT_SEEDED: { pattern: RegExp; why: string }[] = [
    { pattern: /warranty|ضمان مكتوب|بضمان|الضمان مكتوب|شنو الضمان/i, why: "a warranty" },
    { pattern: /\d+\s*(?:hours?|days?|working days)\b|\d+-day|\d+[–-]\d+\s*(?:days|أيام)/i, why: "a delivery time or a window" },
    { pattern: /\d+\s*(?:ساعة|ساعات|يوم|يوماً|أيام)/, why: "a delivery time or a window" },
    { pattern: /same[- ]day|delivered today|within a day|بنفس اليوم|يوصل اليوم|خلال يوم/i, why: "a delivery time" },
    { pattern: /free (?:delivery|shipping|returns?)|توصيل مجاني|إرجاع مجاني|توصيل .*مجاني/i, why: "free delivery or returns" },
    { pattern: /answer fast|fast (?:answers|replies)|get right back|as soon as we can|\bany ?time\b/i, why: "a reply speed" },
    { pattern: /رد سريع|نرد بسرعة|نرد عليك بسرعة|نرد عليك بأسرع|نجاوبك|بأي وقت/, why: "a reply speed" },
];

/** Door-check wording: only a line the store recognises as the door check
 *  (shown while it is on), or the body of such a card. */
const DOOR_CHECK = /قبل ما تدفع|before you pay|بحضور المندوب|courier present|عند المندوب|with the courier|then pay|بعد ما تفتح|after (?:you )?open/i;

describe("what a store seeded today promises", () => {
    it("no service the shop has not set: no warranty, delivery time, window, free delivery or reply speed", () => {
        for (const { label, section } of SEEDED) {
            const texts = new Set<string>();
            textsIn(section.base, "", texts);
            for (const entry of texts) {
                const text = entry.slice(entry.indexOf("|", entry.indexOf("|") + 1) + 1);
                for (const { pattern, why } of NOT_SEEDED) {
                    expect(pattern.test(text), `${label} · ${section.type}: ${why} in «${text}»`).toBe(false);
                }
            }
        }
    });

    it("the door check only in a line the store shows while it is on", () => {
        for (const { label, section } of SEEDED) {
            const cards = section.type === "pillars_grid" || section.type === "feature_grid";
            const items = cards && Array.isArray(section.base.items) ? section.base.items : [];
            const doorCards = new Set(
                items.filter((item): item is Base => isRecord(item) && isRecord(item.title_i18n)
                    && LOCALES.some((l) => isDoorCheckText(String((item.title_i18n as Base)[l] ?? "")))),
            );
            const check = (value: unknown, inDoorCard: boolean): void => {
                if (Array.isArray(value)) return value.forEach((v) => check(v, inDoorCard));
                if (!isRecord(value)) return;
                const keys = Object.keys(value);
                if (keys.length > 0 && keys.every((k) => (LOCALES as readonly string[]).includes(k))) {
                    for (const text of Object.values(value)) {
                        if (typeof text !== "string" || !DOOR_CHECK.test(text) || inDoorCard) continue;
                        expect(isDoorCheckText(text), `${label} · ${section.type}: «${text}»`).toBe(true);
                    }
                    return;
                }
                for (const v of Object.values(value)) check(v, inDoorCard || doorCards.has(value));
            };
            check(section.base, false);
        }
    });

    it("the door check and the delivery time only in a field its section reads by the shop's settings", () => {
        const said = new Set<string>();
        for (const { section } of SEEDED) {
            const texts = new Set<string>();
            textsIn(section.base, "", texts);
            for (const entry of texts) {
                const [field = "", , text = ""] = entry.split("|");
                if (!isDoorCheckText(text) && !isDeliveryTimeLabel(text)) continue;
                if (!getManifestEntry(section.type)?.promiseFields?.[field]) said.add(`${section.type} ${field}: «${text}»`);
            }
        }
        expect([...said]).toEqual([]);
    });
});

/** An old section as the planner reads it beside today's seed: the retired
 *  words were rewritten in the languages they had, and a language the seed
 *  has gained since is not the merchant's change (withShippedLanguages). */
function asTodays(old: SectionInstance, today: SectionInstance): string {
    return stable(withShippedLanguages(baseAsShown(old.type, old.base), today.base));
}

describe("stores seeded before the service-promise rewrite", () => {
    it("a store seeded today reads exactly as it was seeded", () => {
        for (const { label, section } of SEEDED) {
            expect(stable(baseAsShown(section.type, section.base)), `${label} · ${section.type}`).toBe(stable(section.base));
        }
    });

    it("every retired promise reads as words a store is seeded with today", () => {
        const seededTexts = new Map<string, Set<string>>();
        for (const { section } of SEEDED) {
            const texts = seededTexts.get(section.type) ?? new Set<string>();
            textsIn(section.base, "", texts);
            seededTexts.set(section.type, texts);
        }
        for (const type of TABLES) {
            for (const { field, locale, text } of nowTexts(PROMISE_COPY[type])) {
                expect(seededTexts.get(type)?.has(`${field}|${locale}|${text}`), `${type} ${field} ${locale}: ${text}`).toBe(true);
            }
        }
    });

    it("reads every retired section back as today's seed, in every store, page template and default", () => {
        const agedTypes = new Set<string>();
        for (const { label, section } of SEEDED) {
            const count = { n: 0 };
            const old = agedSection(section, count);
            if (count.n === 0) continue;
            agedTypes.add(section.type);
            expect(asTodays(old, section), `${label} · ${section.type}`).toBe(stable(section.base));
        }
        // Every table is exercised by something a store is seeded with.
        expect([...agedTypes].sort()).toEqual([...TABLES].sort());
    });

    it("the template upgrade planner does not list a store still holding the retired copy as edited", () => {
        let agedSections = 0;
        for (const { label, cfg } of STORES) {
            const count = { n: 0 };
            const old = structuredClone(cfg);
            for (const page of old.pages) page.sections = page.sections.map((s) => agedSection(s, count));
            agedSections += count.n;
            expect(planTemplateUpgrade(old)?.customised, label).toEqual(planTemplateUpgrade(cfg)?.customised);
        }
        expect(agedSections).toBeGreaterThan(300);
    });

    it("a store seeded before 16 Nov 2026 holds the Arabic seeds in Arabic-Indic digits: it reads as today's seed, and the planner does not list it as edited", () => {
        let withDigits = 0;
        for (const { label, cfg } of STORES) {
            const old = structuredClone(cfg);
            for (const page of old.pages) {
                page.sections = page.sections.map((section) => {
                    const count = { n: 0 };
                    const aged = agedSection(section, count, TABLES_BEFORE_LATIN_DIGITS);
                    if (count.n === 0) return section;
                    if (/[\u0660-\u0669]/.test(JSON.stringify(aged.base))) withDigits++;
                    expect(asTodays(aged, section), `${label} · ${section.type}`).toBe(stable(section.base));
                    return aged;
                });
            }
            expect(planTemplateUpgrade(old)?.customised, label).toEqual(planTemplateUpgrade(cfg)?.customised);
        }
        expect(withDigits).toBeGreaterThan(100);
    });
});
