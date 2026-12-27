// What the t7 templates (clothes) share: a trade pack that says only what a
// shop on its first day keeps, under each look's own titles.

import type { I18nString } from "@scheniders/shared";
import { fashionPack } from "../content-packs/fashion";
import { generalPack } from "../content-packs/general";
import { kidsPack } from "../content-packs/kids";
import { packShelves, type Shelves } from "../content-packs/shelves";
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
    /** The categories a clothes shop opens with here. */
    shelves: Shelves;
    /** It dresses children: a shop on the kids' pack opens with them too. */
    kids?: true;
}

/** A shop of clothes, or of no trade in particular. */
const CLOTHES = [fashionPack.id, generalPack.id];

export const clothesWords = (words: ClothesWords) => {
    const own = shopWords(words);
    return (pack: ContentPack): ContentPack => {
        const plain = plainPack(pack);
        const kids = pack.id === kidsPack.id;
        const clothes = CLOTHES.includes(pack.id);
        return {
            ...own(plain),
            trust: plain.trust,
            hero: { ...plain.hero, cta_label_i18n: words.see },
            // The kids' pack answers for toys and for a filter by age that is not here.
            faq: clothes || kids ? [words.first, ...fashionPack.faq.slice(1)] : plain.faq,
            ...(clothes || (kids && words.kids) ? packShelves(words.shelves) : {}),
        };
    };
};
