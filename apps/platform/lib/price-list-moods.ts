import type { PriceListLook } from "@scheniders/shared";

export type PriceListMood = "heritage" | "refined" | "warm" | "bold";

/** The looks by what they feel like, in the order the shop sees them. */
export const PRICE_LIST_MOODS: ReadonlyArray<{ mood: PriceListMood; looks: readonly PriceListLook[] }> = [
    { mood: "heritage", looks: ["shanasheel", "kashi", "sadu", "nights"] },
    { mood: "refined", looks: ["menu", "velvet", "magazine", "gallery"] },
    { mood: "warm", looks: ["bow", "sufra", "daftar", "stamps"] },
    { mood: "bold", looks: ["poster", "hills", "led", "brand"] },
];
