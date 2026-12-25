// What the t7 templates (clothes) share: a trade pack that says only what a
// shop on its first day keeps, under each look's own titles.

import type { I18nString } from "@scheniders/shared";
import type { ContentPack } from "../content-packs/types";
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
}

export const clothesWords = (words: ClothesWords) => {
    const own = shopWords(words);
    return (pack: ContentPack): ContentPack => {
        const plain = plainPack(pack);
        return { ...own(plain), trust: plain.trust, hero: { ...plain.hero, cta_label_i18n: words.see } };
    };
};
