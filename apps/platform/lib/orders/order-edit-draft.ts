import { z } from "zod";
import type { DiscountRule } from "@/lib/orders/discount-rule";
import type { Order } from "@/types/order";

/**
 * An edit of an existing order as it was typed, kept on the device until it is
 * saved or dropped, so a page that reloads or dies does not lose it.
 *
 * Only what differs from the order is kept, each beside the value it replaced:
 * opening the order again puts the typed values over the order as it is by
 * then, and can tell when somebody changed the same thing in between.
 */

/** Start of every key; signing out deletes the keys that begin with it (auth-provider). */
export const ORDER_EDIT_DRAFT_PREFIX = "order-edit-draft:";
/** An older edit is not brought back: the order has moved on. The same 7 days as a new order's draft. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

const OrderEditDraftSchema = z.object({
    v: z.literal(1),
    savedAt: z.number(),
    /** The page it was typed in; while that page is open the edit is still there. */
    pageId: z.string(),
    changes: z.record(z.string(), z.unknown()),
    /** What each changed field held when the edit began. */
    before: z.record(z.string(), z.unknown()),
    discountRule: z.custom<DiscountRule>((value) => typeof value === "object" && value !== null).nullable(),
});
export type OrderEditDraft = z.infer<typeof OrderEditDraftSchema>;

/** The fields an edit began with, and the order they are of. */
export interface OrderEditSeed {
    orderId: string;
    values: Partial<Order>;
}

export function orderEditDraftKey(tenantId: string, userId: string, orderId: string): string {
    return `${ORDER_EDIT_DRAFT_PREFIX}${tenantId}:${userId}:${orderId}`;
}

/** JSON has no `undefined`, so an emptied field is kept as null. */
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The fields of `form` that differ from `seed`, or null when none does. */
export function changedFields(seed: Partial<Order>, form: Partial<Order>): Pick<OrderEditDraft, "changes" | "before"> | null {
    const was = new Map<string, unknown>(Object.entries(seed));
    const changed = Object.entries(form).filter(([key, value]) => !same(value, was.get(key)));
    if (changed.length === 0) return null;
    return {
        changes: Object.fromEntries(changed.map(([key, value]) => [key, value ?? null])),
        before: Object.fromEntries(changed.map(([key]) => [key, was.get(key) ?? null])),
    };
}

/**
 * How a kept edit stands against the order as it is now: already in it
 * ("saved"), still to be saved, or to be saved over somebody else's change to
 * the same field ("order-changed").
 */
export function standingOf(draft: OrderEditDraft, now: Partial<Order>): "saved" | "unsaved" | "order-changed" {
    const current = new Map<string, unknown>(Object.entries(now));
    const waiting = Object.entries(draft.changes).filter(([key, value]) => !same(value, current.get(key)));
    if (waiting.length === 0) return "saved";
    return waiting.every(([key]) => same(draft.before[key], current.get(key))) ? "unsaved" : "order-changed";
}

/** The kept edit, or null. One this code cannot read, or too old, is deleted. */
export function readOrderEditDraft(storage: Storage, key: string, now: number): OrderEditDraft | null {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const parsed = OrderEditDraftSchema.safeParse(parseJson(raw));
    if (parsed.success && now - parsed.data.savedAt <= KEEP_MS) return parsed.data;
    storage.removeItem(key);
    return null;
}

export function writeOrderEditDraft(storage: Storage, key: string, draft: OrderEditDraft): void {
    storage.setItem(key, JSON.stringify(draft));
}

/** Delete the edits past their time, of orders nobody opened again. */
export function dropOldOrderEditDrafts(storage: Storage, now: number): void {
    for (const key of Object.keys(storage)) {
        if (key.startsWith(ORDER_EDIT_DRAFT_PREFIX)) readOrderEditDraft(storage, key, now);
    }
}

function parseJson(raw: string): unknown {
    try {
        return JSON.parse(raw);
    } catch (err) {
        if (err instanceof SyntaxError) return undefined;
        throw err;
    }
}
