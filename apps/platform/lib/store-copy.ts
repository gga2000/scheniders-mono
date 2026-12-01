// =====================================================================
// AI store copy — the merchant's own voice over a niche's content pack
// =====================================================================
// A content pack gives every store in a niche the same good-but-generic
// words. This turns "I roast coffee in Karrada and grind to order" into
// copy that sounds like THAT store, in Iraqi dialect, at onboarding.
//
// The line this deliberately does not cross: it writes VOICE, never FACTS
// OR PROMISES. Policies, the delivery promise, the product-page policy
// accordion, the taxonomy and the testimonials all stay with the pack —
// they are commitments a merchant has to keep or claims that must be true.
// `containsFabricatedClaim` is the enforcement, not just the intent: any
// generated line carrying a number attached to money, time or a percentage
// is rejected outright rather than seeded into a store as a promise
// nobody made.
// =====================================================================

import { z } from "zod";
import type { ContentPack } from "./store-templates/content-packs/types";

/**
 * The longest each kind of field may be, in characters: about twice what the
 * prompt asks for, so a good reply is never thrown away for a few words, and
 * small enough that one reply cannot run to pages (audit round 4, N-01).
 * The longest valid reply is 7,660 characters in each language.
 */
export const STORE_COPY_MAX_CHARS = {
    /** 1–4 words: the button, a trust badge, the eyebrow over the bestsellers. */
    label: 60,
    /** The hero headline and the short titles. */
    title: 100,
    /** One sentence: a sub line, the founder's rule, a pillar, an FAQ question, the tagline. */
    sentence: 300,
    /** One or two sentences: the home page's about, an FAQ answer. */
    paragraph: 600,
    /** Two to four sentences: the about page's story. */
    story: 1_200,
} as const;

type CopyLength = keyof typeof STORE_COPY_MAX_CHARS;

/**
 * The model's reply is an external boundary, so the shape is a Zod schema
 * and the types are inferred from it. Every string must carry text (an
 * empty line would seed a blank heading into a live store) and fit its
 * length.
 */
const textSchema = (length: CopyLength) =>
    z.string().max(STORE_COPY_MAX_CHARS[length]).refine((v) => v.trim() !== "", "empty");
const copyI18nSchema = (length: CopyLength) => z.object({ ar: textSchema(length), en: textSchema(length) });

export const storeCopySchema = z.object({
    hero: z.object({ headline: copyI18nSchema("title"), sub: copyI18nSchema("sentence"), cta: copyI18nSchema("label") }),
    story: z.object({ title: copyI18nSchema("title"), body: copyI18nSchema("story") }),
    about: z.object({ title: copyI18nSchema("title"), body: copyI18nSchema("paragraph") }),
    founder: z.object({ quote: copyI18nSchema("sentence") }),
    pillars: z.array(z.object({ title: copyI18nSchema("title"), body: copyI18nSchema("sentence") })).length(3),
    trust: z.array(copyI18nSchema("label")).length(4),
    faq: z.array(z.object({ q: copyI18nSchema("sentence"), a: copyI18nSchema("paragraph") })).length(3),
    bestsellers: z.object({ eyebrow: copyI18nSchema("label"), heading: copyI18nSchema("title"), sub: copyI18nSchema("sentence") }),
    tagline: copyI18nSchema("sentence"),
});

export type CopyI18n = z.infer<ReturnType<typeof copyI18nSchema>>;
export type StoreCopy = z.infer<typeof storeCopySchema>;

export interface StoreCopyInput {
    /** The merchant's business name, as typed in the wizard. */
    businessName: string;
    /** Free text: what they sell, who for, anything that makes them them. */
    sells: string;
    /** Niche pack id, so the model knows the shape of the trade. */
    packId: string;
}

/* ── Output schema ─────────────────────────────────────────────────── */

/*
 * The Messages API's structured outputs refuse `maxLength`, and array sizes
 * other than a `minItems` of 0 or 1, with a 400. So the schema sent says each
 * length and count in a `description`, the way the SDK helpers move such
 * limits, and storeCopySchema holds the reply to them (here and again in the
 * browser).
 */

const i18nSchema = (length: CopyLength) => {
    const max = STORE_COPY_MAX_CHARS[length];
    const text = { type: "string", description: `At most ${max} characters.` } as const;
    return {
        type: "object",
        description: `The same line in both languages, each at most ${max} characters.`,
        properties: { ar: text, en: text },
        required: ["ar", "en"],
        additionalProperties: false,
    } as const;
};

const pair = (fields: Record<string, CopyLength>) =>
    ({
        type: "object",
        properties: Object.fromEntries(Object.entries(fields).map(([key, length]) => [key, i18nSchema(length)])),
        required: Object.keys(fields),
        additionalProperties: false,
    }) as const;

const exactly = <T>(count: number, items: T) => ({ type: "array", description: `Exactly ${count} items.`, minItems: 1, items }) as const;

export const STORE_COPY_SCHEMA = {
    type: "object",
    properties: {
        hero: pair({ headline: "title", sub: "sentence", cta: "label" }),
        story: pair({ title: "title", body: "story" }),
        about: pair({ title: "title", body: "paragraph" }),
        founder: pair({ quote: "sentence" }),
        pillars: exactly(3, pair({ title: "title", body: "sentence" })),
        trust: exactly(4, i18nSchema("label")),
        faq: exactly(3, pair({ q: "sentence", a: "paragraph" })),
        bestsellers: pair({ eyebrow: "label", heading: "title", sub: "sentence" }),
        tagline: i18nSchema("sentence"),
    },
    required: ["hero", "story", "about", "founder", "pillars", "trust", "faq", "bestsellers", "tagline"],
    additionalProperties: false,
} as const;

/* ── Prompt ────────────────────────────────────────────────────────── */

export function buildStoreCopyMessages(input: StoreCopyInput): Array<{ role: "user"; content: string }> {
    const lines = [
        "You are writing the copy for a new online store in Iraq. It sells cash on delivery — the courier collects the money at the door.",
        "",
        `Store name: ${input.businessName}`,
        `Trade: ${input.packId}`,
        `In the merchant's own words: ${input.sells}`,
        "",
        "Write every field twice: `ar` in IRAQI DIALECT (not Modern Standard Arabic — write the way a Baghdadi shopkeeper talks to a customer), and `en` in plain, warm English. The Arabic is the one customers will read, so it carries the personality; the English is a faithful, natural equivalent, not a literal translation.",
        "",
        "What each field is:",
        "- hero: the first thing on the home page. headline is short (2–5 words), sub is one sentence, cta is 1–3 words on a button.",
        "- story: the 'who we are' on the about page. title short; body 2–4 sentences.",
        "- about: the shorter version on the home page. body 1–2 sentences.",
        "- founder: one sentence in the owner's own voice, a rule they hold themselves to.",
        "- pillars: exactly 3 reasons to buy here. title 2–4 words, body one sentence each. Make them specific to this trade, not interchangeable.",
        "- trust: exactly 4 very short labels for a badge row (2–4 words each).",
        "- faq: exactly 3 questions a real customer would ask about THIS trade, with useful answers.",
        "- bestsellers: the heading over the best-selling products grid — eyebrow (1–3 words), heading, one-sentence sub.",
        "- tagline: one line for the footer.",
        "Keep every field inside the length its description gives.",
        "",
        "Hard rules — breaking any of these makes the copy unusable:",
        "1. Invent NO facts. No delivery times, no prices, no discounts, no percentages, no years in business, no number of customers, no awards, no city names unless the merchant gave one, no brand names they did not mention.",
        "2. Promise NO service. No delivery time or speed (not even 'fast' or 'same day'), no reply speed (not even 'we answer fast'), no checking or trying the order at the door before paying, no return or exchange window, no free delivery, no warranty, no guarantees. The merchant sets those in their settings, and the store says them from there, only once they are set.",
        "3. Write NO customer testimonials or quotes from anyone but the owner.",
        "4. Never write a digit next to money, a time period, or a percent sign. Talk about value in words without a number, and never about speed.",
        "5. Say only what follows from what the merchant told you. If they gave you little, write warmly and generally rather than filling the gap with invention.",
        "",
        "Cash on delivery, and delivery to every governorate, are true for every store on this platform — you may lean on those. Nothing else about delivery, payment or returns is.",
    ];
    return [{ role: "user", content: lines.join("\n") }];
}

/* ── Parsing + the fabrication guard ───────────────────────────────── */

/**
 * A number attached to money, time or a percentage is a promise, and the
 * model was told never to write one. Catching it here means a hallucinated
 * "توصيل خلال ٢٤ ساعة" can never be seeded into a store as if the merchant
 * had said it.
 *
 * Iraqi copy writes numbers in Arabic-Indic digits (٢٤) as often as in
 * Latin ones (24), and the percent sign as ٪ as often as %. `\d` matches
 * only 0-9 even with the `u` flag, so the guard spells out all three digit
 * sets: Latin, Arabic-Indic and Eastern Arabic-Indic (Persian).
 */
const DIGIT = "[0-9\\u0660-\\u0669\\u06F0-\\u06F9]";
const NUMBER = `${DIGIT}[${DIGIT.slice(1, -1)},.\\u066B\\u066C]*`;
const PERCENT = "[%\\u066A]";
const MONEY = "(?:د\\.?ع|دينار|IQD|USD|\\$)";
const AR_TIME = "(?:ساعة|ساعات|يوم|أيام|دقيقة|دقائق|شهر|أشهر|سنة|سنوات|أسبوع|أسابيع)";
const FABRICATED = [
    new RegExp(`${DIGIT}\\s*${PERCENT}`, "u"),
    new RegExp(`${PERCENT}\\s*${DIGIT}`, "u"),
    new RegExp(`${NUMBER}\\s*${MONEY}`, "iu"),
    new RegExp(`${MONEY}\\s*${DIGIT}`, "iu"),
    // Arabic units take no `\b`: JS word boundaries are ASCII-only, so a
    // trailing `\b` after an Arabic letter can never match.
    new RegExp(`${DIGIT}+\\s*${AR_TIME}`, "u"),
    new RegExp(`${DIGIT}+\\s*(?:hour|day|minute|month|year|week)s?\\b`, "iu"),
];

export function containsFabricatedClaim(value: unknown): boolean {
    if (typeof value === "string") return FABRICATED.some((re) => re.test(value));
    if (Array.isArray(value)) return value.some(containsFabricatedClaim);
    if (value && typeof value === "object") return Object.values(value).some(containsFabricatedClaim);
    return false;
}

/**
 * Validate the model's JSON into `StoreCopy`, or null. Null covers a
 * malformed shape AND a response that broke the no-invented-claims rule —
 * the caller reports that as a failure rather than seeding it.
 */
export function parseStoreCopy(text: string | null | undefined): StoreCopy | null {
    if (!text) return null;
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        // Not JSON is one of the two refusals this function exists to make.
        return null;
    }
    const parsed = storeCopySchema.safeParse(raw);
    if (!parsed.success) return null;
    if (containsFabricatedClaim(parsed.data)) return null;
    return parsed.data;
}

/* ── Application ───────────────────────────────────────────────────── */

/**
 * The pack with the merchant's own voice over it. Everything the AI is not
 * allowed to touch — policies, the delivery promise, the product-page
 * policy accordion, categories, attributes, testimonials, the tile copy
 * that must match seeded category slugs — comes through unchanged.
 */
export function applyStoreCopy(pack: ContentPack, copy: StoreCopy): ContentPack {
    const [p1, p2, p3] = copy.pillars.map((p) => ({ title_i18n: p.title, body_i18n: p.body }));
    const [t1, t2, t3, t4] = copy.trust;
    return {
        ...pack,
        hero: { headline_i18n: copy.hero.headline, sub_i18n: copy.hero.sub, cta_label_i18n: copy.hero.cta },
        story: { title_i18n: copy.story.title, body_i18n: copy.story.body },
        about: { title_i18n: copy.about.title, body_i18n: copy.about.body },
        founder: { quote_i18n: copy.founder.quote, role_i18n: pack.founder.role_i18n },
        pillars: [p1, p2, p3],
        // The about page's second pillar set follows the same voice.
        pillars_about: [p1, p2, p3],
        trust: [t1, t2, t3, t4],
        trust_bottom: [t1, t2, t3, t4],
        faq: copy.faq.map((f) => ({ q_i18n: f.q, a_i18n: f.a })),
        bestsellers: {
            eyebrow_i18n: copy.bestsellers.eyebrow,
            heading_i18n: copy.bestsellers.heading,
            sub_i18n: copy.bestsellers.sub,
        },
        bestsellers_pdp: pack.bestsellers_pdp ?? {
            eyebrow_i18n: copy.bestsellers.eyebrow,
            heading_i18n: copy.bestsellers.heading,
            sub_i18n: copy.bestsellers.sub,
        },
        tagline_i18n: copy.tagline,
    };
}
