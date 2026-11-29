import { z } from "zod";
import { findExactGovernorate } from "@/lib/address-validator";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { DeliverySlotSchema, type DeliverySlot } from "@/lib/orders/delivery-slot";
import { catalogueItems, type CatalogueItem } from "@/lib/orders/order-catalogue";

/**
 * What an order reader («احجي الطلب», the chat screenshot) gives New Order,
 * made safe for the form. Both readers reply with the same fields and go
 * through orderReadOf, so a phone, governorate, payment, delivery time or
 * product reaches the form the same way whichever one read it. One
 * difference: voice keeps no quantity for a product said without a number
 * (lib/voice/order-from-voice.ts, audit E-08), where the screenshot counts 1.
 */

/** The order sources New Order offers as chips. */
export const ORDER_READ_SOURCES = ["whatsapp", "meta", "tiktok", "shop", "other"] as const;
export type OrderReadSource = (typeof ORDER_READ_SOURCES)[number];

/** A text field of Gemini's reply: missing or wrong-typed is "". */
export const readText = z.string().catch("");
/** The products of Gemini's reply, before they are checked against the catalogue. */
export const readItems = z.array(z.unknown()).catch([]);

/** The fields both readers ask Gemini for, as it replied them. */
export interface OrderReadReply {
    customer_name: string;
    phone: string;
    secondary_phone: string;
    city: string;
    address: string;
    payment: string;
    delivery: string;
    source: string;
    notes: string;
    items: unknown[];
}

export interface OrderRead {
    customer_name: string;
    phone: string;
    secondary_phone: string;
    city: string;
    address: string;
    notes: string;
    payment: "cod" | "prepaid" | "";
    delivery: DeliverySlot | "";
    source: OrderReadSource | "";
    items: CatalogueItem[];
}

/** "6:00" and "18:00" as the form stores them; anything else is no time. */
function deliveryOf(read: string): DeliverySlot | "" {
    const value = read.trim().replace(/^(\d):/, "0$1:");
    const parsed = DeliverySlotSchema.safeParse(value);
    return parsed.success ? parsed.data : "";
}

/**
 * Gemini's reply made safe for the form: phones are normalised (a number that
 * is not an Iraqi mobile keeps its digits, so the form can show it and say
 * what is wrong), the governorate, payment, delivery time and source are ones
 * the form offers or empty, and products are lines of the catalogue sent
 * (`catalogueSize` lines; numbers past it are dropped).
 */
export function orderReadOf(reply: OrderReadReply, catalogueSize: number): OrderRead {
    const payment = reply.payment.trim();
    const source = reply.source.trim();
    return {
        customer_name: reply.customer_name.trim(),
        phone: normalizeIraqiPhone(reply.phone),
        secondary_phone: normalizeIraqiPhone(reply.secondary_phone),
        city: findExactGovernorate(reply.city)?.nameAr ?? "",
        address: reply.address.trim(),
        notes: reply.notes.trim(),
        payment: payment === "cod" || payment === "prepaid" ? payment : "",
        delivery: deliveryOf(reply.delivery),
        source: ORDER_READ_SOURCES.find((known) => known === source) ?? "",
        items: catalogueItems(reply.items, catalogueSize),
    };
}
