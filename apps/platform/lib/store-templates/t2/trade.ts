// The words of a trade that has no content pack of its own (gaming, home
// appliances, car accessories, tools). A shop on the pack a template was
// written over gets that trade's words, sections and facts; a shop that sells
// something else keeps its own pack as it is.

import type { I18nString } from "@scheniders/shared";
import type { ContentPack, PackAttribute, PackPillar } from "../content-packs/types";

export const t = (ar: string, en: string): I18nString => ({ ar, en });

type TradeCategory = [slug: string, ar: string, en: string, ku?: string];
/** At least five: two lead the shop, three follow. */
type TradeCategories = [TradeCategory, TradeCategory, TradeCategory, TradeCategory, TradeCategory, ...TradeCategory[]];

export interface TradeWords {
    /** The packs these words may replace. */
    over: string[];
    headline: I18nString;
    sub: I18nString;
    cta: I18nString;
    story: I18nString;
    tagline: I18nString;
    pillar: PackPillar;
    /** The trade's own first promise label; the platform's two follow it. */
    promise: I18nString;
    question: { q_i18n: I18nString; a_i18n: I18nString };
    categories: TradeCategories;
    attributes: PackAttribute[];
}

/** A number with its unit, comparable between two products. */
export const num = (key: string, ar: string, en: string, unitAr: string, unitEn: string, max: number, order: number): PackAttribute => ({
    key,
    name_i18n: t(ar, en),
    kind: "range",
    range_min: 0,
    range_max: max,
    unit_i18n: t(unitAr, unitEn),
    is_filterable: true,
    is_comparable: true,
    display_order: order,
});

export const text = (key: string, ar: string, en: string, order: number): PackAttribute => ({
    key,
    name_i18n: t(ar, en),
    kind: "text",
    is_comparable: true,
    display_order: order,
});

/** A trade's categories, in every place a pack names them. */
export function tradeCategories(categories: TradeCategories): Pick<ContentPack, "categories" | "spotlights" | "collections"> {
    const name = ([, ar, en, ku]: TradeCategory): I18nString => ({ ar, en, ...(ku ? { ku } : {}) });
    const category = (c: TradeCategory) => ({ slug: c[0], name_i18n: name(c) });
    const collection = (c: TradeCategory) => ({
        slug: c[0],
        title_i18n: name(c),
        sub_i18n: t("شوف الموجود", "See what we have"),
        cta_label_i18n: t("شوفهم", "See them"),
    });
    const [first, second, third, fourth, fifth] = categories;
    return {
        categories: categories.map(category),
        spotlights: [category(first), category(second)],
        collections: [collection(third), collection(fourth), collection(fifth)],
    };
}

export function tradePack(w: TradeWords): (pack: ContentPack) => ContentPack {
    return (pack) => {
        if (!w.over.includes(pack.id)) return pack;
        return {
            ...pack,
            hero: { headline_i18n: w.headline, sub_i18n: w.sub, cta_label_i18n: w.cta },
            story: { title_i18n: t("منو احنا؟", "Who we are"), body_i18n: w.story },
            about: { title_i18n: w.tagline, body_i18n: w.story },
            pillars: [w.pillar, pack.pillars[1], pack.pillars[2]],
            trust: [w.promise, t("الدفع عند الاستلام", "Cash on delivery"), t("توصيل لكل المحافظات", "Delivery to every governorate"), t("راسلنا على واتساب", "Message us on WhatsApp")],
            faq: [w.question, ...pack.faq.slice(-1)],
            tagline_i18n: w.tagline,
            ...tradeCategories(w.categories),
            attributes: w.attributes,
        };
    };
}
