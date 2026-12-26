// =====================================================================
// Box fill — a box of N pieces the shopper builds piece by piece
// =====================================================================
// A sweets shop sells «علبة 9 قطع» at one price: the shopper taps pieces
// into the slots, taps a filled slot to take it out, or asks the store to
// "finish it" with a mix. A box is a product with `box_slots` set; the
// pieces are the products of the box's own piece category.
//
// Pure. The box builder fills with it, the cart names a box line with it,
// and the checkout server checks a box line with `checkBoxLine` before the
// order is saved: the price is always the box product's own, the piece
// count must equal the slots, and every piece must be a live product of
// that category that is not sold out today.
// =====================================================================

import { GIFT_WRAP_LINE_KEY } from "./kids";

/** Slots in order; null = empty. Holds piece product ids. */
export type BoxSlots = ReadonlyArray<string | null>;

export const MAX_BOX_SLOTS = 60;

export function emptyBox(slots: number): Array<string | null> {
  const n = Math.max(0, Math.min(MAX_BOX_SLOTS, Math.floor(slots)));
  return Array.from({ length: n }, () => null);
}

export function filledCount(box: BoxSlots): number {
  return box.filter((s) => s !== null).length;
}

export function isBoxFull(box: BoxSlots): boolean {
  return box.length > 0 && filledCount(box) === box.length;
}

/** The piece goes into the first empty slot; a full box is returned as is. */
export function dropPiece(box: BoxSlots, pieceId: string): Array<string | null> {
  const at = box.indexOf(null);
  const next = [...box];
  if (at >= 0) next[at] = pieceId;
  return next;
}

/** Empties one slot; the others stay where they are. */
export function removeAt(box: BoxSlots, index: number): Array<string | null> {
  const next = [...box];
  if (index >= 0 && index < next.length) next[index] = null;
  return next;
}

/**
 * Fills every empty slot with a mix of `pieces`: each time the piece the box
 * holds fewest of, ties broken by the store's own order, so the mix is even
 * and the same every time.
 */
export function finishBox(box: BoxSlots, pieces: readonly string[]): Array<string | null> {
  const next = [...box];
  if (pieces.length === 0) return next;
  const count = new Map<string, number>(pieces.map((p) => [p, 0]));
  for (const s of next) if (s !== null && count.has(s)) count.set(s, (count.get(s) ?? 0) + 1);
  for (let i = 0; i < next.length; i++) {
    if (next[i] !== null) continue;
    let pick = pieces[0] ?? "";
    for (const p of pieces) if ((count.get(p) ?? 0) < (count.get(pick) ?? 0)) pick = p;
    next[i] = pick;
    count.set(pick, (count.get(pick) ?? 0) + 1);
  }
  return next;
}

/** The pieces of a box, sorted, so two boxes with the same contents are one cart line. */
export function boxContents(box: BoxSlots): string[] {
  return box.filter((s): s is string => s !== null).sort();
}

/** The cart's key for a box line: the box and its exact contents. */
export function boxLineKey(boxProductId: string, pieces: readonly string[]): string {
  return `box:${boxProductId}:${[...pieces].sort().join(",")}`;
}

/** What sets two lines of one product and size apart: a box's contents, or the gift wrap. None for a plain line. */
export function cartLineKey(line: { product_id: string; box_pieces?: readonly string[]; gift_wrap?: boolean }): string | undefined {
  if (line.box_pieces) return boxLineKey(line.product_id, line.box_pieces);
  return line.gift_wrap === true ? GIFT_WRAP_LINE_KEY : undefined;
}

/** «3 بقلاوة، 2 معمول» — the contents counted, in first-seen order. */
export function boxSummary(pieces: ReadonlyArray<{ product_id: string; name: string }>, separator = "، "): string {
  const counts = new Map<string, { name: string; n: number }>();
  for (const p of pieces) {
    const c = counts.get(p.product_id);
    if (c) c.n += 1;
    else counts.set(p.product_id, { name: p.name, n: 1 });
  }
  return [...counts.values()].map((c) => `${c.n} ${c.name}`).join(separator);
}

/** What the server knows about a box product and each piece product. */
export interface BoxProductRow {
  id: string;
  box_slots: number | null;
  box_category_id: string | null;
}
export interface BoxPieceRow {
  id: string;
  /** Every category the product is in: its primary one and its memberships. */
  category_ids: readonly string[];
  box_slots: number | null;
  /** Visible, active, not archived and not a supply item. */
  orderable: boolean;
  /** The merchant marked it sold out on the storefront. */
  sold_out: boolean;
}

export type BoxLineProblem = "not_a_box" | "wrong_count" | "piece_unavailable";

/**
 * The checkout server's check for one box line. Null when it can be saved.
 * A box needs exactly `box_slots` pieces, each a live product of the box's
 * own piece category that is not sold out and is not itself a box.
 */
export function checkBoxLine(
  box: BoxProductRow,
  pieceIds: readonly string[],
  pieces: ReadonlyMap<string, BoxPieceRow>,
): BoxLineProblem | null {
  if (!box.box_slots || box.box_slots < 1 || !box.box_category_id) return "not_a_box";
  if (pieceIds.length !== box.box_slots) return "wrong_count";
  for (const id of pieceIds) {
    const p = pieces.get(id);
    if (!p || !p.orderable || p.sold_out || p.box_slots !== null || !p.category_ids.includes(box.box_category_id)) {
      return "piece_unavailable";
    }
  }
  return null;
}
