import type { Order } from "@/types/order";

/**
 * Saving the order window's form over a row that others change too. The form
 * sends only what staff changed since Edit; when the row moved meanwhile, the
 * two sides are compared field by field and only a clash on the same field
 * stops the save.
 */

type OrderField = keyof Order;

/** Fields that only make sense together: they are sent, compared and chosen as one. */
const FIELD_GROUPS: readonly (readonly OrderField[])[] = [
    ["items", "price", "discount_amount"],
    ["city", "governorate_code", "prime_district"],
    ["phone", "secondary_phone", "whatsapp_contact_slot"],
    ["created_at", "original_created_at"],
];

/** What the parcel or its label holds: once it left the shop, writing over one of these is a choice, not a merge. */
const ON_THE_PARCEL: ReadonlySet<OrderField> = new Set<OrderField>([
    "items", "price", "discount_amount", "delivery_fee",
    "customer_name", "phone", "secondary_phone", "city", "governorate_code", "prime_district", "address_details",
]);
const STILL_IN_THE_SHOP: ReadonlySet<Order["status"]> = new Set<Order["status"]>([
    "new", "contacted", "confirmed", "no_response", "suspended", "pending_checkout",
]);

/** The parcel has not left yet, so what the courier collects can still change. */
export function inTheShop(status: Order["status"]): boolean {
    return STILL_IN_THE_SHOP.has(status);
}

/** The order left the shop, or was closed, while the form was open. */
export function leftWhileEditing(base: Order, fresh: Order): boolean {
    return inTheShop(base.status) && !inTheShop(fresh.status);
}

function groupOf(field: OrderField): readonly OrderField[] {
    return FIELD_GROUPS.find((group) => group.includes(field)) ?? [field];
}

/** Key order and the ways a column says "nothing" (null, "", 0, false) are not a difference. */
function comparable(value: unknown): unknown {
    if (value === undefined || value === null || value === "" || value === false || value === 0) return null;
    if (Array.isArray(value)) return value.length === 0 ? null : value.map(comparable);
    if (typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value)
                .map(([key, inner]) => [key, comparable(inner)] as const)
                .filter(([, inner]) => inner !== null)
                .sort(([a], [b]) => (a < b ? -1 : 1)),
        );
    }
    return value;
}

export function sameValue(a: unknown, b: unknown): boolean {
    return JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
}

/**
 * What staff changed: form fields that differ from what the form showed when
 * Edit was pressed (`seed`; a field it did not show is compared with the row).
 * A changed field brings the rest of its group.
 */
export function changedFields(row: Order, seed: Partial<Order>, form: Partial<Order>): Partial<Order> {
    const fields = Object.keys(form) as OrderField[];
    const changed = new Set(
        fields.filter((field) => !sameValue(form[field], field in seed ? seed[field] : row[field])).flatMap(groupOf),
    );
    return Object.fromEntries(fields.filter((field) => changed.has(field)).map((field) => [field, form[field]]));
}

/**
 * Fields changed underneath (`base` → `fresh`) that `updates` would write over
 * with something else. A column `base` was read without is unknown, not changed.
 * On an order that left meanwhile (leftWhileEditing) every field of the parcel counts.
 */
export function clashingFields(base: Order, fresh: Order, updates: Partial<Order>): OrderField[] {
    const left = leftWhileEditing(base, fresh);
    const groups = new Set((Object.keys(updates) as OrderField[]).map(groupOf));
    return [...groups].flatMap((group) => {
        const agreed = group.every((field) => !(field in updates) || sameValue(fresh[field], updates[field]));
        if (agreed) return [];
        if (left && group.some((field) => ON_THE_PARCEL.has(field))) {
            return group.filter((field) => field in updates && !sameValue(fresh[field], updates[field]));
        }
        return group.filter((field) => field in base && !sameValue(base[field], fresh[field]));
    });
}

/** `updates` without the groups those fields belong to. */
export function withoutFields(updates: Partial<Order>, fields: readonly OrderField[]): Partial<Order> {
    const dropped = new Set(fields.flatMap(groupOf));
    return Object.fromEntries(Object.entries(updates).filter(([field]) => !dropped.has(field as OrderField)));
}

/** The form's values for those fields' groups, taken from the newer row. */
export function takeFields(form: Partial<Order>, fresh: Order, fields: readonly OrderField[]): Partial<Order> {
    const taken = fields.flatMap(groupOf).filter((field) => field in form && field in fresh);
    return { ...form, ...Object.fromEntries(taken.map((field) => [field, fresh[field]])) };
}

/** How the order's history names a column (orders.history.field.*); absent when it has no word for it. */
export const HISTORY_FIELD: Partial<Record<OrderField, string>> = {
    customer_name: "customer_name",
    phone: "phone",
    secondary_phone: "secondary_phone",
    governorate_code: "governorate",
    city: "city",
    address_details: "address",
    items: "items",
    price: "price",
    discount_amount: "discount",
    delivery_fee: "delivery_fee",
    notes: "notes",
    internal_notes: "internal_notes",
    scheduled_date: "scheduled_date",
    delivery_slot: "delivery_slot",
    created_at: "order_date",
    payment_status: "payment_status",
};
