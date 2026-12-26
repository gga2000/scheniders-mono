import { OFFER_PLACEMENTS, type OfferPlacement } from "@scheniders/shared";
import { z } from "zod";
import { DeliverySlotSchema } from "@/lib/orders/delivery-slot";
import { primeDistrictSchema } from "@/lib/prime/district";
import { TAKE_KINDS, type OrderItem, type OrderSource } from "@/types/order";

/**
 * The New order form as the merchant left it, kept on the device until the
 * order is made or the merchant drops it (Cancel, Clear, "start fresh").
 *
 * Why: the form used to live only in the dialog's memory, so anything that
 * closed the dialog without the merchant meaning to threw the half-typed
 * order away. On a tablet that happened often: the dim backdrop is a finger
 * away, the X sits on top of the header buttons, the page swaps to the phone
 * layout when the window goes narrower than 768 px (Split View, Slide Over),
 * and the browser may reload a tab left in the background.
 *
 * Only a form opened blank keeps a draft. A form opened prefilled (a reorder,
 * a customer's page) is short and its data already lives elsewhere, so it
 * never brings an old order back.
 *
 * This device copy is the safety net under the shop's saved drafts
 * (lib/orders/order-drafts.ts): closing the dialog moves the order there and
 * deletes the copy. A copy is left only when that did not happen (the page
 * reloaded or the tab died with the dialog open, or the save failed), and
 * the next New order puts it back.
 */

/** Start of every draft key; sign-out deletes the keys that begin with it (auth-provider forgetDeviceData). */
export const CREATE_ORDER_DRAFT_PREFIX = "create-order-draft:";

/** A draft older than this is dropped instead of restored; the same 7 days as the shop's saved drafts. */
export const CREATE_ORDER_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const orderSourceSchema = z.enum([
    "whatsapp", "lightfunnels", "meta", "tiktok", "delivery_import", "shop",
    "telegram", "storefront", "prime", "excel_import", "manual", "other",
]) satisfies z.ZodType<OrderSource>;

const draftItemSchema = z.object({
    name: z.string(),
    quantity: z.number(),
    price: z.number(),
    compare_at_price: z.number().optional(),
    sku: z.string().optional(),
    product_id: z.string().optional(),
    variant_id: z.string().optional(),
    variant_name: z.string().optional(),
    image_url: z.string().optional(),
    tag_color: z.string().optional(),
    is_open_box: z.boolean().optional(),
    is_ai_extracted: z.boolean().optional(),
    box_pieces: z.array(z.object({ product_id: z.string(), name: z.string() })).optional(),
    gift_wrap: z.boolean().optional(),
    gift_wrap_price: z.number().optional(),
    offer: z
        .object({
            source: z.enum(["deal", "bump"]),
            id: z.string(),
            placement: z.enum(OFFER_PLACEMENTS as readonly [OfferPlacement, ...OfferPlacement[]]),
            name: z.string().nullable().optional(),
        })
        .optional(),
    added_after_order: z.string().optional(),
    note: z.string().optional(),
    unit: z.string().optional(),
    unit_step: z.number().optional(),
    // Every key of a line is named here, or it is lost when the draft is opened again.
} satisfies Record<keyof OrderItem, z.ZodType>) satisfies z.ZodType<OrderItem>;

const draftFormSchema = z.object({
    customer_name: z.string(),
    phone: z.string(),
    secondary_phone: z.string().optional(),
    city: z.string().optional(),
    governorate_code: z.string().optional(),
    address_details: z.string().optional(),
    items: z.array(draftItemSchema),
    notes: z.string().optional(),
    internal_notes: z.string().optional(),
    delivery_slot: DeliverySlotSchema.optional(),
    is_gift: z.boolean().optional(),
    payment_status: z.enum(["cod", "prepaid", "partial"]).optional(),
    source: orderSourceSchema.optional(),
    order_id: z.string().optional(),
    prime_district: primeDistrictSchema.nullable().optional(),
    // The house store's "Test" fill marks its order as a test; a restored
    // test order must stay one, or Create would make a real order of it.
    is_test: z.boolean().optional(),
});

const createOrderDraftSchema = z.object({
    v: z.literal(1),
    /** When the draft was last written (ms since epoch). */
    savedAt: z.number(),
    /**
     * The shop's saved draft this form is (order_drafts.id), made when the
     * form starts so saving it again updates that one. Missing on a device
     * copy written before saved drafts existed; the form then gives it one.
     */
    draftId: z.uuid().optional(),
    /**
     * The form's create key, kept with it: if a Create reached the server but
     * its answer was lost before the dialog closed, pressing Create on the
     * restored form returns that order instead of making a second one.
     */
    idempotencyKey: z.string().min(1).max(100),
    orderType: z.enum(["delivery", "shop", "take"]),
    takeKind: z.enum(TAKE_KINDS),
    takenBy: z.string(),
    takePricing: z.enum(["free", "set"]),
    form: draftFormSchema,
    discount: z.number(),
    deliveryFee: z.number(),
    /** The merchant typed the fee; false while it follows the shop's own price. Missing on a draft from before it could. */
    deliveryFeeTyped: z.boolean().optional(),
    includeDeliveryFee: z.boolean(),
    /** The merchant pressed the delivery switch; false while it follows the shop's own rule. Missing on a draft from before it could. */
    deliveryPicked: z.boolean().optional(),
    /** The order date the merchant picked; null when they did not pick one (the order takes the time it is made). */
    pickedCreatedAt: z.string().nullable(),
});

export type CreateOrderDraft = z.infer<typeof createOrderDraftSchema>;

/** One draft per shop and person: two staff on one shared tablet never see each other's half order. */
export function createOrderDraftKey(tenantId: string, userId: string): string {
    return `${CREATE_ORDER_DRAFT_PREFIX}${tenantId}:${userId}`;
}

/** Whether the merchant typed or picked anything worth keeping. The defaults (source, cash on delivery, order type) are not. */
export function draftHasContent(draft: Pick<CreateOrderDraft, "form">): boolean {
    const f = draft.form;
    const typed = [f.customer_name, f.phone, f.secondary_phone, f.city, f.address_details, f.notes, f.internal_notes, f.order_id];
    return f.items.length > 0 || typed.some((v) => (v ?? "").trim().length > 0);
}

/**
 * The saved draft, or null when there is none. A draft this code cannot read
 * (corrupt, an older shape) or one past its day is deleted, so it is never
 * half-restored and never comes back later.
 */
export function readCreateOrderDraft(storage: Storage, key: string, now: number): CreateOrderDraft | null {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const draft = parseCreateOrderDraft(parseJson(raw));
    if (draft === null || now - draft.savedAt > CREATE_ORDER_DRAFT_TTL_MS) {
        storage.removeItem(key);
        return null;
    }
    return draft;
}

/** A form snapshot read back from storage or the shop's saved drafts, or null when it is not one this code can put back or it holds nothing. */
export function parseCreateOrderDraft(value: unknown): CreateOrderDraft | null {
    const parsed = createOrderDraftSchema.safeParse(value);
    return parsed.success && draftHasContent(parsed.data) ? parsed.data : null;
}

/** Keeps the draft when it has content, and deletes the stored one when it has none (the merchant erased it all). */
export function writeCreateOrderDraft(storage: Storage, key: string, draft: CreateOrderDraft): void {
    if (draftHasContent(draft)) storage.setItem(key, JSON.stringify(draft));
    else storage.removeItem(key);
}

export function clearCreateOrderDraft(storage: Storage, key: string): void {
    storage.removeItem(key);
}

/**
 * Deletes the device copy only when it is still the given draft. A save
 * finishes after the dialog closed; by then the merchant may have opened New
 * order again and typed another order, whose copy must stay.
 */
export function clearCreateOrderDraftIf(storage: Storage, key: string, draftId: string): void {
    const raw = storage.getItem(key);
    if (raw === null) return;
    const held = createOrderDraftSchema.safeParse(parseJson(raw));
    if (!held.success || held.data.draftId === draftId) storage.removeItem(key);
}

/** The stored text as JSON, or undefined when it is not JSON (the schema then refuses it and it is deleted). */
function parseJson(raw: string): unknown {
    try {
        return JSON.parse(raw);
    } catch (err) {
        if (err instanceof SyntaxError) return undefined;
        throw err;
    }
}

/** Delete the draft whose create key is `idempotencyKey`, whichever shop it is of: its order was made. */
export function clearCreateOrderDraftOf(storage: Storage, idempotencyKey: string): void {
    for (const key of Object.keys(storage)) {
        if (!key.startsWith(CREATE_ORDER_DRAFT_PREFIX)) continue;
        const held = createOrderDraftSchema.safeParse(parseJson(storage.getItem(key) ?? ""));
        if (held.success && held.data.idempotencyKey === idempotencyKey) storage.removeItem(key);
    }
}
