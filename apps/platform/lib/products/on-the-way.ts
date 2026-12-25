import { z } from "zod";

const orderSchema = z.object({
    id: z.string(),
    po_number: z.string(),
    status: z.string(),
    supplier_name: z.string().nullable(),
    expected_date: z.string().nullable(),
});

/** Lines of purchase orders, each with its order (one row, though the untyped client may say a list) and how its product is sold. */
export const onTheWayRowsSchema = z.array(
    z.object({
        id: z.string(),
        product_id: z.string(),
        variant_id: z.string().nullable(),
        product_name: z.string(),
        variant_name: z.string().nullable(),
        quantity_ordered: z.number(),
        quantity_received: z.number().nullable(),
        products: z.object({ sell_unit: z.string().nullable(), unit_step: z.number().nullable() }),
        purchase_orders: z.union([orderSchema, z.array(orderSchema).nonempty().transform((list) => list[0])]),
    }),
);

export interface OrderOnTheWay {
    id: string;
    number: string;
    status: string;
    supplier: string | null;
    /** yyyy-mm-dd. */
    expected: string | null;
    pieces: number;
    products: Array<{ id: string; name: string; pieces: number; sell_unit: string | null; unit_step: number | null; sizes: Array<{ name: string; pieces: number }> }>;
}

/**
 * The orders that have not fully arrived, drafts last, and what each size
 * still gets from them. A draft counts too: it only waits to be sent, and
 * listing its products again would buy them twice.
 */
export function groupOnTheWay(rows: z.output<typeof onTheWayRowsSchema>): { orders: OrderOnTheWay[]; coming: Map<string, number> } {
    const orders = new Map<string, OrderOnTheWay>();
    const coming = new Map<string, number>();
    for (const row of rows) {
        const pieces = row.quantity_ordered - (row.quantity_received ?? 0);
        if (pieces <= 0) continue;
        const po = row.purchase_orders;
        const order = orders.get(po.id) ?? { id: po.id, number: po.po_number, status: po.status, supplier: po.supplier_name, expected: po.expected_date, pieces: 0, products: [] };
        orders.set(po.id, order);
        order.pieces += pieces;
        let product = order.products.find((p) => p.id === row.product_id);
        if (!product) {
            product = { id: row.product_id, name: row.product_name, pieces: 0, ...row.products, sizes: [] };
            order.products.push(product);
        }
        product.pieces += pieces;
        if (row.variant_name) product.sizes.push({ name: row.variant_name, pieces });
        const unit = row.variant_id ?? row.product_id;
        coming.set(unit, (coming.get(unit) ?? 0) + pieces);
    }
    const when = (o: OrderOnTheWay) => `${o.status === "draft" ? 1 : 0}${o.expected ?? "9"}`;
    return { orders: [...orders.values()].sort((a, b) => when(a).localeCompare(when(b)) || a.number.localeCompare(b.number)), coming };
}

/** Whole days from today in Baghdad to `day` (yyyy-mm-dd); below zero when it is late. */
export function daysUntilDay(day: string, now: number): number {
    const today = new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
    return Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
}

/** The Baghdad day `days` from now, yyyy-mm-dd. */
export const dayAfter = (now: number, days: number): string => new Date(now + 3 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

/** «الخميس» within the week ahead, «الخميس 7 كانون الثاني» further away. */
export function arrivalDay(day: string, now: number, language: string): string {
    const near = daysUntilDay(day, now) < 7;
    return new Intl.DateTimeFormat(language === "ar" ? "ar-IQ-u-nu-latn" : "en-US", {
        weekday: "long",
        ...(near ? {} : { day: "numeric", month: "short" }),
        timeZone: "UTC",
    }).format(new Date(`${day}T00:00:00Z`));
}
