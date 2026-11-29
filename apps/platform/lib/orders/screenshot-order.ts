import { z } from "zod";
import type { PickedOrderLine } from "@/types/order";
import { DeliverySlotSchema } from "@/lib/orders/delivery-slot";
import { catalogueOrderLines, type CatalogueLine } from "@/lib/orders/order-catalogue";
import { ORDER_READ_SOURCES, type OrderRead } from "@/lib/orders/order-read";

/**
 * What a chat screenshot gives New Order and bulk upload
 * (POST /api/orders/analyze-image): the fields read, and the products the
 * chat names as order lines of the store's own catalogue (the server built
 * the list from the session's store and kept only numbers on it).
 */

const PickedOrderLineSchema = z.object({
    product_id: z.string(),
    variant_id: z.string().optional(),
    variant_name: z.string().optional(),
    name: z.string(),
    price: z.number(),
    quantity: z.number().int().positive(),
    image_url: z.string().optional(),
    tag_color: z.string().optional(),
    is_open_box: z.boolean().optional(),
}) satisfies z.ZodType<PickedOrderLine>;

const text = z.string().catch("");

/** The response's `data`. Lenient like the readers: a missing or wrong-typed field is empty. */
export const ScreenshotOrderSchema = z.object({
    customer_name: text,
    phone: text,
    secondary_phone: text,
    city: text,
    address: text,
    notes: text,
    payment: z.union([z.enum(["cod", "prepaid"]), z.literal("")]).catch(""),
    delivery: z.union([DeliverySlotSchema, z.literal("")]).catch(""),
    source: z.union([z.enum(ORDER_READ_SOURCES), z.literal("")]).catch(""),
    lines: z.array(PickedOrderLineSchema).catch([]),
});

export type ScreenshotOrder = z.infer<typeof ScreenshotOrderSchema>;

/** A read made into the response: line numbers become order lines of `catalogue` (the list the read was sent). */
export function screenshotOrderOf(read: OrderRead, catalogue: readonly CatalogueLine[]): ScreenshotOrder {
    const { items, ...fields } = read;
    return { ...fields, lines: catalogueOrderLines(catalogue, items) };
}
