import { productSoldBy } from "@scheniders/shared";
import { z } from "zod";
import type { OrderItem, PickedOrderLine } from "@/types/order";
import { bySizeOrder } from "@/lib/products/size-stock";

/**
 * The shop's products as the two order readers show them to Gemini,
 * «احجي الطلب» and the chat screenshot: the server builds the list from the
 * store the session belongs to (lib/orders/shop-catalogue.ts). The browser
 * builds the same list from the products it has loaded, to add the lines a
 * read picked.
 * One numbered line per product, or per size or colour of a product sold in
 * sizes. Gemini answers with line numbers and quantities; only numbers on the
 * list become order lines, built the way New Order's product picker builds them.
 */

/**
 * What one read may carry, so a huge catalogue cannot run up its bill: at
 * most 400 lines of 120 characters. On 29 Nov 2026 the largest store had 107
 * lines and the longest product name 52 characters.
 */
export const ORDER_CATALOGUE_MAX_LINES = 400;
export const ORDER_CATALOGUE_MAX_CHARS = 120;

/** A size or colour as the catalogue needs it: the picker's ProductVariant and a server row both fit. */
export interface CatalogueVariant {
    id: string;
    name: string;
    price?: number | null;
    image_url?: string | null;
    is_enabled?: boolean | null;
    display_order?: number | null;
    created_at?: string | null;
}

/** A product as the catalogue needs it: the picker's Product and a server row both fit. */
export interface CatalogueProduct {
    id: string;
    name: string;
    short_name?: string | null;
    price: number;
    image_url?: string | null;
    tag_color?: string | null;
    is_archived?: boolean | null;
    is_supply?: boolean | null;
    is_filler?: boolean | null;
    /** Sold by kg | m | l (idea 18); the line keeps a copy. */
    sell_unit?: string | null;
    unit_step?: number | null;
    variants?: readonly CatalogueVariant[] | null;
}

/**
 * The sizes and colours still on sale, in the merchant's order. Only an
 * explicit `is_enabled: false` takes one off sale, as on the storefront. A
 * product with any is sold as one of them: a line with no size has nothing
 * for the packer to pick and moves stock on the wrong row.
 */
export function sellableVariants<V extends CatalogueVariant>(product: { variants?: readonly V[] | null }): V[] {
    // The stock count and the product page list them in this order too (lib/products/size-stock.ts).
    return (product.variants ?? []).filter((variant) => variant.is_enabled !== false).sort(bySizeOrder);
}

/** The order line for a product, or one size or colour of it: the picker, voice and the screenshot all build lines with this. */
export function pickedLine(product: CatalogueProduct, variant: CatalogueVariant | null, quantity: number, isOpenBox: boolean): PickedOrderLine {
    const by = productSoldBy(product);
    return {
        product_id: product.id,
        ...(variant ? { variant_id: variant.id, variant_name: variant.name } : {}),
        // Order snapshots carry the internal ops name; the marketing
        // title (products.name) stays customer-facing on the storefront.
        name: product.short_name?.trim() || product.name,
        price: variant?.price ?? product.price,
        quantity,
        image_url: variant?.image_url || product.image_url || "",
        tag_color: product.tag_color || "#22c55e", // Include product color, default to green
        is_open_box: isOpenBox,
        // Sold by the kilo (idea 18): quantity is whole steps; the line keeps the unit so it reads right later.
        ...(by ? { unit: by.unit, unit_step: by.step } : {}),
    };
}

/**
 * The line one more plain unit of a product joins: its new-box line without a
 * size, or -1 when the order holds none. An open-box line or a size is a
 * different thing to pack, so neither takes the extra unit.
 */
export function plainLineIndex(items: ReadonlyArray<Pick<OrderItem, "product_id" | "variant_id" | "is_open_box">>, productId: string): number {
    return items.findIndex((item) => item.product_id === productId && !item.variant_id && !item.is_open_box);
}

/** One line a reader can pick: a product, or one size or colour of it. */
export interface CatalogueLine {
    product: CatalogueProduct;
    variant: CatalogueVariant | null;
    /** What Gemini reads, e.g. "تيشيرت قطن (تيشيرت) - M / أسود". */
    label: string;
}

/** A line as it goes into the prompt: one line of text, at most ORDER_CATALOGUE_MAX_CHARS long. */
export function catalogueLabel(text: string): string {
    return text.replace(/\s+/g, " ").trim().slice(0, ORDER_CATALOGUE_MAX_CHARS);
}

/**
 * The products a reader may pick, as the picker offers them (active, not
 * supplies; real stock before filler), one line per size or colour, at most
 * ORDER_CATALOGUE_MAX_LINES lines.
 */
export function orderCatalogue(products: readonly CatalogueProduct[]): CatalogueLine[] {
    const sellable = products.filter((product) => !product.is_archived && !product.is_supply);
    const ordered = [...sellable.filter((product) => !product.is_filler), ...sellable.filter((product) => product.is_filler)];
    return ordered
        .flatMap((product): CatalogueLine[] => {
            const short = product.short_name?.trim();
            const name = short && short !== product.name ? `${product.name} (${short})` : product.name;
            const variants = sellableVariants(product);
            return variants.length === 0
                ? [{ product, variant: null, label: catalogueLabel(name) }]
                : variants.map((variant) => ({ product, variant, label: catalogueLabel(`${name} - ${variant.name}`) }));
        })
        .slice(0, ORDER_CATALOGUE_MAX_LINES);
}

/** A product read, as a line of the catalogue the read came with (counted from 1). */
export interface CatalogueItem {
    ref: number;
    quantity: number;
}

/** A quantity Gemini left out or did not give as a whole number counts as 1. */
const ReadItem = z.object({ ref: z.number().int(), quantity: z.number().int().catch(1) });

/**
 * The lines Gemini picked: numbers that are not on the list of
 * `catalogueSize` lines are dropped, each line is kept once with its
 * quantities added up, and a quantity is 1 to 99 pieces.
 */
export function catalogueItems(read: readonly unknown[], catalogueSize: number): CatalogueItem[] {
    const quantities = new Map<number, number>();
    for (const entry of read) {
        const item = ReadItem.safeParse(entry);
        if (!item.success || item.data.ref < 1 || item.data.ref > catalogueSize) continue;
        quantities.set(item.data.ref, (quantities.get(item.data.ref) ?? 0) + Math.max(1, item.data.quantity));
    }
    return [...quantities].map(([ref, quantity]) => ({ ref, quantity: Math.min(99, quantity) }));
}

/** The order lines for the products read; a number with no line is skipped. */
export function catalogueOrderLines(catalogue: readonly CatalogueLine[], items: readonly CatalogueItem[]): PickedOrderLine[] {
    return items.flatMap(({ ref, quantity }) => {
        const line = catalogue[ref - 1];
        return line ? [pickedLine(line.product, line.variant, quantity, false)] : [];
    });
}

const lineKey = (line: Pick<OrderItem, "product_id" | "variant_id">) => `${line.product_id ?? ""}:${line.variant_id ?? ""}`;

/**
 * The lines the order does not have yet, so reading the order again (saying
 * it twice, a second screenshot of the same chat) does not add them twice.
 */
export function linesNotInOrder(lines: readonly PickedOrderLine[], have: readonly Pick<OrderItem, "product_id" | "variant_id">[]): PickedOrderLine[] {
    const taken = new Set(have.map(lineKey));
    return lines.filter((line) => !taken.has(lineKey(line)));
}

/** The order's lines after a read, and how many the read added or changed. */
export interface ReadLinesFill {
    items: OrderItem[];
    /** Lines added, plus lines already in the order whose quantity changed. */
    changed: number;
}

/** The order's lines with the lines read that it does not have yet (linesNotInOrder) added after them. */
export function withNewLines(lines: readonly PickedOrderLine[], have: readonly OrderItem[]): ReadLinesFill {
    const added = linesNotInOrder(lines, have);
    return { items: [...have, ...added], changed: added.length };
}

/** A product said in a voice order, as a line of the catalogue the recording came with (counted from 1). */
export interface VoiceOrderItem {
    ref: number;
    /** How many were said; null when no number was said (audit E-08: the form then keeps its own). */
    quantity: number | null;
}

/** One product, size or colour, as new units (voice never picks open box). */
const unitKey = (line: Pick<OrderItem, "product_id" | "variant_id" | "is_open_box">) =>
    `${lineKey(line)}:${line.is_open_box ? "open" : "new"}`;

/**
 * The order's lines with the products heard: a product the form does not
 * have yet is added (1 piece when no number was said); one it already has is
 * set to the quantity said ("3 of X" when X is in the order at 1 makes it 3)
 * and keeps its own when no number was said, so saying the order again
 * neither adds a line twice nor drops what was said or typed (audit E-08).
 * An open-box line is left as it is; new units go beside it.
 */
export function withVoiceLines(catalogue: readonly CatalogueLine[], heard: readonly VoiceOrderItem[], have: readonly OrderItem[]): ReadLinesFill {
    const items = [...have];
    let changed = 0;
    for (const { ref, quantity } of heard) {
        const line = catalogue[ref - 1];
        if (!line) continue;
        const picked = pickedLine(line.product, line.variant, quantity ?? 1, false);
        const at = items.findIndex((item) => unitKey(item) === unitKey(picked));
        if (at === -1) {
            items.push(picked);
            changed += 1;
        } else if (quantity !== null && items[at].quantity !== quantity) {
            items[at] = { ...items[at], quantity };
            changed += 1;
        }
    }
    return { items, changed };
}
