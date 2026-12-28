// A shop's starter shelves, written once: the categories it opens with, the
// two its home page leads with and the three collections after them.

import type { I18nString } from "@scheniders/shared";
import type { ContentPack } from "./types";

export type Shelf = [slug: string, ar: string, en: string, ku?: string];
/** At least five: two lead the shop, three follow. */
export type Shelves = [Shelf, Shelf, Shelf, Shelf, Shelf, ...Shelf[]];

export function packShelves(shelves: Shelves): Pick<ContentPack, "categories" | "spotlights" | "collections"> {
    const name = ([, ar, en, ku]: Shelf): I18nString => ({ ar, en, ...(ku ? { ku } : {}) });
    const category = (shelf: Shelf) => ({ slug: shelf[0], name_i18n: name(shelf) });
    const collection = (shelf: Shelf) => ({
        slug: shelf[0],
        title_i18n: name(shelf),
        sub_i18n: { ar: "شوف الموجود", en: "See what we have", ku: "ئەوەی هەمانە ببینە" },
        cta_label_i18n: { ar: "شوفهم", en: "See them", ku: "بیانبینە" },
    });
    const [first, second, third, fourth, fifth] = shelves;
    return {
        categories: shelves.map(category),
        spotlights: [category(first), category(second)],
        collections: [collection(third), collection(fourth), collection(fifth)],
    };
}
