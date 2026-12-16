import { mergeOrderItems } from "@/lib/merge-order-items";
import { labelReceiptNumber } from "@/lib/dispatch-label";
import type { Order, OrderItem } from "@/types/order";

/**
 * The packing station's rules, kept apart from the screen: what a parcel
 * needs before it is packed, and what a scanned code means while one is open.
 *
 * A parcel is opened by its label (barcode, QR or the typed receipt number).
 * Each product line is then confirmed by the product's own barcode, or, for a
 * product the shop gave no barcode, by tapping its photo. A code that is a
 * barcode but not one of the parcel's is a wrong product.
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
}

type LineItem = Pick<OrderItem, "name" | "quantity" | "product_id" | "variant_id" | "variant_name" | "image_url" | "is_open_box" | "gift_wrap">;

function barcodeOf(item: LineItem, book: BarcodeBook): string | null {
    if (!item.product_id) return null;
    const own = item.variant_id ? book.get(barcodeKey(item.product_id, item.variant_id)) : undefined;
    return (own ?? book.get(barcodeKey(item.product_id)))?.trim() || null;
}

/** The lines a packer confirms for this order, in the order they are written on it. */
export function packLines(order: Pick<Order, "items">, book: BarcodeBook): PackLine[] {
    return mergeOrderItems(order.items as LineItem[]).map((item, index) => ({
        key: `${index}:${item.product_id ?? item.name}:${item.variant_id ?? ""}`,
        name: item.name,
        variantName: item.variant_name?.trim() || null,
        imageUrl: item.image_url || null,
        quantity: typeof item.quantity === "number" && item.quantity >= 1 ? item.quantity : 1,
        openBox: item.is_open_box === true,
        giftWrap: item.gift_wrap === true,
        barcode: barcodeOf(item, book),
    }));
}

/** How a finished parcel was confirmed: all by barcode, or at least one line by its photo. */
export function packVerifiedBy(lines: readonly PackLine[], tapped: ReadonlySet<string>): "barcode" | "photo" {
    return lines.every((line) => line.barcode !== null && !tapped.has(line.key)) ? "barcode" : "photo";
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
