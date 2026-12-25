import { beforeEach, describe, expect, it } from "vitest";
import {
    CREATE_ORDER_DRAFT_PREFIX,
    CREATE_ORDER_DRAFT_TTL_MS,
    clearCreateOrderDraft,
    clearCreateOrderDraftIf,
    createOrderDraftKey,
    draftHasContent,
    readCreateOrderDraft,
    writeCreateOrderDraft,
    type CreateOrderDraft,
} from "./create-order-draft";

/** A Storage the tests can read back, without jsdom. */
class MemoryStorage implements Storage {
    private items = new Map<string, string>();
    get length() { return this.items.size; }
    clear() { this.items.clear(); }
    getItem(key: string) { return this.items.get(key) ?? null; }
    key(index: number) { return [...this.items.keys()][index] ?? null; }
    removeItem(key: string) { this.items.delete(key); }
    setItem(key: string, value: string) { this.items.set(key, value); }
}

const NOW = Date.UTC(2026, 11, 5, 7, 30);
const KEY = createOrderDraftKey("tenant-1", "user-1");

function draft(over: Partial<CreateOrderDraft> = {}, form: Partial<CreateOrderDraft["form"]> = {}): CreateOrderDraft {
    return {
        v: 1,
        savedAt: NOW - 60_000,
        idempotencyKey: "0b7c2f8e-0000-4000-8000-000000000001",
        orderType: "delivery",
        takeKind: "staff",
        takenBy: "",
        takePricing: "free",
        form: {
            customer_name: "حيدر",
            phone: "07701234567",
            secondary_phone: "",
            city: "بغداد",
            address_details: "الكرادة",
            items: [{ product_id: "p1", name: "Envoy", price: 24000, quantity: 1 }],
            notes: "",
            internal_notes: "",
            delivery_slot: "evening",
            is_gift: false,
            payment_status: "cod",
            source: "whatsapp",
            order_id: "",
            ...form,
        },
        discount: 0,
        deliveryFee: 5000,
        includeDeliveryFee: false,
        pickedCreatedAt: null,
        ...over,
    };
}

let storage: MemoryStorage;
beforeEach(() => {
    storage = new MemoryStorage();
});

describe("create order draft", () => {
    it("reads back what was written, as typed", () => {
        writeCreateOrderDraft(storage, KEY, draft());
        expect(readCreateOrderDraft(storage, KEY, NOW)).toEqual(draft());
    });

    it("keys one draft per shop and person, under the prefix sign-out deletes", () => {
        expect(KEY.startsWith(CREATE_ORDER_DRAFT_PREFIX)).toBe(true);
        expect(createOrderDraftKey("tenant-1", "user-2")).not.toBe(KEY);
        expect(createOrderDraftKey("tenant-2", "user-1")).not.toBe(KEY);
    });

    it("keeps a line's weight, note and offer", () => {
        const storage = new MemoryStorage();
        const line = { product_id: "p1", name: "بن", price: 3000, quantity: 1, unit: "kg", unit_step: 0.25, note: "مطحون ناعم", offer: { source: "deal" as const, id: "o1", placement: "confirm_helper" as const, name: "عرض" }, added_after_order: "2026-12-25" };
        writeCreateOrderDraft(storage, KEY, draft({}, { items: [line] }));
        expect(readCreateOrderDraft(storage, KEY, NOW)?.form.items).toEqual([line]);
    });

    it("keeps a house-store test order a test", () => {
        writeCreateOrderDraft(storage, KEY, draft({}, { is_test: true }));
        expect(readCreateOrderDraft(storage, KEY, NOW)?.form.is_test).toBe(true);
    });

    it("does not keep a form with nothing typed, and deletes the stored one when the merchant erased it", () => {
        const blank = draft({}, { customer_name: " ", phone: "", city: "", address_details: "", items: [] });
        expect(draftHasContent(blank)).toBe(false);
        writeCreateOrderDraft(storage, KEY, blank);
        expect(storage.getItem(KEY)).toBeNull();

        writeCreateOrderDraft(storage, KEY, draft());
        writeCreateOrderDraft(storage, KEY, blank);
        expect(storage.getItem(KEY)).toBeNull();
    });

    it("counts one picked product or one typed field as content", () => {
        expect(draftHasContent(draft({}, { customer_name: "", phone: "", city: "", address_details: "" }))).toBe(true);
        expect(draftHasContent(draft({}, { customer_name: "", phone: "", city: "", address_details: "", items: [], internal_notes: "اتصل بعد العصر" }))).toBe(true);
    });

    it("drops a draft older than a day", () => {
        writeCreateOrderDraft(storage, KEY, draft({ savedAt: NOW - CREATE_ORDER_DRAFT_TTL_MS - 1 }));
        expect(readCreateOrderDraft(storage, KEY, NOW)).toBeNull();
        expect(storage.getItem(KEY)).toBeNull();
    });

    it("drops a stored value it cannot read instead of half-restoring it", () => {
        storage.setItem(KEY, "{not json");
        expect(readCreateOrderDraft(storage, KEY, NOW)).toBeNull();
        expect(storage.getItem(KEY)).toBeNull();

        storage.setItem(KEY, JSON.stringify({ ...draft(), v: 2 }));
        expect(readCreateOrderDraft(storage, KEY, NOW)).toBeNull();
        expect(storage.getItem(KEY)).toBeNull();

        storage.setItem(KEY, JSON.stringify({ ...draft(), form: { ...draft().form, items: [{ name: "x" }] } }));
        expect(readCreateOrderDraft(storage, KEY, NOW)).toBeNull();
    });

    it("clears", () => {
        writeCreateOrderDraft(storage, KEY, draft());
        clearCreateOrderDraft(storage, KEY);
        expect(readCreateOrderDraft(storage, KEY, NOW)).toBeNull();
    });
});

describe("clearCreateOrderDraftIf", () => {
    const A = "6f1d2a4e-3b7c-4d8e-9f00-0000000000aa";
    const B = "6f1d2a4e-3b7c-4d8e-9f00-0000000000bb";

    it("deletes the device copy only while it is still the saved draft", () => {
        const s = new MemoryStorage();
        writeCreateOrderDraft(s, KEY, draft({ draftId: B }));
        clearCreateOrderDraftIf(s, KEY, A); // the merchant started another order meanwhile
        expect(s.getItem(KEY)).not.toBeNull();
        clearCreateOrderDraftIf(s, KEY, B);
        expect(s.getItem(KEY)).toBeNull();
    });
});
