import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CreateOrderInput } from "@/types/order";
import type { VoiceOrder } from "@/lib/voice/order-from-voice";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
const shop = vi.hoisted(() => ({ products: [] as unknown[] }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: shop.products }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, p?: Record<string, string>) => (p ? `${k} ${JSON.stringify(p)}` : k), locale: "ar" }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ success: true })) }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
const fetched = vi.hoisted(() => ({ authedFetch: vi.fn() }));
vi.mock("@/lib/authed-fetch", () => fetched);

import { useCreateOrderModel } from "./use-create-order-model";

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
        heard({ ...empty, items: [{ ref: 2, quantity: 2 }, { ref: 3, quantity: 1 }], payment: "cod", delivery: "evening", source: "tiktok", internal_notes: "زبون قديم" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });

        const body = fetched.authedFetch.mock.calls.at(-1)?.[1]?.body as FormData;
        expect(JSON.parse(String(body.get("catalogue")))).toEqual(["تيشيرت قطن - M / أسود", "تيشيرت قطن - L / أسود", "كاب (كاب أسود)"]);
        const f = result.current.formData;
        expect(f.items.map((item) => [item.product_id, item.variant_id, item.name, item.price, item.quantity])).toEqual([
            ["p1", "v2", "تيشيرت قطن", 15000, 2],
            ["p2", undefined, "كاب أسود", 8000, 1],
        ]);
        expect([f.payment_status, f.delivery_slot, f.source, f.internal_notes]).toEqual(["cod", "evening", "tiktok", "زبون قديم"]);
        expect(result.current.autoFill.fields).toEqual(["source", "payment_status", "delivery_slot", "items", "internal_notes"]);

        // Saying it again does not add the same products twice, and says nothing changed.
        heard({ ...empty, items: [{ ref: 2, quantity: 2 }] });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.items).toHaveLength(2);
        expect(toasts.warning).toHaveBeenLastCalledWith("voice.order.unchanged");

        // Audit E-08: "3 of" a product already in the order sets it to 3, and the toast says filled.
        toasts.success.mockClear();
        heard({ ...empty, items: [{ ref: 3, quantity: 3 }] });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.items.map((item) => [item.product_id, item.quantity])).toEqual([["p1", 2], ["p2", 3]]);
        expect(result.current.autoFill.fields).toEqual(["items"]);
        expect(toasts.success).toHaveBeenCalledWith("voice.order.filled");

        // Saying that product again with no number keeps the 3, and says nothing changed.
        heard({ ...empty, items: [{ ref: 3, quantity: null }] });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.items.map((item) => [item.product_id, item.quantity])).toEqual([["p1", 2], ["p2", 3]]);
        expect(toasts.warning).toHaveBeenLastCalledWith("voice.order.unchanged");
        shop.products = [];
    });

    /**
     * Audit E-03: a misheard «مو مدفوع» used to set "prepaid", which makes the
     * cash to collect 0. Voice only asks; the merchant's press sets it, and
     * saying the order again never sets it either.
     */
    it("asks before it sets prepaid, and never sets it on a second run", async () => {
        const { result } = open();
        heard({ ...empty, customer_name: "حيدر", payment: "prepaid" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.payment_status).toBe("cod");
        expect(result.current.prepaidHeard).toBe(true);
        expect(result.current.autoFill.fields).toEqual(["customer_name"]);

        // The merchant picks cash on delivery: the question is answered.
        act(() => result.current.updateField("payment_status", "cod"));
        expect(result.current.prepaidHeard).toBe(false);

        // Saying it again asks again, and still does not set it.
        heard({ ...empty, payment: "prepaid" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.payment_status).toBe("cod");
        expect(result.current.prepaidHeard).toBe(true);
        // Nothing else was heard: the toast asks the one thing, it does not say filled.
        expect(toasts.warning).toHaveBeenLastCalledWith("voice.order.prepaidConfirm");

        act(() => result.current.confirmPrepaidHeard());
        expect(result.current.formData.payment_status).toBe("prepaid");
        expect(result.current.prepaidHeard).toBe(false);
    });

    it("fills cash on delivery by itself, over a prepaid the form had", async () => {
        const { result } = open();
        act(() => result.current.updateField("payment_status", "prepaid"));
        heard({ ...empty, payment: "cod" });
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(result.current.formData.payment_status).toBe("cod");
        expect(result.current.autoFill.fields).toEqual(["payment_status"]);
    });

    it("warns and changes nothing when no order was heard", async () => {
        const { result } = open();
        heard(empty);
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.warning).toHaveBeenCalledWith("voice.order.nothing");
        expect(result.current.formData.customer_name).toBe("");
        expect(result.current.voiceFilled).toBe(false);
    });

    it("says the day's tries are used up on 429, with the store's own allowance", async () => {
        const { result } = open();
        fetched.authedFetch.mockResolvedValueOnce(new Response("{}", { status: 429 }));
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenCalledWith('voice.order.limit {"n":"100"}');
        expect(result.current.isAnalyzingVoice).toBe(false);

        // A trial store's first day has half.
        fetched.authedFetch.mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "X-RateLimit-Limit": "50" } }));
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenLastCalledWith('voice.order.limit {"n":"50"}');
    });

    it("says why when the Gemini budget refuses, not that the store's tries are used up", async () => {
        const { result } = open();
        const refused = (code: string, status: number) =>
            fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, code }), { status, headers: { "content-type": "application/json" } }));
        refused("gemini_store_day", 429);
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenLastCalledWith("aiReader.storeDay");
        refused("gemini_platform_day", 503);
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenLastCalledWith("aiReader.platformDay");
        refused("gemini_budget_unreadable", 503);
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenLastCalledWith("aiReader.unreadable");
    });

    it("says it could not read the recording on a server failure", async () => {
        const { result } = open();
        fetched.authedFetch.mockResolvedValueOnce(new Response("{}", { status: 502 }));
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenCalledWith("voice.order.failed");
    });
});
