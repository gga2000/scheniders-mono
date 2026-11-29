import { describe, expect, it } from "vitest";
import { toOmsGovernorateCode } from "@scheniders/shared";
import { OrderSchema } from "@/lib/schemas";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";
import { BULK_INTERNAL_NOTE, bulkOrderInput, bulkRowGaps, bulkRowRead, bulkRowWarnings, isBulkRowReady, newBulkRow } from "./bulk-upload-rows";

const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key);

const read: ScreenshotOrder = {
    customer_name: "زينب علي",
    phone: "07700000003",
    secondary_phone: "",
    city: "بغداد",
    address: "الكرادة قرب ساحة الواثق",
    notes: "اللون الأسود",
    payment: "",
    delivery: "evening",
    source: "",
    lines: [
        { product_id: "shirt", variant_id: "l", variant_name: "L", name: "تيشيرت قطن أسود", price: 17000, quantity: 2, image_url: "", tag_color: "#22c55e", is_open_box: false },
        { product_id: "bag", name: "حقيبة ظهر جلد", price: 45000, quantity: 1, image_url: "bag.jpg", tag_color: "#22c55e", is_open_box: false },
    ],
    phone_issue: null,
    secondary_phone_issue: null,
};

const row = (change: Partial<ScreenshotOrder> = {}) => bulkRowRead(newBulkRow("r1", "blob:1", "key-1"), { ...read, ...change });

describe("bulk upload rows", () => {
    it("is not ready before its screenshot is read", () => {
        const waiting = newBulkRow("r1", "blob:1", "key-1");
        expect(waiting).toMatchObject({ status: "pending", lines: [], idempotency_key: "key-1" });
        expect(isBulkRowReady(waiting, {})).toBe(false);
    });

    it("is ready once read with a name, an Iraqi mobile and a product", () => {
        const ready = row();
        expect(ready.status).toBe("success");
        expect(bulkRowGaps(t, ready)).toEqual({});
        expect(isBulkRowReady(ready, bulkRowGaps(t, ready))).toBe(true);
    });

    it("says what is missing, the phone the way New Order says it", () => {
        expect(bulkRowGaps(t, row({ customer_name: " ", phone: "", lines: [] }))).toEqual({
            customer_name: "orders.create.errName",
            phone: "orders.create.errPhone",
            lines: "orders.bulk.noProducts",
        });
        const short = row({ phone: "0770000003" });
        expect(bulkRowGaps(t, short)).toEqual({ phone: 'orders.create.readPhoneShort {"count":1}' });
        expect(isBulkRowReady(short, bulkRowGaps(t, short))).toBe(false);
        // The merchant types the number in Arabic digits with spaces: it is read as the mobile it is.
        expect(bulkRowGaps(t, { ...short, phone: "٠٧٧٠ ٠٠٠ ٠٠٠٣" })).toEqual({});
    });

    it("asks for the governorate and the address, as New Order does for a delivery order", () => {
        const nowhere = row({ city: "", address: "  " });
        expect(bulkRowGaps(t, nowhere)).toEqual({ city: "orders.create.errCity", address: "orders.create.errAddress" });
        expect(isBulkRowReady(nowhere, bulkRowGaps(t, nowhere))).toBe(false);
        // A place that is no governorate is not one either: the order would get no governorate code.
        expect(bulkRowGaps(t, row({ city: "xyz" }))).toEqual({ city: "orders.create.errCity" });
    });

    it("sends the governorate by the name New Order's list stores, so the order gets its code", () => {
        const najaf = row({ city: "النجف الاشرف" });
        expect(bulkRowGaps(t, najaf)).toEqual({});
        expect(bulkOrderInput(najaf).city).toBe("النجف");
        expect(toOmsGovernorateCode(bulkOrderInput(najaf).city ?? "")).toBe("NJF");
    });

    it("says in amber that a second number is not a mobile, and still makes the order", () => {
        const second = row({ secondary_phone: "077012345678" });
        expect(bulkRowWarnings(t, second)).toEqual({ secondary_phone: 'orders.create.readPhoneLong {"count":1}' });
        expect(bulkRowGaps(t, second)).toEqual({});
        expect(isBulkRowReady(second, bulkRowGaps(t, second))).toBe(true);
        expect(bulkRowWarnings(t, row({ secondary_phone: "" }))).toEqual({});
        expect(bulkRowWarnings(t, row({ secondary_phone: "+964 780 111 2222" }))).toEqual({});
    });

    it("makes the order the products read, priced at their subtotal, that the order rules accept", () => {
        const order = bulkOrderInput({ ...row(), phone: "0770 000 0003", secondary_phone: "+964 780 111 2222" });
        expect(order).toMatchObject({
            customer_name: "زينب علي",
            phone: "07700000003",
            secondary_phone: "07801112222",
            city: "بغداد",
            address_details: "الكرادة قرب ساحة الواثق",
            notes: "اللون الأسود",
            internal_notes: BULK_INTERNAL_NOTE,
            items: read.lines,
            price: 2 * 17000 + 45000,
            discount_amount: 0,
            delivery_fee: 0,
            status: "new",
            source: "whatsapp",
            payment_status: "cod",
            delivery_slot: "evening",
            idempotency_key: "key-1",
        });
        expect(OrderSchema.safeParse(order).success).toBe(true);
    });

    it("keeps the app and payment read, and sends no delivery time or second number that was not read", () => {
        const order = bulkOrderInput(row({ source: "tiktok", payment: "prepaid", delivery: "" }));
        expect([order.source, order.payment_status]).toEqual(["tiktok", "prepaid"]);
        expect(order).not.toHaveProperty("delivery_slot");
        expect(order.secondary_phone).toBeUndefined();
    });
});
