import type { CreateOrderInput, Order, OrderItem } from "@/types/order";
import { normalizePhoneLikeDb } from "@/lib/customer-trust-risk";

/**
 * create_order_atomic gives back the order already made with an idempotency
 * key, marked `idempotent_replay`, whatever this press of Create carried.
 */
export function isReplayedOrder(order: unknown): boolean {
    return typeof order === "object" && order !== null
        && (order as { idempotent_replay?: unknown }).idempotent_replay === true;
}

const text = (value: string | null | undefined) => (value ?? "").trim();
const amount = (value: number | string | null | undefined) => Number(value ?? 0);

function lineKeys(items: readonly OrderItem[] | null | undefined): string[] {
    return (items ?? []).map((item) => JSON.stringify([
        item.product_id ?? null,
        item.variant_id ?? null,
        text(item.name),
        amount(item.quantity),
        amount(item.price),
        Boolean(item.is_open_box),
        text(item.note),
    ])).sort();
}

/**
 * Whether the saved order is the one on the form: who, where, what and how
 * much. Values the server fills in itself (governorate code, number, item
 * costs) are left out, and so is the internal note, which it does not store.
 */
export function savedOrderMatches(saved: Order, sent: Omit<CreateOrderInput, "custom_created_at">): boolean {
    return text(saved.customer_name) === text(sent.customer_name)
        && normalizePhoneLikeDb(saved.phone) === normalizePhoneLikeDb(sent.phone)
        && normalizePhoneLikeDb(saved.secondary_phone) === normalizePhoneLikeDb(sent.secondary_phone)
        && text(saved.city) === text(sent.city)
        && text(saved.address_details) === text(sent.address_details)
        && text(saved.notes) === text(sent.notes)
        && amount(saved.price) === amount(sent.price)
        && amount(saved.discount_amount) === amount(sent.discount_amount)
        && amount(saved.delivery_fee) === amount(sent.delivery_fee)
        && Boolean(saved.is_shop_order) === Boolean(sent.is_shop_order)
        && Boolean(saved.is_gift) === Boolean(sent.is_gift)
        && JSON.stringify(lineKeys(saved.items)) === JSON.stringify(lineKeys(sent.items));
}
