// The words of a trade that has no content pack of its own (gaming, home
// appliances, car accessories, tools). A shop on the pack a template was
// written over gets that trade's words, sections and facts; a shop that sells
// something else keeps its own pack as it is.

import type { I18nString } from "@scheniders/shared";
import { packShelves, type Shelves } from "../content-packs/shelves";
import type { ContentPack, PackAttribute, PackPillar } from "../content-packs/types";
import { t } from "./details";

export interface TradeWords {
    /** The packs these words may replace. */
    over: string[];
    headline: I18nString;
    sub: I18nString;
    cta: I18nString;
    story: I18nString;
    tagline: I18nString;
    pillar: PackPillar;
    /** The trade's own first line, true in any shop of the trade: a shop that changed to the look has not written its sizes yet. */
    promise: I18nString;
    question: { q_i18n: I18nString; a_i18n: I18nString };
    categories: Shelves;
    attributes: PackAttribute[];
}

export function tradePack(w: TradeWords): (pack: ContentPack) => ContentPack {
    return (pack) => {
        if (!w.over.includes(pack.id)) return pack;
        return {
            ...pack,
            hero: { headline_i18n: w.headline, sub_i18n: w.sub, cta_label_i18n: w.cta },
            story: { title_i18n: t("منو احنا؟", "Who we are", "ئێمە کێین؟"), body_i18n: w.story },
            about: { title_i18n: w.tagline, body_i18n: w.story },
            pillars: [w.pillar, pack.pillars[1], pack.pillars[2]],
            trust: [
                w.promise,
                t("الدفع عند الاستلام", "Cash on delivery", "پارەدان لە کاتی وەرگرتن"),
                t("توصيل لكل المحافظات", "Delivery to every governorate", "گەیاندن بۆ هەموو پارێزگاکان"),
                t("راسلنا على واتساب", "Message us on WhatsApp", "لە واتسئاپ نامەمان بۆ بنێرە"),
            ],
            faq: [w.question, ...pack.faq.slice(-1)],
            tagline_i18n: w.tagline,
            ...packShelves(w.categories),
            attributes: w.attributes,
        };
    };
}
