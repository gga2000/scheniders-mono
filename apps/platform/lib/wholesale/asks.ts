import { draftOfAsk, emptyDraft, fitShelf, linesToSave, viewList, type ListDraft, type ListFor, type Missing } from "./list-draft";
import type { Ask, Carrier, Goods } from "./schemas";

/** Who takes a shop's list to it, until the merchant says otherwise: his driver in Baghdad, a garage elsewhere. */
export const usualCarrier = (city: string | null): Carrier => (city === "BGD" ? "driver" : "garage");

export interface AskedList {
    draft: ListDraft;
    lines: ReturnType<typeof linesToSave>;
    pieces: number;
    total: number;
    /** What the shelf cannot give. */
    missing: Missing[];
}

/** A list from a shop's link as it can go out today: the prices the shop saw, and no more pieces than there are. */
export function listOfAsk(ask: Ask, goods: Goods): AskedList {
    // Every price is written on the list itself, so neither the shop's level nor its own prices matter here.
    const on: ListFor = { goods: goods.items, settings: goods.settings, level: "small", specials: [], held: {} };
    const { draft, missing } = fitShelf(draftOfAsk(emptyDraft(usualCarrier(ask.shop.city)), ask), on, ask.lines);
    const view = viewList(draft, on);
    return { draft, lines: linesToSave(draft, view, on), pieces: view.pieces, total: view.total, missing };
}

export const askedTotal = (ask: Pick<Ask, "lines">): number => ask.lines.reduce((sum, l) => sum + l.qty * l.price, 0);
export const askedPieces = (ask: Pick<Ask, "lines">): number => ask.lines.reduce((sum, l) => sum + l.qty, 0);
