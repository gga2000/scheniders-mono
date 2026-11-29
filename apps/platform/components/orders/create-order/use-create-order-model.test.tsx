import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateOrderInput } from "@/types/order";
import type { VoiceOrder } from "@/lib/voice/order-from-voice";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
const shop = vi.hoisted(() => ({ products: [] as unknown[] }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: shop.products }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, locale: "ar" }) }));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ success: true })) }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
const fetched = vi.hoisted(() => ({ authedFetch: vi.fn() }));
vi.mock("@/lib/authed-fetch", () => fetched);

import { useCreateOrderModel } from "./use-create-order-model";
import { NO_FILL } from "./fill-effect";

/**
 * Audit R2 N1: a lost response followed by a second press of Create must not
 * make a second order. Both presses send one idempotency key, which
 * create_order_atomic replays; a fresh form gets a fresh key.
 */
describe("create order idempotency key", () => {
    const filled = {
        customer_name: "Ali",
        items: [{ product_id: "p1", name: "Shirt", price: 10000, quantity: 1 }],
    };

    it("sends the same key on a retry and a new key after the form resets", async () => {
        const sent: CreateOrderInput[] = [];
        const onCreate = vi.fn(async (o: CreateOrderInput) => {
            sent.push(o);
            return sent.length === 1 ? { success: false, error: "network" } : { success: true };
        });
        const { result } = renderHook(() =>
            useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate, initialData: filled }),
        );
        act(() => result.current.handleOrderTypeChange("shop"));

        await act(async () => { await result.current.handleCreate(); });
        await act(async () => { await result.current.handleCreate(); });
        expect(sent).toHaveLength(2);
        expect(sent[0].idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
        expect(sent[1].idempotency_key).toBe(sent[0].idempotency_key);

        act(() => result.current.resetForm());
        act(() => {
            result.current.handleOrderTypeChange("shop");
            result.current.setFormData((f) => ({ ...f, ...filled }));
        });
        await act(async () => { await result.current.handleCreate(); });
        expect(sent).toHaveLength(3);
        expect(sent[2].idempotency_key).not.toBe(sent[0].idempotency_key);
    });
});

/**
 * Store walkthrough 2026-11-16: the picker's open-time "now" was sent as the
 * order date, so every order was back-dated to when the form opened and its
 * history showed a date edit. Only a date the merchant picks is sent.
 */
describe("create order date", () => {
    const filled = {
        customer_name: "Ali",
        items: [{ product_id: "p1", name: "Shirt", price: 10000, quantity: 1 }],
    };

    it("sends no date unless the merchant picked one", async () => {
        const sent: CreateOrderInput[] = [];
        const onCreate = vi.fn(async (o: CreateOrderInput) => { sent.push(o); return { success: false, error: "x" }; });
        const { result } = renderHook(() =>
            useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate, initialData: filled }),
        );
        act(() => result.current.handleOrderTypeChange("shop"));
        await act(async () => { await result.current.handleCreate(); });
        expect(sent[0].custom_created_at).toBeUndefined();

        const picked = "2026-11-10T09:00:00.000Z";
        act(() => result.current.setCustomCreatedAt(picked));
        await act(async () => { await result.current.handleCreate(); });
        expect(sent[1].custom_created_at).toBe(picked);
    });
});

/**
 * «احجي الطلب»: what Gemini heard fills the customer fields. A field it did
 * not hear keeps what the merchant typed, and spoken notes go after typed ones.
 */
describe("voice order fill", () => {
    const heard = (data: VoiceOrder, status = 200) =>
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data }), { status }));
    const empty: VoiceOrder = {
        customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "",
        internal_notes: "", payment: "", delivery: "", source: "", items: [],
    };

    function open() {
        return renderHook(() =>
            useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate: vi.fn(), initialData: { customer_name: "", notes: "قطعة وحدة" } }),
        );
    }

    it("fills what it heard and keeps what it did not", async () => {
        const { result } = open();
        act(() => result.current.setFormData((f) => ({ ...f, secondary_phone: "07801112222" })));
        heard({ ...empty, customer_name: "حيدر كاظم", phone: "07701234567", city: "بغداد", address: "الكرادة قرب جامع الأورفلي", notes: "اتصلوا بعد العصر" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"], { type: "audio/webm" })); });

        const sent = fetched.authedFetch.mock.calls.at(-1);
        expect(sent?.[0]).toBe("/api/orders/analyze-voice");
        expect((sent?.[1]?.body as FormData).get("audio")).toBeInstanceOf(Blob);
        const f = result.current.formData;
        expect(f.customer_name).toBe("حيدر كاظم");
        expect(f.phone).toBe("07701234567");
        expect(f.secondary_phone).toBe("07801112222");
        expect(f.city).toBe("بغداد");
        expect(f.address_details).toBe("الكرادة قرب جامع الأورفلي");
        expect(f.notes).toBe("قطعة وحدة اتصلوا بعد العصر");
        expect(result.current.voiceFilled).toBe(true);
        expect(result.current.isAnalyzingVoice).toBe(false);
        expect(toasts.success).toHaveBeenCalledWith("voice.order.filled");
    });

    it("picks the products said and sets payment, delivery time, source and staff notes", async () => {
        shop.products = [
            { id: "p1", name: "تيشيرت قطن", price: 15000, is_archived: false, is_supply: false, variants: [
                { id: "v1", product_id: "p1", name: "M / أسود", price: 16000, stock_quantity: 3 },
                { id: "v2", product_id: "p1", name: "L / أسود", stock_quantity: 3 },
            ] },
            { id: "p2", name: "كاب", short_name: "كاب أسود", price: 8000, is_archived: false, is_supply: false },
            { id: "p3", name: "كرتون", price: 0, is_archived: false, is_supply: true },
        ];
        const { result } = open();
        heard({ ...empty, items: [{ ref: 2, quantity: 2 }, { ref: 3, quantity: 1 }], payment: "prepaid", delivery: "evening", source: "tiktok", internal_notes: "زبون قديم" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });

        const body = fetched.authedFetch.mock.calls.at(-1)?.[1]?.body as FormData;
        expect(JSON.parse(String(body.get("catalogue")))).toEqual(["تيشيرت قطن - M / أسود", "تيشيرت قطن - L / أسود", "كاب (كاب أسود)"]);
        const f = result.current.formData;
        expect(f.items.map((item) => [item.product_id, item.variant_id, item.name, item.price, item.quantity])).toEqual([
            ["p1", "v2", "تيشيرت قطن", 15000, 2],
            ["p2", undefined, "كاب أسود", 8000, 1],
        ]);
        expect([f.payment_status, f.delivery_slot, f.source, f.internal_notes]).toEqual(["prepaid", "evening", "tiktok", "زبون قديم"]);
        expect(result.current.autoFill.fields).toEqual(["source", "payment_status", "delivery_slot", "items", "internal_notes"]);

        // Saying it again does not add the same products twice.
        heard({ ...empty, items: [{ ref: 2, quantity: 2 }] });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.items).toHaveLength(2);
        shop.products = [];
    });

    it("warns and changes nothing when no order was heard", async () => {
        const { result } = open();
        heard(empty);
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.warning).toHaveBeenCalledWith("voice.order.nothing");
        expect(result.current.formData.customer_name).toBe("");
        expect(result.current.voiceFilled).toBe(false);
    });

    it("says the day's tries are used up on 429", async () => {
        const { result } = open();
        fetched.authedFetch.mockResolvedValueOnce(new Response("{}", { status: 429 }));
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenCalledWith("voice.order.limit");
        expect(result.current.isAnalyzingVoice).toBe(false);
    });

    it("says it could not read the recording on a server failure", async () => {
        const { result } = open();
        fetched.authedFetch.mockResolvedValueOnce(new Response("{}", { status: 502 }));
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenCalledWith("voice.order.failed");
    });

    it("fills a phone heard a digit short with what is wrong under it, and warns instead of saying it is filled", async () => {
        toasts.success.mockClear();
        toasts.warning.mockClear();
        const { result } = open();
        heard({ ...empty, customer_name: "حيدر", phone: "0770123456" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.phone).toBe("0770123456");
        expect(result.current.errors.phone).toBe("orders.create.readPhoneShort");
        expect(toasts.warning).toHaveBeenCalledWith("orders.create.fillPhoneCheck");
        expect(toasts.success).not.toHaveBeenCalled();
    });

    it("says only to check a second number that is not a mobile: it does not stop the order", async () => {
        toasts.success.mockClear();
        toasts.warning.mockClear();
        const { result } = open();
        heard({ ...empty, customer_name: "حيدر", phone: "07701234567", secondary_phone: "078011122223" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.errors.phone).toBeUndefined();
        expect(result.current.errors.secondary_phone).toBe("orders.create.readPhoneLong");
        expect(toasts.warning).toHaveBeenCalledWith("orders.create.fillSecondPhoneCheck");
        expect(toasts.warning).not.toHaveBeenCalledWith("orders.create.fillPhoneCheck");
        expect(toasts.success).not.toHaveBeenCalled();
    });
});

/**
 * The chat screenshot (A11): the server reads it with the store's own
 * products and the form fills like «احجي الطلب». A3b: a phone that is not an
 * Iraqi mobile (07700000003 read as 0770000003) is never filled as if right.
 */
describe("chat screenshot fill", () => {
    const nothing: ScreenshotOrder = {
        customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "",
        payment: "", delivery: "", source: "", lines: [], phone_issue: null, secondary_phone_issue: null,
    };
    const shirtL = {
        product_id: "shirt", variant_id: "l", variant_name: "L", name: "تيشيرت قطن أسود",
        price: 17000, quantity: 2, image_url: "", tag_color: "#22c55e", is_open_box: false,
    };
    const answered = (data: unknown) =>
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data }), { status: 200 }));

    function open() {
        return renderHook(() =>
            useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate: vi.fn(), initialData: { customer_name: "", notes: "قطعة وحدة" } }),
        );
    }
    async function upload(model: { current: ReturnType<typeof useCreateOrderModel> }) {
        const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], "chat.jpg", { type: "image/jpeg" });
        const change = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;
        await act(async () => { await model.current.handleImageUpload(change); });
    }

    beforeEach(() => {
        toasts.success.mockClear();
        toasts.warning.mockClear();
        toasts.error.mockClear();
    });

    it("fills the customer, the products the chat names, payment, delivery time, the app and notes", async () => {
        const { result } = open();
        const read = {
            ...nothing, customer_name: "زينب علي", phone: "07700000003", city: "بغداد", address: "الكرادة قرب ساحة الواثق",
            notes: "اللون الأسود", payment: "prepaid", delivery: "evening", source: "whatsapp", lines: [shirtL],
        };
        answered(read);
        await upload(result);

        const sent = fetched.authedFetch.mock.calls.at(-1);
        expect(sent?.[0]).toBe("/api/orders/analyze-image");
        const body = sent?.[1]?.body as FormData;
        expect(body.get("image")).toBeInstanceOf(File);
        // The server builds the store's list itself; the browser sends none.
        expect(body.get("catalogue")).toBeNull();
        const f = result.current.formData;
        expect([f.customer_name, f.phone, f.city, f.address_details, f.notes]).toEqual(["زينب علي", "07700000003", "بغداد", "الكرادة قرب ساحة الواثق", "قطعة وحدة اللون الأسود"]);
        expect([f.payment_status, f.delivery_slot, f.source]).toEqual(["prepaid", "evening", "whatsapp"]);
        expect(f.items).toEqual([shirtL]);
        expect(result.current.errors.phone).toBeUndefined();
        expect(result.current.autoFill.source).toBe("image");
        expect(result.current.autoFill.fields).toEqual(expect.arrayContaining(["customer_name", "phone", "items", "notes"]));
        expect(toasts.warning).not.toHaveBeenCalled();

        // The same chat read again adds no product and no note twice.
        answered(read);
        await upload(result);
        expect(result.current.formData.items).toEqual([shirtL]);
        expect(result.current.formData.notes).toBe("قطعة وحدة اللون الأسود");
    });

    it("fills a phone that is not an Iraqi mobile with what is wrong under it, and says to fix it", async () => {
        const { result } = open();
        answered({ ...nothing, customer_name: "زينب علي", phone: "0770000003", phone_issue: "too_short", secondary_phone: "077012345678", secondary_phone_issue: "too_long" });
        await upload(result);
        expect(result.current.formData.phone).toBe("0770000003");
        expect(result.current.errors.phone).toBe("orders.create.readPhoneShort");
        expect(result.current.errors.secondary_phone).toBe("orders.create.readPhoneLong");
        expect(toasts.warning).toHaveBeenCalledWith("orders.create.fillPhoneCheck");

        // Typing the right number clears the line.
        act(() => result.current.updateField("phone", "07700000003"));
        expect(result.current.errors.phone).toBeUndefined();
    });

    it("«مسح» takes the fill's phone lines and its light with the fields", async () => {
        const { result } = open();
        answered({ ...nothing, customer_name: "زينب علي", phone: "0770000003", phone_issue: "too_short", secondary_phone: "077012345678", secondary_phone_issue: "too_long" });
        await upload(result);
        expect(result.current.errors.phone).toBe("orders.create.readPhoneShort");
        expect(result.current.autoFill.run).toBeGreaterThan(0);

        act(() => result.current.handleClearFields());
        expect([result.current.formData.phone, result.current.formData.secondary_phone]).toEqual(["", ""]);
        expect(result.current.errors).toEqual({});
        expect(result.current.autoFill).toEqual(NO_FILL);
    });

    it("keeps a mobile already in the field when the number read is not one, and says so", async () => {
        const { result } = renderHook(() =>
            useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate: vi.fn(), initialData: { phone: "07701234567", secondary_phone: "07801112222" } }),
        );
        answered({ ...nothing, customer_name: "زينب علي", phone: "0770123456", phone_issue: "too_short", secondary_phone: "078011122223", secondary_phone_issue: "too_long" });
        await upload(result);
        const f = result.current.formData;
        expect([f.customer_name, f.phone, f.secondary_phone]).toEqual(["زينب علي", "07701234567", "07801112222"]);
        expect(result.current.errors.phone).toBeUndefined();
        expect(result.current.errors.secondary_phone).toBeUndefined();
        expect(result.current.autoFill.fields).not.toContain("phone");
        expect(toasts.warning).toHaveBeenCalledWith("orders.create.fillPhoneKept");
        expect(toasts.warning).toHaveBeenCalledTimes(1);

        // A number read that is a mobile still replaces the one there.
        answered({ ...nothing, phone: "07809998877" });
        await upload(result);
        expect(result.current.formData.phone).toBe("07809998877");
    });

    it("says only to check the second number when the main one is right", async () => {
        const { result } = open();
        answered({ ...nothing, customer_name: "زينب علي", phone: "07700000003", secondary_phone: "077012345678", secondary_phone_issue: "too_long" });
        await upload(result);
        expect(result.current.errors.phone).toBeUndefined();
        expect(result.current.errors.secondary_phone).toBe("orders.create.readPhoneLong");
        expect(toasts.warning).toHaveBeenCalledWith("orders.create.fillSecondPhoneCheck");
        expect(toasts.warning).not.toHaveBeenCalledWith("orders.create.fillPhoneCheck");
    });

    it("says nothing was found when the chat holds no order, and changes nothing", async () => {
        const { result } = open();
        const before = result.current.formData;
        answered({ ...nothing, source: "whatsapp" });
        await upload(result);
        expect(toasts.warning).toHaveBeenCalledWith("orders.create.noDataInImage");
        expect(result.current.formData).toEqual(before);
    });

    it("says it could not read the image when the server fails or answers something else", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        const { result } = open();
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: "Failed to analyze image" }), { status: 502 }));
        await upload(result);
        answered("not an order");
        await upload(result);
        expect(toasts.error).toHaveBeenCalledTimes(2);
        expect(toasts.error).toHaveBeenCalledWith("orders.create.analyzeFailed");
        expect(result.current.formData.customer_name).toBe("");
        expect(result.current.isAnalyzingImage).toBe(false);
        logged.mockRestore();
    });
});
