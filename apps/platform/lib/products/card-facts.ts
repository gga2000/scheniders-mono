/** The facts a merchant can show or hide on the product card, in the order the menu lists them. */
export const CARD_FACTS = ["margin", "category", "stock", "reserved", "sold", "revenue"] as const;

export type CardFact = (typeof CARD_FACTS)[number];
