// What the t7 templates (clothes) share: a trade pack that says only what a
// shop on its first day keeps, under each look's own titles.

import type { I18nString } from "@scheniders/shared";
import { fashionPack } from "../content-packs/fashion";
import { kidsPack } from "../content-packs/kids";
import type { ContentPack, PackFaqItem } from "../content-packs/types";
import { plainPack } from "../t1/shared";
import { shopWords } from "../t6/shared";

export interface ClothesWords {
    shelf: I18nString;
    shelfSub: I18nString;
    /** Over the other pieces under a product. */
    more: I18nString;
    tagline: I18nString;
    about: I18nString;
    /** On the shared hero, should the shop add one. */
    see: I18nString;
    /** What shoppers ask first here, answered with the look's own tool. */
    first: PackFaqItem;
}

/** The trades that sell clothes. The kids' one also sells toys: its own
 *  questions are about those, and about a filter by age that is not here. */
const CLOTHES = [fashionPack.id, kidsPack.id];

export const clothesWords = (words: ClothesWords) => {
    const own = shopWords(words);
    return (pack: ContentPack): ContentPack => {
        const plain = plainPack(pack);
        return {
            ...own(plain),
            trust: plain.trust,
            hero: { ...plain.hero, cta_label_i18n: words.see },
            faq: CLOTHES.includes(pack.id) ? [words.first, ...fashionPack.faq.slice(1)] : plain.faq,
        };
    };
};
