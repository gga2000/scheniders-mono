import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { basketOrderKey } from "@scheniders/shared/basket-link";
import type { CreateOrderInput } from "@/types/order";
import type { CreateOrderDraft } from "@/lib/orders/create-order-draft";

vi.mock("@tanstack/react-query", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
const routed = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routed }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: null, tenantId: "tenant-1", user: { id: "user-1" } }),
}));
const shop = vi.hoisted(() => ({ products: [] as unknown[] }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: shop.products }) }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: null }) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => ({ known: true, adds: true, canChange: false, setAdds: vi.fn() }) }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: undefined }) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }) }));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: vi.fn() }));
const drafts = vi.hoisted(() => ({ save: vi.fn(async (_draft: CreateOrderDraft) => undefined) }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: drafts.save, remove: async () => undefined }),
}));

import { useCreateOrderModel, type CreateOrderModalProps, type SentBasketCard } from "./use-create-order-model";

const ID = "44444444-4444-4444-8444-444444444444";
const shirt = { product_id: "p1", name: "Shirt", price: 10_000, quantity: 1 };
const card: SentBasketCard = {
    chat: "opened",
    basket: { id: ID, url: "https://shop.example/b/abc", picture: "https://shop.example/p", title: "", line: "", message: "", phone: "07701234567", customerName: null, expiresAt: "2026-12-28T09:00:00Z" },
};
const send = vi.fn<(id: string, form: CreateOrderDraft) => Promise<SentBasketCard | null>>();
const onCreate = vi.fn(async (_order: CreateOrderInput) => ({ success: true }));

afterEach(cleanup);
beforeEach(() => {
    window.localStorage.clear();
    shop.products = [];
    routed.push.mockClear();
    drafts.save.mockClear();
    onCreate.mockClear();
    send.mockReset().mockResolvedValue(card);
});

type Form = ReturnType<typeof useCreateOrderModel>["formData"];

function dialog(typed: Partial<Form> = {}) {
    const props = (open: boolean) => ({ open, onClose: vi.fn(), onCreate }) as unknown as CreateOrderModalProps;
    const h = renderHook((p: CreateOrderModalProps) => useCreateOrderModel(p), { initialProps: props(false) });
    h.rerender(props(true));
    act(() => h.result.current.setFormData((form) => ({ ...form, ...typed })));
    return h;
}
type Dialog = ReturnType<typeof dialog>;
const sendIt = (h: Dialog) => act(async () => { await h.result.current.sendAsBasket(send); });
const create = (h: Dialog) => act(async () => { await h.result.current.handleCreate(); });
const complete = { customer_name: "زينب", phone: "07701234567", city: "بغداد", address_details: "الكرادة", items: [shirt] };

describe("a New order sent to its customer as a basket", () => {
    it("needs products and a phone that works, and no address or name", async () => {
        const h = dialog({ phone: "123" });
        await sendIt(h);
        expect(h.result.current.errors).toEqual({ phone: "orders.create.errPhoneInvalid", items: "orders.create.errNoItems" });
        expect(send).not.toHaveBeenCalled();

        act(() => h.result.current.setFormData((form) => ({ ...form, phone: "", items: [shirt] })));
        await sendIt(h);
        expect(send).toHaveBeenCalledOnce();
        expect(h.result.current.errors).toEqual({});
        expect(h.result.current.sentBasket).toBe(card);
    });

    it("asks once when the stock does not cover it", async () => {
        shop.products = [{ id: "p1", name: "Shirt", stock_quantity: 0, reserved_quantity: 0, product_variants: [] }];
        const h = dialog({ items: [shirt] });
        await sendIt(h);
        expect(h.result.current.stockWarning).toMatchObject({ asked: "basket" });
        expect(send).not.toHaveBeenCalled();
        await sendIt(h);
        expect(send).toHaveBeenCalledOnce();
    });

    it("keeps the form when it was not sent, and tries again as the same basket", async () => {
        send.mockResolvedValueOnce(null);
        const h = dialog({ items: [shirt], customer_name: "زينب" });
        await sendIt(h);
        expect(h.result.current.sentBasket).toBeNull();
        expect(h.result.current.formData.customer_name).toBe("زينب");
        await sendIt(h);
        expect(send.mock.calls[1][0]).toBe(send.mock.calls[0][0]);
    });

    it("closes the basket when the team makes the order here itself", async () => {
        const h = dialog(complete);
        await sendIt(h);
        const [id] = send.mock.calls[0];
        await create(h);
        expect(onCreate.mock.calls[0][0].idempotency_key).toBe(basketOrderKey(id));
        // Sent again from the same form it is still that basket, not a second one.
        await sendIt(h);
        expect(send.mock.calls.at(-1)?.[0]).toBe(id);
    });

    it("leaves no draft behind: the basket holds the order now", async () => {
        const h = dialog(complete);
        await sendIt(h);
        act(() => h.result.current.handleClose());
        expect(drafts.save).not.toHaveBeenCalled();
        expect(Object.keys(window.localStorage)).toEqual([]);
        expect(h.result.current.sentBasket).toBeNull();
    });
});

describe("a basket opened again from the list", () => {
    const sentForm = (h: Dialog): CreateOrderDraft => {
        const form = send.mock.calls[0]?.[1];
        if (!form) throw new Error(`nothing was sent: ${JSON.stringify(h.result.current.errors)}`);
        return form;
    };

    it("is that customer's basket: made here it closes it, and what was typed goes to the drafts first", async () => {
        const first = dialog(complete);
        await sendIt(first);
        const form = sentForm(first);
        first.unmount();

        const h = dialog({ customer_name: "حيدر", items: [shirt] });
        let opened = false;
        await act(async () => { opened = await h.result.current.openBasket(ID, form); });
        expect(opened).toBe(true);
        expect(drafts.save.mock.calls[0][0].form.customer_name).toBe("حيدر");
        expect(h.result.current.basketOpened).toBe(true);
        expect(h.result.current.formData.customer_name).toBe("زينب");
        await create(h);
        expect(onCreate.mock.calls[0][0].idempotency_key).toBe(basketOrderKey(ID));
    });

    it("cleared for another customer, it can no longer write over the first one's basket", async () => {
        const first = dialog(complete);
        await sendIt(first);
        const form = sentForm(first);
        first.unmount();

        const h = dialog();
        await act(async () => { await h.result.current.openBasket(ID, form); });
        act(() => h.result.current.handleClearFields());
        expect(h.result.current.basketOpened).toBe(false);
        act(() => h.result.current.setFormData((f) => ({ ...f, items: [shirt] })));
        await sendIt(h);
        expect(send.mock.calls.at(-1)?.[0]).not.toBe(ID);
    });
});
