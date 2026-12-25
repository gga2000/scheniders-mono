import { mergeOrderItems } from "@/lib/merge-order-items";
import { labelReceiptNumber } from "@/lib/dispatch-label";
import { needsSerials, serialKey, serialsByLine, type OrderSerial } from "@/lib/serials/serials";
import type { Order, OrderItem } from "@/types/order";

/**
 * The packing station's rules, kept apart from the screen: what a parcel
 * needs before it is packed, and what a scanned code means while one is open.
 *
 * A parcel is opened by its label (barcode, QR or the typed receipt number).
 * Each product line is then confirmed by the product's own barcode, or, for a
 * product the shop gave no barcode, by tapping its photo. A code that is a
 * barcode but not one of the parcel's is a wrong product. A product the shop
 * tracks by serial number then takes one number per piece before it closes.
 * When that number is a Fermi sticker, the sticker also says which product the
 * piece is, and no other code may stand in for it: the buyer who scans it
 * would read that the shop never sold the piece.
 */

/** Product id (or `product:variant`) to its barcode, for the products that have one. */
export type BarcodeBook = ReadonlyMap<string, string>;

export function barcodeKey(productId: string, variantId?: string | null): string {
    return variantId ? `${productId}:${variantId}` : productId;
}

/** One line of the open parcel: what to put in, and how it is confirmed. */
export interface PackLine {
    key: string;
    name: string;
    variantName: string | null;
    imageUrl: string | null;
    quantity: number;
    openBox: boolean;
    giftWrap: boolean;
    /** The product's barcode; null means it is confirmed by tapping its photo. */
    barcode: string | null;
    productId: string | null;
    variantId: string | null;
    /** Every piece takes its serial number (lib/serials/serials.ts). */
    serials: boolean;
    /** That number is the code of the Fermi sticker on the piece. */
    sticker: boolean;
}

type LineItem = Pick<OrderItem, "name" | "quantity" | "product_id" | "variant_id" | "variant_name" | "image_url" | "is_open_box" | "gift_wrap" | "unit" | "unit_step">;

function barcodeOf(item: LineItem, book: BarcodeBook): string | null {
    if (!item.product_id) return null;
    const own = item.variant_id ? book.get(barcodeKey(item.product_id, item.variant_id)) : undefined;
    return (own ?? book.get(barcodeKey(item.product_id)))?.trim() || null;
}

/** The lines a packer confirms for this order, in the order they are written on it. */
export function packLines(
    order: Pick<Order, "items">,
    book: BarcodeBook,
    tracked: ReadonlySet<string> = new Set(),
    stickers: ReadonlySet<string> = new Set(),
): PackLine[] {
    return mergeOrderItems(order.items as LineItem[]).map((item, index) => ({
        key: `${index}:${item.product_id ?? item.name}:${item.variant_id ?? ""}`,
        name: item.name,
        variantName: item.variant_name?.trim() || null,
        imageUrl: item.image_url || null,
        quantity: typeof item.quantity === "number" && item.quantity >= 1 ? item.quantity : 1,
        openBox: item.is_open_box === true,
        giftWrap: item.gift_wrap === true,
        barcode: barcodeOf(item, book),
        productId: item.product_id ?? null,
        variantId: item.variant_id ?? null,
        serials: needsSerials(item, tracked),
        sticker: needsSerials(item, stickers),
    }));
}

/** The numbers taken so far, by line key. */
export type ParcelSerials = ReadonlyMap<string, readonly string[]>;

/** How many of this line's pieces still have no number. */
export function serialsLeft(line: PackLine, serials: ParcelSerials): number {
    return line.serials ? Math.max(0, line.quantity - (serials.get(line.key)?.length ?? 0)) : 0;
}

/** Numbers already written on the order (in the order window, or before an undo), put back on their lines. */
export function startSerials(lines: readonly PackLine[], rows: readonly OrderSerial[]): ParcelSerials {
    const asLines = lines.map((line) => ({ product_id: line.productId, variant_id: line.variantId, quantity: line.quantity }));
    const { byLine } = serialsByLine(asLines, rows);
    return new Map(lines.flatMap((line, index) => (line.serials ? [[line.key, byLine[index]] as const] : [])));
}

/**
 * The line a scanned number belongs to: the confirmed one still short of
 * numbers. Before anything is confirmed, a number is taken only when a single
 * tracked line waits and it has no barcode to scan first; otherwise the code
 * could be a wrong product's barcode, or either of two phones.
 */
export function serialTarget(lines: readonly PackLine[], confirmed: ReadonlySet<string>, serials: ParcelSerials): PackLine | null {
    const short = lines.filter((line) => serialsLeft(line, serials) > 0);
    const ready = short.find((line) => confirmed.has(line.key));
    if (ready) return ready;
    return short.length === 1 && short[0].barcode === null ? short[0] : null;
}

/** A sticker is made per product, not per size: it confirms its line unless the size still has to be checked. */
export function stickerConfirms(line: PackLine): boolean {
    return line.sticker && line.variantId === null;
}

/**
 * The line a sticker of this product goes on: the one still short of numbers.
 * "which" when two of them wait (two sizes, or a new and an open box) and none
 * is confirmed yet; null when the parcel has no piece of the product left to
 * take it.
 */
export function stickerTarget(lines: readonly PackLine[], confirmed: ReadonlySet<string>, serials: ParcelSerials, productId: string): PackLine | "which" | null {
    const short = lines.filter((line) => line.productId === productId && serialsLeft(line, serials) > 0);
    return short.find((line) => confirmed.has(line.key)) ?? (short.length > 1 ? "which" : (short[0] ?? null));
}

/** Whether this number is already on a piece of the open parcel. */
export function serialTaken(serial: string, serials: ParcelSerials): boolean {
    const key = serialKey(serial);
    return [...serials.values()].some((list) => list.some((s) => serialKey(s) === key));
}

/** What to write per product and size: two lines of one product are one list. */
export function serialWrites(lines: readonly PackLine[], serials: ParcelSerials): { productId: string; variantId: string | null; serials: string[] }[] {
    const out = new Map<string, { productId: string; variantId: string | null; serials: string[] }>();
    for (const line of lines) {
        if (!line.serials || !line.productId) continue;
        const key = barcodeKey(line.productId, line.variantId);
        const entry = out.get(key) ?? { productId: line.productId, variantId: line.variantId, serials: [] };
        entry.serials.push(...(serials.get(line.key) ?? []));
        out.set(key, entry);
    }
    return [...out.values()];
}

/** How a finished parcel was confirmed: every line by a scan (its barcode or sticker), or at least one by its photo. */
export function packVerifiedBy(lines: readonly PackLine[], tapped: ReadonlySet<string>): "barcode" | "photo" {
    return lines.every((line) => (line.barcode !== null || stickerConfirms(line)) && !tapped.has(line.key)) ? "barcode" : "photo";
}

type RefOrder = Pick<Order, "id" | "order_id" | "sequence_number">;

/**
 * The desk order a scanned or typed reference names: its full order number
 * (what the label's barcode and QR carry), the receipt number printed on the
 * label, or the short number shown in the app. The full number wins.
 */
export function findDeskOrder<T extends RefOrder>(orders: readonly T[], ref: string): T | null {
    const value = ref.trim();
    if (!value) return null;
    return (
        orders.find((o) => o.order_id === value) ??
        orders.find((o) => labelReceiptNumber(o.order_id) === value) ??
        orders.find((o) => o.sequence_number !== undefined && String(o.sequence_number) === value) ??
        null
    );
}

/** What a code means while a parcel is open. */
export type ProductScan =
    /** The barcode of a line still waiting: that line is confirmed. */
    | { kind: "line"; key: string }
    /** A line of this parcel that was already confirmed. */
    | { kind: "repeat"; key: string }
    /** A barcode of the shop's, but of a product this parcel does not hold. */
    | { kind: "wrong" }
    /** Not a product barcode the shop knows: maybe the next parcel's label. */
    | { kind: "unknown" };

export function classifyProductScan(code: string, lines: readonly PackLine[], confirmed: ReadonlySet<string>, book: BarcodeBook): ProductScan {
    const value = code.trim();
    if (!value) return { kind: "unknown" };
    const matches = lines.filter((line) => line.barcode === value);
    const waiting = matches.find((line) => !confirmed.has(line.key));
    if (waiting) return { kind: "line", key: waiting.key };
    if (matches.length > 0) return { kind: "repeat", key: matches[0].key };
    for (const barcode of book.values()) if (barcode.trim() === value) return { kind: "wrong" };
    return { kind: "unknown" };
}

/** Statuses an order may have and still be packed: waiting to ship, or a refund going out to the customer. */
export function stillOnDesk(order: Pick<Order, "status"> & { deleted_at?: string | null }): boolean {
    return !order.deleted_at && (order.status === "confirmed" || order.status === "return_pending");
}
