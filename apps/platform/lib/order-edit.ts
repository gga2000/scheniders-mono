// What an order edit changed, as the bell says it (notification center round 2,
// 7 Dec 2026). The feed's order_edit is the order's own history row for that
// edit (public.order_events kind 'edit', written by log_order_events in the
// same statement as the line): {by, fields: [{f, old, new}]}. Products are
// stored as text, "فيوجن ×2، انفوي" (public.order_event_items_text), so the
// difference per product is worked out here.
import { z } from "zod";

const editSchema = z.object({
    by: z.string().nullish(),
    fields: z.array(z.object({ f: z.string(), old: z.unknown(), new: z.unknown() })),
});

export interface OrderEditField {
    f: string;
    old: unknown;
    new: unknown;
}

export interface OrderEdit {
    /** Who made it, as the order's history names them ("Storefront" for the shopper). */
    by: string | null;
    fields: OrderEditField[];
}

export function parseOrderEdit(raw: unknown): OrderEdit | null {
    const parsed = editSchema.safeParse(raw);
    if (!parsed.success || parsed.data.fields.length === 0) return null;
    return { by: parsed.data.by ?? null, fields: parsed.data.fields };
}

/** The history's name for the shopper's own change through the store (order_source_actor_label('storefront')). */
export const STOREFRONT_ACTOR = "Storefront";
/** The shopper on their own order page (the shopper_* functions of migration 20261224185500). */
export const SHOPPER_ACTOR = "Customer";

/** "فيوجن ×2، انفوي" → Map { فيوجن → 2, انفوي → 1 }. */
export function parseItemsText(text: unknown): Map<string, number> {
    const items = new Map<string, number>();
    if (typeof text !== "string") return items;
    for (const raw of text.split(/[،,]/)) {
        const part = raw.trim();
        if (!part) continue;
        const match = /^(.*?)\s*×\s*(\d+)$/.exec(part);
        const name = (match ? match[1] : part).trim();
        const qty = match ? Number(match[2]) : 1;
        items.set(name, (items.get(name) ?? 0) + qty);
    }
    return items;
}

/** One thing the edit changed, in the order the line shows them. */
export type EditChange =
    | { kind: "added"; item: string; qty: number }
    | { kind: "removed"; item: string; qty: number }
    | { kind: "qty"; item: string; from: number; to: number }
    /** Any other field, as text; hooks/use-order-field-value.ts says it the way the order's history does. */
    | { kind: "field"; field: string; from: string | null; to: string | null };

/** Fields the line names, most telling first; anything else only counts toward "+N". */
export const EDIT_FIELD_ORDER = [
    "items", "price", "discount", "delivery_fee", "customer_name", "phone", "secondary_phone",
    "governorate", "city", "address", "payment_status", "scheduled_date", "delivery_slot",
    "order_date", "notes", "delivery_note", "internal_notes", "priority",
] as const;

const asText = (v: unknown): string | null => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s === "" ? null : s;
};

export function editChanges(edit: OrderEdit): EditChange[] {
    const rank = (f: string) => {
        const i = (EDIT_FIELD_ORDER as readonly string[]).indexOf(f);
        return i === -1 ? EDIT_FIELD_ORDER.length : i;
    };
    const out: EditChange[] = [];
    for (const field of [...edit.fields].sort((a, b) => rank(a.f) - rank(b.f))) {
        if (field.f === "items") {
            const before = parseItemsText(field.old);
            const after = parseItemsText(field.new);
            for (const [item, qty] of after) {
                const was = before.get(item);
                if (was === undefined) out.push({ kind: "added", item, qty });
                else if (was !== qty) out.push({ kind: "qty", item, from: was, to: qty });
            }
            for (const [item, qty] of before) {
                if (!after.has(item)) out.push({ kind: "removed", item, qty });
            }
        } else {
            out.push({ kind: "field", field: field.f, from: asText(field.old), to: asText(field.new) });
        }
    }
    return out;
}

/**
 * The shopper took an add-on after ordering (the thank-you page's offer):
 * the store made the change and it only added products (and the price).
 */
export function offerAddOn(edit: OrderEdit): { items: string[]; added: number | null } | null {
    if (edit.by !== STOREFRONT_ACTOR) return null;
    const changes = editChanges(edit);
    const added = changes.filter((c): c is Extract<EditChange, { kind: "added" }> => c.kind === "added");
    const onlyAdds = changes.every((c) => c.kind === "added" || (c.kind === "field" && c.field === "price"));
    if (added.length === 0 || !onlyAdds) return null;
    const price = changes.find((c): c is Extract<EditChange, { kind: "field" }> => c.kind === "field");
    const delta = price ? Number(price.to) - Number(price.from) : NaN;
    return { items: added.map((c) => c.item), added: Number.isFinite(delta) && delta !== 0 ? delta : null };
}
