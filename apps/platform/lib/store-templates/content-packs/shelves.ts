// A shop's starter shelves, written once: the categories it opens with, the
// two its home page leads with and the three collections after them.

import type { ContentPack } from "./types";

export type Shelf = [slug: string, ar: string, en: string];
/** At least five: two lead the shop, three follow. */
export type Shelves = [Shelf, Shelf, Shelf, Shelf, Shelf, ...Shelf[]];

export function packShelves(shelves: Shelves): Pick<ContentPack, "categories" | "spotlights" | "collections"> {
    const category = ([slug, ar, en]: Shelf) => ({ slug, name_i18n: { ar, en } });
    const collection = ([slug, ar, en]: Shelf) => ({
        slug,
        title_i18n: { ar, en },
        sub_i18n: { ar: "شوف الموجود", en: "See what we have" },
        cta_label_i18n: { ar: "شوفهم", en: "See them" },
    });
    const [first, second, third, fourth, fifth] = shelves;
    return {
        categories: shelves.map(category),
        spotlights: [category(first), category(second)],
        collections: [collection(third), collection(fourth), collection(fifth)],
    };
}
