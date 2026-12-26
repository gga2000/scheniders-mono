import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GovernorateShippingConfig, LiveOffers } from "@scheniders/shared";
import type { CreateOrderInput, Order } from "@/types/order";
import type { VoiceOrder } from "@/lib/voice/order-from-voice";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";

vi.mock("@tanstack/react-query", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
const shop = vi.hoisted(() => ({ products: [] as unknown[] }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: shop.products }) }));
const prices = vi.hoisted(() => ({ shipping: null as GovernorateShippingConfig | null }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: prices.shipping }) }));
const typed = vi.hoisted(() => ({ known: true, adds: true, canChange: true, setAdds: vi.fn(async () => ({ success: true })) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => typed }));
const store = vi.hoisted(() => ({ live: undefined as LiveOffers | undefined, wanted: false }));
vi.mock("@/hooks/use-live-offers", () => ({
    useLiveOffers: ({ enabled }: { enabled: boolean }) => {
        store.wanted = enabled;
        return { live: enabled ? store.live : undefined, isError: false };
    },
}));
// Each line is its key; what it was filled with is read off the spy.
const lang = vi.hoisted(() => ({ t: vi.fn<(key: string, vars?: Record<string, string | number>) => string>((key) => key) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: lang.t, locale: "ar" }) }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
const waiting = vi.hoisted(() => ({ credit: 0 }));
vi.mock("@/hooks/use-customer-credit", () => ({
    useCreditCard: (phone: string, enabled: boolean) => ({ data: enabled && phone.replace(/\D/g, "").endsWith("7701234567") ? { left_iqd: waiting.credit } : undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ success: true })) }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
const fetched = vi.hoisted(() => ({ authedFetch: vi.fn() }));
vi.mock("@/lib/authed-fetch", () => fetched);

import { useCreateOrderModel } from "./use-create-order-model";
import { NO_FILL } from "./fill-effect";

// Vitest runs without globals here, so Testing Library cannot unmount on its
// own: each test's hook is unmounted when it ends. A hook left mounted kept
// rendering after the file's last test, once jsdom was gone (CI, 3 Dec 2026:
// "window is not defined" from react-dom after teardown).
afterEach(cleanup);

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

    it("says the form was already saved when its content changed since, and saves it as new with a new key", async () => {
        toasts.success.mockClear();
        const sent: CreateOrderInput[] = [];
        const onCreate = vi.fn(async (o: CreateOrderInput) => {
            sent.push(o);
            return sent.length === 1
                ? { success: false, error: "already", savedEarlier: { id: "o1", order_id: "7309" } as unknown as Order }
                : { success: true };
        });
        const onClose = vi.fn();
        const { result } = renderHook(() =>
            useCreateOrderModel({ open: true, onClose, onCreate, initialData: filled }),
        );
        act(() => result.current.handleOrderTypeChange("shop"));

        await act(async () => { await result.current.handleCreate(); });
        expect(result.current.savedEarlier).toEqual({ id: "o1", number: "7309" });
        expect(toasts.success).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(result.current.formData.customer_name).toBe("Ali");

        await act(async () => { await result.current.saveAsNewOrder(); });
        expect(sent[1].idempotency_key).not.toBe(sent[0].idempotency_key);
        expect(result.current.savedEarlier).toBeNull();
        expect(onClose).toHaveBeenCalled();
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

    it("«الصق رسالة» fills the form from the copied chat, and only asks about prepaid", async () => {
        const { result } = open();
        heard({ ...empty, customer_name: "زينب كاظم", phone: "07701234567", city: "بغداد", address: "الكرادة", payment: "prepaid" });
        await act(async () => { await result.current.handlePastedOrder("  زينب كاظم بغداد الكرادة 07701234567 محوّلة  "); });

        const sent = fetched.authedFetch.mock.calls.at(-1);
        expect(sent?.[0]).toBe("/api/orders/analyze-message");
        expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ message: "زينب كاظم بغداد الكرادة 07701234567 محوّلة", catalogue: [] });
        expect(result.current.formData).toMatchObject({ customer_name: "زينب كاظم", phone: "07701234567", city: "بغداد", payment_status: "cod" });
        expect(result.current.prepaidHeard).toBe(true);
        expect(result.current.autoFill.source).toBe("paste");
        expect(result.current.messageFilled).toBe(true);
        expect(result.current.voiceFilled).toBe(false);
        expect(toasts.success).toHaveBeenCalledWith("paste.order.filled");
    });

    it("a message with no order, or a very long one, changes nothing and says so", async () => {
        const { result } = open();
        heard(empty);
        await act(async () => { await result.current.handlePastedOrder("شلونك"); });
        expect(toasts.warning).toHaveBeenLastCalledWith("paste.order.nothing");
        const calls = fetched.authedFetch.mock.calls.length;
        await act(async () => { await result.current.handlePastedOrder("ا".repeat(4_001)); });
        expect(toasts.warning).toHaveBeenLastCalledWith("paste.order.tooLong");
        expect(fetched.authedFetch.mock.calls.length).toBe(calls);
        expect(result.current.messageFilled).toBe(false);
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
        lang.t.mockClear();
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenCalledWith("voice.order.limit");
        expect(lang.t).toHaveBeenCalledWith("voice.order.limit", { n: "100" });
        expect(result.current.isAnalyzingVoice).toBe(false);

        // A trial store's first day has half.
        fetched.authedFetch.mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "X-RateLimit-Limit": "50" } }));
        lang.t.mockClear();
        await act(async () => { await result.current.handleVoiceOrder(new Blob(["x"])); });
        expect(toasts.error).toHaveBeenLastCalledWith("voice.order.limit");
        expect(lang.t).toHaveBeenCalledWith("voice.order.limit", { n: "50" });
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

    /** Audit C-02: a read the Gemini budget refused says why, not that the image could not be read. */
    it("says why when the Gemini budget refuses the read, and fills nothing", async () => {
        const { result } = open();
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, error: "x", code: "gemini_store_day" }), { status: 429 }));
        await upload(result);
        expect(toasts.error).toHaveBeenLastCalledWith("aiReader.storeDay");
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, error: "x", code: "gemini_platform_day" }), { status: 503 }));
        await upload(result);
        expect(toasts.error).toHaveBeenLastCalledWith("aiReader.platformDay");
        expect(result.current.formData.customer_name).toBe("");
        expect(result.current.autoFill).toEqual(NO_FILL);
        logged.mockRestore();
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

/**
 * Audit 2026-12-08: «إنشاء و جديد» set its flag and created in one click, so
 * the create read the old flag and closed the window. The choice now travels
 * with the call.
 */
describe("create and new", () => {
    const filled = {
        customer_name: "Ali",
        items: [{ product_id: "p1", name: "Shirt", price: 10000, quantity: 1 }],
    };

    it("keeps the window open on an empty form, and plain create closes it", async () => {
        const onCreate = vi.fn(async () => ({ success: true }));
        const onClose = vi.fn();
        const { result } = renderHook(() => useCreateOrderModel({ open: true, onClose, onCreate, initialData: filled }));
        act(() => result.current.handleOrderTypeChange("shop"));
        await act(async () => { await result.current.handleCreate(true); });
        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(onClose).not.toHaveBeenCalled();
        expect(result.current.formData.customer_name).toBe("");

        act(() => {
            result.current.handleOrderTypeChange("shop");
            result.current.setFormData((f) => ({ ...f, ...filled }));
        });
        await act(async () => { await result.current.handleCreate(); });
        expect(onCreate).toHaveBeenCalledTimes(2);
        expect(onClose).toHaveBeenCalled();
    });
});

/**
 * Ali 25 Dec: when the shop has set a delivery price, a typed order starts
 * with it switched on. It started off, so the driver collected less than the
 * store would charge for the same order.
 */
describe("the delivery a typed order carries", () => {
    const parcel = { customer_name: "Ali", city: "بغداد", items: [{ product_id: "p1", name: "Shirt", price: 10000, quantity: 1 }] };
    const form = (initialData: object = parcel, onCreate = vi.fn()) =>
        renderHook(() => useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate, initialData })).result;

    beforeEach(() => {
        prices.shipping = { default_rate: { fee_iqd: 8000 }, rates: { BG: { fee_iqd: 7000, free_threshold_iqd: 50000 } } };
        Object.assign(typed, { known: true, adds: true, canChange: true });
    });
    afterEach(() => {
        prices.shipping = null;
        store.live = undefined;
    });

    it("starts with the shop's own price for the governorate on it, moves with it, and is what gets saved", async () => {
        const onCreate = vi.fn<(order: CreateOrderInput) => Promise<{ success: boolean }>>(async () => ({ success: true }));
        const m = form({ ...parcel, phone: "07701234567", address_details: "العشار" }, onCreate);
        expect(m.current.includeDeliveryFee).toBe(true);
        expect(m.current.total).toBe(17000);
        act(() => m.current.updateField("city", "البصرة"));
        expect(m.current.deliveryFee).toBe(8000);
        expect(m.current.total).toBe(18000);
        await act(async () => { await m.current.handleCreate(); });
        expect(onCreate.mock.calls[0][0]).toMatchObject({ price: 10000, delivery_fee: 8000 });
    });

    it("comes off by itself where the store would deliver free", () => {
        const m = form();
        act(() => m.current.updateItem(0, "quantity", 5));
        expect(m.current.includeDeliveryFee).toBe(false);
        expect(m.current.total).toBe(50000);

        store.live = {
            rules: [{ id: "o1", scope: { kind: "store" }, condition: {}, reward: { kind: "free_delivery" }, isActive: true, startsAt: null, endsAt: null, combines: false }],
            groups: [],
        };
        expect(form().current.total).toBe(10000);
    });

    it("starts without in a shop that set no price, delivers free, or stopped adding it, and until its choice is known", () => {
        const startsWithout = () => {
            const m = form();
            expect(m.current.includeDeliveryFee).toBe(false);
            expect(m.current.total).toBe(10000);
            return m;
        };
        typed.known = false;
        startsWithout();
        Object.assign(typed, { known: true, adds: false });
        const m = startsWithout();
        expect(m.current.canStopDeliveryForAll).toBe(false);
        act(() => m.current.setIncludeDeliveryFee(true));
        expect(m.current.total).toBe(17000);

        typed.adds = true;
        prices.shipping = { default_rate: { fee_iqd: 0 } };
        startsWithout();
        prices.shipping = null;
        startsWithout();
    });

    it("starts the rest of an order already on its way without: that customer pays delivery there", () => {
        const m = form({ ...parcel, delivery_paid_elsewhere: true });
        expect(m.current.total).toBe(10000);
        act(() => m.current.setIncludeDeliveryFee(true));
        expect(m.current.total).toBe(17000);
    });

    it("is only on an order that is delivered", () => {
        const m = form();
        act(() => m.current.handleOrderTypeChange("shop"));
        expect(m.current.total).toBe(10000);
        act(() => m.current.handleOrderTypeChange("delivery"));
        expect(m.current.total).toBe(17000);
    });

    it("stays off once taken off, and then offers whoever may to stop it for every order", () => {
        const m = form();
        expect(m.current.canStopDeliveryForAll).toBe(false);
        act(() => m.current.setIncludeDeliveryFee(false));
        act(() => m.current.updateField("city", "البصرة"));
        expect(m.current.total).toBe(10000);
        expect(m.current.canStopDeliveryForAll).toBe(true);
        act(() => m.current.setIncludeDeliveryFee(true));
        expect(m.current.canStopDeliveryForAll).toBe(false);

        typed.canChange = false;
        const staff = form();
        act(() => staff.current.setIncludeDeliveryFee(false));
        expect(staff.current.canStopDeliveryForAll).toBe(false);
    });

    it("keeps the amount the merchant typed when the governorate changes, and starts a new form on the shop's rule", () => {
        const m = form();
        act(() => m.current.setDeliveryFee(3000));
        act(() => m.current.updateField("city", "البصرة"));
        expect(m.current.total).toBe(13000);
        act(() => m.current.setIncludeDeliveryFee(false));
        act(() => m.current.handleClearFields());
        expect(m.current.deliveryFee).toBe(8000);
        expect(m.current.includeDeliveryFee).toBe(true);
    });

    it("reads the shop's offers only while the form is open", () => {
        const view = renderHook(({ open }) => useCreateOrderModel({ open, onClose: vi.fn(), onCreate: vi.fn() }), { initialProps: { open: false } });
        expect(store.wanted).toBe(false);
        view.rerender({ open: true });
        expect(store.wanted).toBe(true);
    });

    describe("under a total typed by hand", () => {
        const products = (price: number) => ({ ...parcel, items: [{ product_id: "p1", name: "Shirt", price, quantity: 1 }] });

        it("the total stays what was agreed when the governorate is picked after it", () => {
            const m = form({ ...products(48000), city: "" });
            expect(m.current.total).toBe(56000);
            act(() => { m.current.agreeTotal(50000); });
            expect(m.current.total).toBe(50000);
            act(() => m.current.updateField("city", "بغداد"));
            expect(m.current.actualDeliveryFee).toBe(7000);
            expect(m.current.discount).toBe(5000);
            expect(m.current.total).toBe(50000);
        });

        it("the total stays when it takes the goods under the free delivery amount, or over it", () => {
            const under = form(products(60000));
            expect(under.current.total).toBe(60000);
            act(() => { under.current.agreeTotal(48000); });
            expect(under.current.actualDeliveryFee).toBe(7000);
            expect(under.current.total).toBe(48000);

            const over = form(products(48000));
            expect(over.current.total).toBe(55000);
            act(() => { over.current.agreeTotal(58000); });
            expect(over.current.actualDeliveryFee).toBe(0);
            expect(over.current.formData.items[0].price).toBe(58000);
            expect(over.current.total).toBe(58000);
        });

        it("the total moves again with the products, the discount and the delivery the merchant changes", () => {
            const m = form();
            act(() => { m.current.agreeTotal(15000); });
            expect(m.current.discount).toBe(2000);
            act(() => m.current.setIncludeDeliveryFee(false));
            expect(m.current.total).toBe(8000);
            act(() => m.current.setIncludeDeliveryFee(true));
            act(() => m.current.updateItem(0, "quantity", 2));
            expect(m.current.total).toBe(25000);
            act(() => m.current.updateField("city", "البصرة"));
            expect(m.current.total).toBe(26000);
        });

        it("the customer's credit comes off on top of what the products were agreed at", () => {
            waiting.credit = 3000;
            const m = form({ ...parcel, phone: "07701234567" });
            expect(m.current.total).toBe(14000);
            act(() => { m.current.agreeTotal(12000); });
            expect(m.current.total).toBe(12000);
            act(() => m.current.updateField("city", "البصرة"));
            expect(m.current.total).toBe(12000);
            waiting.credit = 0;
        });
    });
});

/** Sorry credit waiting on the typed number comes off by itself, apart from the discount staff give. */
describe("sorry credit in the New order form", () => {
    afterEach(() => { waiting.credit = 0; });

    const order = {
        customer_name: "Ali",
        phone: "07701234567",
        items: [{ product_id: "p1", name: "Shirt", price: 20000, quantity: 1 }],
    };
    const open = (initialData = order) => {
        const onCreate = vi.fn<(order: CreateOrderInput) => Promise<{ success: boolean }>>(async () => ({ success: true }));
        const { result } = renderHook(() => useCreateOrderModel({ open: true, onClose: vi.fn(), onCreate, initialData }));
        act(() => result.current.handleOrderTypeChange("shop"));
        return { result, onCreate };
    };

    it("takes it off after the discount and tells the server how much of it was credit", async () => {
        waiting.credit = 5000;
        const { result, onCreate } = open();
        act(() => result.current.setDiscount(2000));
        expect(result.current.total).toBe(13000);
        await act(async () => { await result.current.handleCreate(); });
        expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ price: 13000, discount_amount: 7000, credit_iqd: 5000 });
    });

    it("never takes more than the products", () => {
        waiting.credit = 50000;
        const { result } = open();
        expect(result.current.credit.applied).toBe(20000);
        expect(result.current.total).toBe(0);
    });

    it("leaves it on the number when staff say so, for that number only", async () => {
        waiting.credit = 5000;
        const { result, onCreate } = open();
        act(() => result.current.credit.toggle());
        expect(result.current.credit).toMatchObject({ left: 5000, applied: 0, skipped: true });
        await act(async () => { await result.current.handleCreate(); });
        expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ price: 20000, discount_amount: 0 });
        expect(onCreate.mock.calls[0]?.[0].credit_iqd).toBeUndefined();
    });

    it("changes nothing for a number with none", async () => {
        const { result, onCreate } = open({ ...order, phone: "07809999999" });
        await act(async () => { await result.current.handleCreate(); });
        expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ price: 20000, discount_amount: 0 });
        expect(onCreate.mock.calls[0]?.[0].credit_iqd).toBeUndefined();
    });
});
