// =====================================================================
// Merchant guide — the looks on the card right after the logo
// =====================================================================
// Three whole looks for what the shop sells (Ali, 25 Dec 2026: "the templates
// should be stable, maybe we suggest for him different templates and say we
// can customize it for him if he like a certain color or look"): the look
// recommended for its trade, then the ones drawn for its main trade, then
// for its other trades, then, while there are fewer than three, the looks
// made for any shop. Never one drawn for another trade. Within each, the
// wall's own order (/store/looks).
// =====================================================================

import { suitsShop, WALL_LOOKS, type WallLook } from "@/lib/look-shops/wall-looks";

export const LOOK_CARD_COUNT = 3;

/** `trades`: what the shop sells, its main trade first. */
export function lookCardLooks(trades: readonly string[], recommended: string | null): WallLook[] {
    const main = trades.slice(0, 1);
    const place = (look: WallLook): number | null =>
        look.id === recommended ? 0 : suitsShop(look, main) ? 1 : suitsShop(look, trades) ? 2 : look.group === "any" ? 3 : null;
    const ranked = WALL_LOOKS.flatMap((look) => {
        const rank = place(look);
        return rank === null ? [] : [{ look, rank }];
    });
    // A stable sort: the wall's order stays within each place.
    return ranked
        .sort((a, b) => a.rank - b.rank)
        .slice(0, LOOK_CARD_COUNT)
        .map(({ look }) => look);
}
