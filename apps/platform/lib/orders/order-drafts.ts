import { z } from "zod";
import { calculateTotal } from "@/lib/order-utils";
import { parseCreateOrderDraft, type CreateOrderDraft } from "@/lib/orders/create-order-draft";

/**
 * The shop's saved New orders (table order_drafts): kept on the account, so
 * one saved on the shop's computer opens on the owner's laptop, and staff
 * who can add orders pick up each other's. Closing the New order dialog with
 * anything typed saves one; making the order or throwing it away deletes it.
 */

/** A draft nobody touched for this long is no longer listed, and the database job prune-order-drafts deletes it. */
export const ORDER_DRAFT_KEEP_DAYS = 7;

/** The newest drafts the list shows; a shop never has near this many open. */
export const ORDER_DRAFT_LIST_LIMIT = 100;

/** Columns the list reads. */
export const ORDER_DRAFT_COLUMNS = "id, created_by, updated_by, created_at, updated_at, draft";

const orderDraftRowSchema = z.object({
    id: z.uuid(),
    created_by: z.string().nullable(),
    updated_by: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
    draft: z.unknown(),
});

export interface SavedOrderDraft {
    id: string;
    /** Who started it, and who saved it last (null once that member is gone). */
    createdBy: string | null;
    updatedBy: string | null;
    updatedAt: string;
    /** The form as it was saved; its draftId is this draft's id. */
    draft: CreateOrderDraft;
}

/**
 * The rows the list query returned as drafts, newest first as queried. A row
 * this code cannot put back in the form (a shape from a newer release, an
 * empty form) is left out and counted, so the caller can report it once.
 */
export function readSavedOrderDrafts(rows: unknown): { drafts: SavedOrderDraft[]; unreadable: number } {
    const drafts: SavedOrderDraft[] = [];
    let unreadable = 0;
    for (const row of z.array(z.unknown()).parse(rows)) {
        const parsed = orderDraftRowSchema.safeParse(row);
        const draft = parsed.success ? parseCreateOrderDraft(parsed.data.draft) : null;
        if (!parsed.success || draft === null) {
            unreadable += 1;
            continue;
        }
        drafts.push({
            id: parsed.data.id,
            createdBy: parsed.data.created_by,
            updatedBy: parsed.data.updated_by,
            updatedAt: parsed.data.updated_at,
            draft: { ...draft, draftId: parsed.data.id },
        });
    }
    return { drafts, unreadable };
}

/** The oldest last-save time still listed. */
export function orderDraftsListedSince(now: Date): string {
    return new Date(now.getTime() - ORDER_DRAFT_KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** What the New order dialog's footer shows as the total for this form: items, less the discount, plus the delivery fee when it is charged. */
export function orderDraftTotal(draft: CreateOrderDraft): number {
    const deliveryFee = draft.orderType !== "shop" && draft.includeDeliveryFee ? draft.deliveryFee : 0;
    return Math.max(0, calculateTotal(draft.form.items) - draft.discount + deliveryFee);
}

/** The draft's products as short labels («فيوجن ×1»), lines without a name left out. */
export function orderDraftLines(draft: CreateOrderDraft): string[] {
    return draft.form.items
        .filter((item) => item.name.trim().length > 0)
        .map((item) => `${item.name.trim()} ×${item.quantity}`);
}

/** The error the database raises when a shop already holds the most drafts it may (trigger order_drafts_stamp). */
export function isOrderDraftsFull(err: unknown): boolean {
    return typeof err === "object" && err !== null && "message" in err && err.message === "order_drafts_full";
}
