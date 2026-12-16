// =============================================
// BIG ORDER (many-item board, idea 4)
//
// An order of many pieces takes longer to pack, costs more to send back and
// is worth a call before it ships. From BIG_ORDER_PIECES pieces the card
// carries a «طلب كبير» mark and the Orders page offers a chip that lists only
// those orders. Display only: nothing is stored.
// =============================================

import { totalPieces } from "@/lib/orders/fold-lines";

/** From this many pieces an order counts as big. */
export const BIG_ORDER_PIECES = 5;

export function isBigOrder(order: { items?: readonly { quantity: number }[] | null }): boolean {
    return totalPieces(order.items ?? []) >= BIG_ORDER_PIECES;
}
