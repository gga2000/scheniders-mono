/**
 * The people, places and products in the moving examples. They are drawn
 * on the page and are never records: no query, count or export can meet
 * them. Names come from `ex.person.N`, `ex.city.N`, `ex.area.N` and
 * `ex.photo.<photo>`; photos are cut from Fermi's own film
 * (public/onboarding/products/).
 */

export type ExamplePhoto = "perfume" | "fabric" | "clothes" | "gift";

export const examplePhotoUrl = (photo: ExamplePhoto): string => `/onboarding/products/${photo}.webp`;

export interface ExampleOrder {
    /** A well-formed id no order has: the real card's reads find nothing for it. */
    uuid: string;
    /** The number people read out. */
    id: string;
    /** 1 to 6: which person, city and area. */
    n: 1 | 2 | 3 | 4 | 5 | 6;
    photo: ExamplePhoto;
    quantity: number;
    unitPrice: number;
    status: "new" | "confirmed" | "in_transit" | "delivered";
    source: "storefront" | "whatsapp" | "meta" | "tiktok";
    /** How long ago it came in. */
    minutesAgo: number;
}

export const EXAMPLE_ORDERS: readonly ExampleOrder[] = [
    { uuid: "e0000000-0000-4000-8000-000000001045", id: "1045", n: 1, photo: "perfume", quantity: 1, unitPrice: 29_750, status: "new", source: "storefront", minutesAgo: 4 },
    { uuid: "e0000000-0000-4000-8000-000000001044", id: "1044", n: 2, photo: "clothes", quantity: 1, unitPrice: 25_000, status: "new", source: "whatsapp", minutesAgo: 26 },
    { uuid: "e0000000-0000-4000-8000-000000001043", id: "1043", n: 3, photo: "gift", quantity: 2, unitPrice: 15_000, status: "in_transit", source: "meta", minutesAgo: 190 },
    { uuid: "e0000000-0000-4000-8000-000000001042", id: "1042", n: 4, photo: "fabric", quantity: 1, unitPrice: 18_000, status: "in_transit", source: "tiktok", minutesAgo: 310 },
    { uuid: "e0000000-0000-4000-8000-000000001041", id: "1041", n: 5, photo: "perfume", quantity: 1, unitPrice: 29_750, status: "delivered", source: "storefront", minutesAgo: 1_560 },
    { uuid: "e0000000-0000-4000-8000-000000001040", id: "1040", n: 6, photo: "clothes", quantity: 2, unitPrice: 25_000, status: "delivered", source: "whatsapp", minutesAgo: 1_800 },
];
