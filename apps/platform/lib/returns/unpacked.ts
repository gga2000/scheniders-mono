import type { OrderItem } from "@/types/order";
import type { ReturnDestination, ReturnItemDestination } from "@/lib/returns/process-return";

/** A parcel the desk has just taken in, and where each piece was sent. */
export interface UnpackedParcel {
    orderId: string;
    orderNumber: string;
    items: readonly Pick<OrderItem, "product_id" | "variant_id" | "image_url">[];
    destinations: readonly ReturnItemDestination[];
}

export interface UnpackedPiece {
    dest: ReturnDestination;
    image?: string;
}

export type PieceTotals = Record<ReturnDestination, number>;

/** The places in the order the pieces are sorted. */
export const PLACES: readonly ReturnDestination[] = ["restock", "open_box", "write_off"];

/** Every piece that was in the parcels, first the shelf's, then open box, then the damaged. One that never came back was not in there. */
export function unpackedPieces(parcels: readonly UnpackedParcel[]): UnpackedPiece[] {
    const all = parcels.flatMap(({ items, destinations }) =>
        destinations.filter((d) => !d.missing).flatMap((d) => {
            const line = items.find((i) => i.product_id === d.product_id && (i.variant_id ?? undefined) === d.variant_id);
            return Array.from({ length: d.quantity }, () => ({ dest: d.dest, image: line?.image_url }));
        }),
    );
    return PLACES.flatMap((place) => all.filter((piece) => piece.dest === place));
}

export function countPlaces(pieces: readonly UnpackedPiece[]): PieceTotals {
    const totals: PieceTotals = { restock: 0, open_box: 0, write_off: 0 };
    for (const { dest } of pieces) totals[dest] += 1;
    return totals;
}

/**
 * The pieces that are drawn when there are more than fit: at most `most`, and
 * at least one for every place that got any, so no number moves by itself.
 */
export function drawnPieces(pieces: readonly UnpackedPiece[], most: number): UnpackedPiece[] {
    if (pieces.length <= most) return [...pieces];
    const totals = countPlaces(pieces);
    const room = PLACES.filter((place) => totals[place] > 0);
    const shown: PieceTotals = { restock: 0, open_box: 0, write_off: 0 };
    for (let left = most, i = 0; left > 0; i += 1) {
        const place = room[i % room.length];
        if (shown[place] >= totals[place]) continue;
        shown[place] += 1;
        left -= 1;
    }
    return PLACES.flatMap((place) => pieces.filter((piece) => piece.dest === place).slice(0, shown[place]));
}
