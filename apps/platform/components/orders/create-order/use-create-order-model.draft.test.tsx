import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateOrderInput, CreateOrderResult } from "@/types/order";
import { createOrderDraftKey } from "@/lib/orders/create-order-draft";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: null, tenantId: "tenant-1", user: { id: "user-1" } }),
}));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }) }));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: vi.fn() }));

import { useCreateOrderModel, type CreateOrderModalProps } from "./use-create-order-model";

afterEach(cleanup);
beforeEach(() => window.localStorage.clear());

const KEY = createOrderDraftKey("tenant-1", "user-1");
const shirt = { product_id: "p1", name: "Shirt", price: 10000, quantity: 1 };

function dialog(props: Partial<CreateOrderModalProps> = {}) {
    const base: CreateOrderModalProps = { open: false, onClose: vi.fn(), onCreate: vi.fn(), ...props };
    return renderHook((p: CreateOrderModalProps) => useCreateOrderModel(p), { initialProps: base });
}

/** Opens a blank New order and types a customer and a product, as the merchant would. */
function typeOrder(h: ReturnType<typeof dialog>, props: Partial<CreateOrderModalProps> = {}) {
    h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn(), ...props });
    act(() => {
        h.result.current.updateField("customer_name", "حيدر");
        h.result.current.updateField("address_details", "الكرادة");
        h.result.current.setFormData((f) => ({ ...f, items: [shirt] }));
    });
}

/**
 * Ali 5 Dec 2026 (tablet): the New order dialog closed by itself and the
 * half-typed order was gone. Whatever closes it now, the order comes back
 * the next time New order is opened, until it is made or dropped.
 */
describe("create order draft", () => {
    it("brings the order back after the dialog closed without the merchant meaning to", () => {
        const h = dialog();
        typeOrder(h);
        expect(window.localStorage.getItem(KEY)).not.toBeNull();

        act(() => h.result.current.handleClose()); // backdrop, Escape or the X
        h.rerender({ open: false, onClose: vi.fn(), onCreate: vi.fn() });
        expect(h.result.current.formData.customer_name).toBe("");

        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(h.result.current.formData.customer_name).toBe("حيدر");
        expect(h.result.current.formData.address_details).toBe("الكرادة");
        expect(h.result.current.formData.items).toEqual([shirt]);
        expect(h.result.current.restored).toBe(true);
    });

    it("brings it back in a dialog mounted afresh (a page swap or a reload)", () => {
        const first = dialog();
        typeOrder(first);
        first.unmount();

        const second = dialog();
        second.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(second.result.current.formData.customer_name).toBe("حيدر");
    });

    it("sends the restored form's create key, so a lost answer cannot make a second order", async () => {
        const sent: CreateOrderInput[] = [];
        const onCreate = vi.fn(async (o: CreateOrderInput): Promise<CreateOrderResult> => { sent.push(o); return { success: false, error: "network" }; });
        const h = dialog({ onCreate });
        typeOrder(h, { onCreate });
        act(() => h.result.current.handleOrderTypeChange("shop"));
        await act(async () => { await h.result.current.handleCreate(); });

        act(() => h.result.current.handleClose());
        h.rerender({ open: false, onClose: vi.fn(), onCreate });
        h.rerender({ open: true, onClose: vi.fn(), onCreate });
        await act(async () => { await h.result.current.handleCreate(); });
        expect(sent).toHaveLength(2);
        expect(sent[1].idempotency_key).toBe(sent[0].idempotency_key);
    });

    it("drops the draft on Cancel", () => {
        const h = dialog();
        typeOrder(h);
        act(() => h.result.current.handleCancel());
        h.rerender({ open: false, onClose: vi.fn(), onCreate: vi.fn() });
        expect(window.localStorage.getItem(KEY)).toBeNull();

        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(h.result.current.formData.customer_name).toBe("");
        expect(h.result.current.restored).toBe(false);
    });

    it("drops the draft on start fresh and on Clear", () => {
        const h = dialog();
        typeOrder(h);
        act(() => h.result.current.handleStartFresh());
        expect(h.result.current.formData.customer_name).toBe("");
        expect(window.localStorage.getItem(KEY)).toBeNull();

        act(() => h.result.current.updateField("customer_name", "زينب"));
        expect(window.localStorage.getItem(KEY)).not.toBeNull();
        act(() => h.result.current.handleClearFields());
        expect(window.localStorage.getItem(KEY)).toBeNull();
    });

    it("drops the draft once the order is made", async () => {
        const onCreate = vi.fn(async (): Promise<CreateOrderResult> => ({ success: true }));
        const h = dialog({ onCreate });
        typeOrder(h, { onCreate });
        act(() => h.result.current.handleOrderTypeChange("shop"));
        await act(async () => { await h.result.current.handleCreate(); });
        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(window.localStorage.getItem(KEY)).toBeNull();
    });

    it("never keeps or restores a draft for a prefilled form (a reorder, a customer's page)", () => {
        const initialData = { customer_name: "زبون قديم", phone: "07701234567" };
        const h = dialog({ initialData });
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn(), initialData });
        act(() => h.result.current.updateField("address_details", "المنصور"));
        expect(window.localStorage.getItem(KEY)).toBeNull();

        const blank = dialog();
        typeOrder(blank);
        act(() => blank.result.current.handleClose());
        const again = dialog({ initialData });
        again.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn(), initialData });
        expect(again.result.current.formData.customer_name).toBe("زبون قديم");
        expect(again.result.current.restored).toBe(false);
    });
});
