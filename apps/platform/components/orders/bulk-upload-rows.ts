import type { CreateOrderInput, PickedOrderLine } from "@/types/order";
import { calculateTotal, normalizeIraqiPhone, phoneIssue } from "@/lib/order-utils";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";
import { readPhoneMessage } from "./create-order/read-phone-message";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Written on every order bulk upload makes, so the team knows it was read off a screenshot. */
export const BULK_INTERNAL_NOTE = "[AI رفع مجمع] تم استخراج البيانات تلقائياً";

/** One chat screenshot in bulk upload: what was read off it, as the merchant corrects it. */
export interface BulkRow {
    id: string;
    /** The screenshot's preview URL. */
    image: string;
    status: "pending" | "processing" | "success" | "error";
    /** Why the read, or the last try to create the order, failed. */
    error?: string;
    customer_name: string;
    phone: string;
    secondary_phone: string;
    city: string;
    address: string;
    notes: string;
    payment: ScreenshotOrder["payment"];
    delivery: ScreenshotOrder["delivery"];
    source: ScreenshotOrder["source"];
    /** The store's products the chat names, as New Order's picker would add them. */
    lines: PickedOrderLine[];
    /** The same for every try, so a retry after a lost answer cannot make the order twice. */
    idempotency_key: string;
}

/** A screenshot waiting to be read. */
export function newBulkRow(id: string, image: string, idempotencyKey: string): BulkRow {
    return {
        id,
        image,
        status: "pending",
        customer_name: "",
        phone: "",
        secondary_phone: "",
        city: "",
        address: "",
        notes: "",
        payment: "",
        delivery: "",
        source: "",
        lines: [],
        idempotency_key: idempotencyKey,
    };
}

/** The row with what the server read off its screenshot. */
export function bulkRowRead(row: BulkRow, read: ScreenshotOrder): BulkRow {
    return {
        ...row,
        status: "success",
        error: undefined,
        customer_name: read.customer_name,
        phone: read.phone,
        secondary_phone: read.secondary_phone,
        city: read.city,
        address: read.address,
        notes: read.notes,
        payment: read.payment,
        delivery: read.delivery,
        source: read.source,
        lines: read.lines,
    };
}

/** What keeps a row from becoming an order, by field. */
export type BulkRowGaps = Partial<Record<"customer_name" | "phone" | "lines", string>>;

/**
 * What keeps a read row from becoming an order, by the rules the order is
 * checked against on create: a customer name, an Iraqi mobile (what is wrong
 * with the number, as New Order says it under the phone) and at least one of
 * the store's products. Empty when nothing is missing.
 */
export function bulkRowGaps(t: Translate, row: BulkRow): BulkRowGaps {
    const phone = normalizeIraqiPhone(row.phone);
    const phoneGap = phone ? readPhoneMessage(t, phone, phoneIssue(phone)) : t("orders.create.errPhone");
    return {
        ...(row.customer_name.trim() ? {} : { customer_name: t("orders.create.errName") }),
        ...(phoneGap ? { phone: phoneGap } : {}),
        ...(row.lines.length > 0 ? {} : { lines: t("orders.bulk.noProducts") }),
    };
}

/** A row that was read and lacks nothing, so Create makes its order. */
export function isBulkRowReady(row: BulkRow, gaps: BulkRowGaps): boolean {
    return row.status === "success" && Object.keys(gaps).length === 0;
}

/**
 * The order a ready row makes: the products read at their own prices, no
 * discount and no delivery fee (New Order's defaults), so `price` is the
 * lines' subtotal. It starts as a new order for the team to confirm.
 */
export function bulkOrderInput(row: BulkRow): CreateOrderInput {
    const secondary = normalizeIraqiPhone(row.secondary_phone);
    return {
        customer_name: row.customer_name.trim(),
        phone: normalizeIraqiPhone(row.phone),
        secondary_phone: secondary || undefined,
        city: row.city,
        address_details: row.address,
        items: row.lines,
        notes: row.notes,
        internal_notes: BULK_INTERNAL_NOTE,
        price: calculateTotal(row.lines),
        discount_amount: 0,
        delivery_fee: 0,
        is_shop_order: false,
        status: "new",
        source: row.source || "whatsapp",
        priority: "normal",
        payment_status: row.payment || "cod",
        ...(row.delivery ? { delivery_slot: row.delivery } : {}),
        is_return: false,
        is_replacement: false,
        is_archived: false,
        order_id: "",
        idempotency_key: row.idempotency_key,
    };
}
