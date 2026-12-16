import type { OrderItem } from "@/types/order";

/**
 * Many-item board, idea 7: the same product in the same size added twice
 * joins the line already there («×2») instead of making a second line that
 * the card, the label and the packer read as two different products.
 *
 * Only plain lines join: a line that carries something of its own (a note, a
 * gift wrap, a box of pieces, an offer mark, a mark that it came after the
 * order) stays a line of its own, and so does a different price or an open
 * box next to a new one.
 */
type JoinableLine = Pick<OrderItem, "product_id" | "variant_id" | "price" | "quantity" | "is_open_box" | "box_pieces" | "gift_wrap" | "offer" | "added_after_order" | "note">;

function plain(line: JoinableLine): boolean {
    return !line.note?.trim()
        && !line.gift_wrap
        && !(Array.isArray(line.box_pieces) && line.box_pieces.length > 0)
        && !line.offer
        && !line.added_after_order;
}

/** True when `added` would join `line` rather than become a line of its own. */
export function sameLine(line: JoinableLine, added: JoinableLine): boolean {
    if (!line.product_id || line.product_id !== added.product_id) return false;
    if ((line.variant_id ?? null) !== (added.variant_id ?? null)) return false;
    if (Number(line.price) !== Number(added.price)) return false;
    if (Boolean(line.is_open_box) !== Boolean(added.is_open_box)) return false;
    return plain(line) && plain(added);
}

/**
 * The lines with `added` in them: joined to the first matching line (its
 * quantity grows, it keeps its place), or appended. `joinedAt` is the joined
 * line's index, null when a new line was added. Pure.
 */
export function addOrJoinLine<T extends JoinableLine>(lines: readonly T[], added: T): { lines: T[]; joinedAt: number | null } {
    const at = lines.findIndex((line) => sameLine(line, added));
    if (at < 0) return { lines: [...lines, added], joinedAt: null };
    return {
        lines: lines.map((line, i) => (i === at ? { ...line, quantity: line.quantity + added.quantity } : line)),
        joinedAt: at,
    };
}
