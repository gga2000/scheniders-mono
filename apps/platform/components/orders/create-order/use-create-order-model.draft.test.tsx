import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GovernorateShippingConfig } from "@scheniders/shared";
import type { CreateOrderInput, CreateOrderResult } from "@/types/order";
import { createOrderDraftKey, type CreateOrderDraft } from "@/lib/orders/create-order-draft";
import type { SavedOrderDraft } from "@/lib/orders/order-drafts";

const drafts = vi.hoisted(() => ({
    list: [] as SavedOrderDraft[],
    save: vi.fn<(draft: CreateOrderDraft & { draftId: string }) => Promise<undefined>>(async () => undefined),
    remove: vi.fn<(id: string) => Promise<undefined>>(async () => undefined),
}));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));

vi.mock("@tanstack/react-query", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: null, tenantId: "tenant-1", user: { id: "user-1" } }),
}));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
const prices = vi.hoisted(() => ({ shipping: null as GovernorateShippingConfig | null }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: prices.shipping }) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => ({ known: true, adds: true, canChange: true, setAdds: vi.fn() }) }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: undefined, isError: false }) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }) }));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: vi.fn() }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: (enabled = true) => ({ data: enabled ? drafts.list : undefined }),
    useOrderDraftActions: () => ({ save: drafts.save, remove: drafts.remove }),
}));

import { useCreateOrderModel, type CreateOrderModalProps } from "./use-create-order-model";
import { useOrderStore } from "@/store/use-order-store";

afterEach(cleanup);
beforeEach(() => {
    window.localStorage.clear();
    drafts.list = [];
    drafts.save.mockReset().mockResolvedValue(undefined);
    drafts.remove.mockReset().mockResolvedValue(undefined);
    toasts.success.mockReset();
    toasts.warning.mockReset();
    useOrderStore.setState({ isCreateModalOpen: false, draftToOpen: null, createPrefill: null });
    prices.shipping = null;
});

const KEY = createOrderDraftKey("tenant-1", "user-1");
const shirt = { product_id: "p1", name: "Shirt", price: 10000, quantity: 1 };
const noop = () => undefined;

function dialog(props: Partial<CreateOrderModalProps> = {}) {
    const base: CreateOrderModalProps = { open: false, onClose: vi.fn(), onCreate: vi.fn(), ...props };
    return renderHook((p: CreateOrderModalProps) => useCreateOrderModel(p), { initialProps: base });
}
type Dialog = ReturnType<typeof dialog>;

function reopen(h: Dialog, props: Partial<CreateOrderModalProps> = {}) {
    h.rerender({ open: false, onClose: vi.fn(), onCreate: vi.fn(), ...props });
    h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn(), ...props });
}

/** Opens a blank New order and types a customer and a product, as the merchant would. */
function typeOrder(h: Dialog, props: Partial<CreateOrderModalProps> = {}) {
    h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn(), ...props });
    act(() => {
        h.result.current.updateField("customer_name", "حيدر");
        h.result.current.updateField("address_details", "الكرادة");
        h.result.current.setFormData((f) => ({ ...f, items: [shirt] }));
    });
}

/** Waits for the save started by a close to finish (it runs after the dialog is gone). */
async function settle() {
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

function lastSaved(): CreateOrderDraft & { draftId: string } {
    const call = drafts.save.mock.calls.at(-1);
    if (!call) throw new Error("nothing was saved");
    return call[0];
}

function savedRow(draft: CreateOrderDraft & { draftId: string }, updatedBy = "user-1"): SavedOrderDraft {
    return { id: draft.draftId, createdBy: updatedBy, updatedBy, updatedAt: new Date().toISOString(), draft };
}

/** The toast action of the last success toast with this title. */
function toastAction(title: string): () => void {
    const call = toasts.success.mock.calls.findLast((c) => c[0] === title);
    const action = call?.[1]?.action?.onClick;
    if (typeof action !== "function") throw new Error(`no action on toast ${title}`);
    return action;
}

/**
 * Ali 6 Dec 2026 ("minors #1"): a New order closed by accident or with the X
 * is kept as a draft he can open again, and he can save one on purpose. The
 * draft lives on the shop's account; the device copy only covers a reload.
 */
describe("order drafts in the New order dialog", () => {
    it("saves the order to the shop's drafts when the X, a click outside or Esc closes it", async () => {
        const h = dialog();
        typeOrder(h);
        expect(window.localStorage.getItem(KEY)).not.toBeNull();

        act(() => h.result.current.handleClose());
        await settle();
        expect(drafts.save).toHaveBeenCalledTimes(1);
        expect(lastSaved().form.customer_name).toBe("حيدر");
        expect(lastSaved().form.items).toEqual([shirt]);
        expect(window.localStorage.getItem(KEY)).toBeNull();
        expect(toasts.success).toHaveBeenCalledWith("orders.drafts.saved", expect.objectContaining({ action: expect.anything() }));

        reopen(h);
        expect(h.result.current.formData.customer_name).toBe("");
    });

    it("saves on purpose with «احفظه مسودة» and closes", async () => {
        const onClose = vi.fn();
        const h = dialog({ onClose });
        typeOrder(h, { onClose });
        act(() => h.result.current.handleSaveDraft());
        await settle();
        expect(drafts.save).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("saves nothing for a dialog closed with nothing typed", async () => {
        const h = dialog();
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        act(() => h.result.current.handleClose());
        await settle();
        expect(drafts.save).not.toHaveBeenCalled();
    });

    it("keeps the device copy and puts it back when the save fails", async () => {
        drafts.save.mockRejectedValue(new Error("offline"));
        const h = dialog();
        typeOrder(h);
        act(() => h.result.current.handleClose());
        await settle();
        expect(toasts.warning).toHaveBeenCalledWith("orders.drafts.saveFailed", "orders.drafts.keptOnDevice");
        expect(window.localStorage.getItem(KEY)).not.toBeNull();

        reopen(h);
        expect(h.result.current.formData.customer_name).toBe("حيدر");
        expect(h.result.current.restored).toBe(true);
    });

    it("puts the order back in a dialog mounted afresh (a page swap or a reload)", () => {
        const first = dialog();
        typeOrder(first);
        first.unmount();

        const second = dialog();
        second.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(second.result.current.formData.customer_name).toBe("حيدر");
    });

    it("opens a saved draft from the list with its create key, so a lost answer cannot make a second order", async () => {
        const sent: CreateOrderInput[] = [];
        const onCreate = vi.fn(async (o: CreateOrderInput): Promise<CreateOrderResult> => { sent.push(o); return { success: false, error: "network" }; });
        const h = dialog({ onCreate });
        typeOrder(h, { onCreate });
        act(() => h.result.current.handleOrderTypeChange("shop"));
        await act(async () => { await h.result.current.handleCreate(); });
        act(() => h.result.current.handleClose());
        await settle();

        act(() => useOrderStore.getState().openSavedOrderDraft(savedRow(lastSaved())));
        reopen(h, { onCreate });
        expect(h.result.current.formData.customer_name).toBe("حيدر");
        expect(h.result.current.openedDraft?.id).toBe(lastSaved().draftId);
        await act(async () => { await h.result.current.handleCreate(); });
        expect(sent).toHaveLength(2);
        expect(sent[1].idempotency_key).toBe(sent[0].idempotency_key);
    });

    it("deletes the saved draft once its order is made", async () => {
        const onCreate = vi.fn(async (): Promise<CreateOrderResult> => ({ success: true }));
        const h = dialog({ onCreate });
        typeOrder(h, { onCreate });
        act(() => h.result.current.handleClose());
        await settle();
        const saved = lastSaved();

        act(() => useOrderStore.getState().openSavedOrderDraft(savedRow(saved)));
        reopen(h, { onCreate });
        act(() => h.result.current.handleOrderTypeChange("shop"));
        await act(async () => { await h.result.current.handleCreate(); });
        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(drafts.remove).toHaveBeenCalledWith(saved.draftId);
        expect(drafts.save).toHaveBeenCalledTimes(1); // the close after Create does not save it again
        expect(window.localStorage.getItem(KEY)).toBeNull();
    });

    it("asks the database nothing when an order that was never saved is made", async () => {
        const onCreate = vi.fn(async (): Promise<CreateOrderResult> => ({ success: true }));
        const h = dialog({ onCreate });
        typeOrder(h, { onCreate });
        act(() => h.result.current.handleOrderTypeChange("shop"));
        await act(async () => { await h.result.current.handleCreate(); });
        expect(drafts.remove).not.toHaveBeenCalled();
        expect(drafts.save).not.toHaveBeenCalled();
    });

    it("drops the order on Cancel, and the toast brings it back as a draft", async () => {
        const h = dialog();
        typeOrder(h);
        act(() => h.result.current.handleCancel());
        expect(window.localStorage.getItem(KEY)).toBeNull();
        expect(drafts.save).not.toHaveBeenCalled();
        reopen(h);
        expect(h.result.current.formData.customer_name).toBe("");

        act(() => toastAction("orders.drafts.cancelled")());
        await settle();
        expect(lastSaved().form.customer_name).toBe("حيدر");
    });

    it("deletes an opened saved draft on Cancel, and brings it back under a new id", async () => {
        const h = dialog();
        typeOrder(h);
        act(() => h.result.current.handleClose());
        await settle();
        const saved = lastSaved();

        act(() => useOrderStore.getState().openSavedOrderDraft(savedRow(saved)));
        reopen(h);
        act(() => h.result.current.handleCancel());
        expect(drafts.remove).toHaveBeenCalledWith(saved.draftId);

        act(() => toastAction("orders.drafts.cancelled")());
        await settle();
        expect(lastSaved().draftId).not.toBe(saved.draftId);
    });

    it("does not save a saved draft again when it is closed unchanged", async () => {
        const saved = savedRow({ ...draftOf("زينب"), draftId: crypto.randomUUID() }, "user-2");
        act(() => useOrderStore.getState().openSavedOrderDraft(saved));
        const h = dialog();
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(h.result.current.formData.customer_name).toBe("زينب");
        act(() => h.result.current.handleClose());
        await settle();
        expect(drafts.save).not.toHaveBeenCalled();
    });

    it("puts back a typed delivery fee, and lets one that followed the shop's price follow it as it is now", async () => {
        prices.shipping = { default_rate: { fee_iqd: 7000 } };
        const opened = async (delivery: Partial<CreateOrderDraft>) => {
            act(() => useOrderStore.getState().openSavedOrderDraft(savedRow({ ...draftOf("زينب"), includeDeliveryFee: true, ...delivery, draftId: crypto.randomUUID() })));
            const h = dialog();
            h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
            const fee = h.result.current.deliveryFee;
            act(() => h.result.current.handleClose());
            await settle();
            h.unmount();
            window.localStorage.clear();
            return fee;
        };
        expect(await opened({ deliveryFee: 5000, deliveryFeeTyped: false })).toBe(7000);
        expect(await opened({ deliveryFee: 3000, deliveryFeeTyped: true })).toBe(3000);
        // Saved before the form knew the difference: a fee that was on is kept.
        expect(await opened({ deliveryFee: 5000 })).toBe(5000);
        // The shop's new price is no change the merchant made.
        expect(drafts.save).not.toHaveBeenCalled();
    });

    it("puts the delivery switch back as the merchant pressed it, and lets one never pressed follow the shop as it is now", async () => {
        prices.shipping = { default_rate: { fee_iqd: 7000 } };
        const opened = async (delivery: Partial<CreateOrderDraft>) => {
            act(() => useOrderStore.getState().openSavedOrderDraft(savedRow({ ...draftOf("زينب"), deliveryFeeTyped: false, ...delivery, draftId: crypto.randomUUID() })));
            const h = dialog();
            h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
            const total = h.result.current.total;
            act(() => h.result.current.handleClose());
            await settle();
            h.unmount();
            window.localStorage.clear();
            return total;
        };
        expect(await opened({ includeDeliveryFee: false, deliveryPicked: true })).toBe(10000);
        expect(await opened({ includeDeliveryFee: true, deliveryPicked: true })).toBe(17000);
        // Kept while the shop set no price; it has one now.
        expect(await opened({ includeDeliveryFee: false, deliveryPicked: false })).toBe(17000);
        // Saved before delivery followed the shop: its total is the one the merchant left.
        expect(await opened({ includeDeliveryFee: false })).toBe(10000);
        // The shop's new rule is no change the merchant made.
        expect(drafts.save).not.toHaveBeenCalled();
    });

    it("keeps the switch pressed by hand through a save and a reopen", async () => {
        prices.shipping = { default_rate: { fee_iqd: 7000 } };
        const h = dialog();
        typeOrder(h);
        expect(h.result.current.total).toBe(17000);
        act(() => h.result.current.setIncludeDeliveryFee(false));
        act(() => h.result.current.handleClose());
        await settle();
        const saved = lastSaved();
        expect(saved).toMatchObject({ includeDeliveryFee: false, deliveryPicked: true });

        act(() => useOrderStore.getState().openSavedOrderDraft(savedRow(saved)));
        reopen(h);
        expect(h.result.current.total).toBe(10000);
    });

    it("moves a different order left on this device to the drafts before opening a saved one over it", async () => {
        const first = dialog();
        typeOrder(first);
        first.unmount(); // reload with the dialog open: the device copy stays

        const other = savedRow({ ...draftOf("زينب"), draftId: crypto.randomUUID() });
        act(() => useOrderStore.getState().openSavedOrderDraft(other));
        const h = dialog();
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        await settle();
        expect(h.result.current.formData.customer_name).toBe("زينب");
        expect(lastSaved().form.customer_name).toBe("حيدر");
    });

    it("offers the merchant's own last draft on a blank form, not a colleague's", () => {
        const mine = savedRow({ ...draftOf("علي"), draftId: crypto.randomUUID() }, "user-1");
        const theirs = savedRow({ ...draftOf("نور"), draftId: crypto.randomUUID() }, "user-2");
        drafts.list = [theirs, mine];
        const h = dialog();
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(h.result.current.lastOwnDraft?.id).toBe(mine.id);

        act(() => h.result.current.resumeSavedDraft(mine));
        expect(h.result.current.formData.customer_name).toBe("علي");
        expect(h.result.current.lastOwnDraft).toBeNull();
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

    // Ali 6 Dec 2026: the drafts list lives inside the New order dialog, not
    // on the orders page. «كمّل» switches the form to another draft.
    it("switches to a draft from the list, saving what was typed first", async () => {
        const other = savedRow({ ...draftOf("زينب"), draftId: crypto.randomUUID() }, "user-2");
        drafts.list = [other];
        const h = dialog();
        typeOrder(h);
        const typedId = (JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as { draftId?: string }).draftId;
        expect(typedId).toBeTruthy();
        expect(h.result.current.otherSavedDrafts.map((d) => d.id)).toEqual([other.id]);

        let switched = false;
        await act(async () => { switched = await h.result.current.switchToSavedDraft(other); });
        expect(switched).toBe(true);
        expect(drafts.save).toHaveBeenCalledTimes(1);
        expect(lastSaved().form.customer_name).toBe("حيدر");
        expect(lastSaved().draftId).toBe(typedId);
        expect(toasts.success).toHaveBeenCalledWith("orders.drafts.switchSaved");
        expect(h.result.current.formData.customer_name).toBe("زينب");
        expect(h.result.current.openedDraft?.id).toBe(other.id);
        expect(h.result.current.otherSavedDrafts).toEqual([]);
    });

    it("stays on the typed order when saving it before a switch fails", async () => {
        drafts.save.mockRejectedValue(new Error("offline"));
        const other = savedRow({ ...draftOf("زينب"), draftId: crypto.randomUUID() });
        drafts.list = [other];
        const h = dialog();
        typeOrder(h);

        let switched = true;
        await act(async () => { switched = await h.result.current.switchToSavedDraft(other); });
        expect(switched).toBe(false);
        expect(toasts.warning).toHaveBeenCalledWith("orders.drafts.saveFailed", "orders.drafts.switchKept");
        expect(h.result.current.formData.customer_name).toBe("حيدر");
        expect(h.result.current.openedDraft).toBeNull();
    });

    it("switches without saving from a blank form or an opened draft left unchanged", async () => {
        const first = savedRow({ ...draftOf("علي"), draftId: crypto.randomUUID() });
        const second = savedRow({ ...draftOf("نور"), draftId: crypto.randomUUID() }, "user-2");
        drafts.list = [first, second];
        const h = dialog();
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn() });
        expect(h.result.current.otherSavedDrafts).toHaveLength(2);

        await act(async () => { await h.result.current.switchToSavedDraft(first); });
        expect(h.result.current.formData.customer_name).toBe("علي");
        expect(h.result.current.otherSavedDrafts.map((d) => d.id)).toEqual([second.id]);
        await act(async () => { await h.result.current.switchToSavedDraft(second); });
        expect(h.result.current.formData.customer_name).toBe("نور");
        expect(drafts.save).not.toHaveBeenCalled();
    });

    it("never keeps or opens a draft for a prefilled form (a reorder, a customer's page)", async () => {
        const initialData = { customer_name: "زبون قديم", phone: "07701234567" };
        const h = dialog({ initialData });
        h.rerender({ open: true, onClose: vi.fn(), onCreate: vi.fn(), initialData });
        act(() => h.result.current.updateField("address_details", "المنصور"));
        expect(window.localStorage.getItem(KEY)).toBeNull();
        expect(h.result.current.canSaveDraft).toBe(false);
        act(() => h.result.current.handleClose());
        await settle();
        expect(drafts.save).not.toHaveBeenCalled();

        act(() => useOrderStore.getState().openSavedOrderDraft(savedRow({ ...draftOf("علي"), draftId: crypto.randomUUID() })));
        const again = dialog({ initialData });
        again.rerender({ open: true, onClose: noop, onCreate: vi.fn(), initialData });
        expect(again.result.current.formData.customer_name).toBe("زبون قديم");
        expect(again.result.current.openedDraft).toBeNull();
    });
});

function draftOf(customer: string): CreateOrderDraft {
    return {
        v: 1,
        savedAt: Date.now(),
        idempotencyKey: crypto.randomUUID(),
        orderType: "delivery",
        takeKind: "staff",
        takenBy: "",
        takePricing: "free",
        form: {
            customer_name: customer,
            phone: "07701234567",
            city: "بغداد",
            address_details: "",
            items: [shirt],
            notes: "",
            internal_notes: "",
            payment_status: "cod",
            source: "whatsapp",
            order_id: "",
        },
        discount: 0,
        deliveryFee: 5000,
        includeDeliveryFee: false,
        pickedCreatedAt: null,
    };
}

describe("a New order started for a customer from the top search", () => {
    const start = (h: Dialog) => {
        act(() => {
            useOrderStore.getState().requestNewOrderFor({ phone: "07701234567", customer_name: "زينب" });
            useOrderStore.getState().openRequestedNewOrder();
        });
        reopen(h);
    };

    it("holds the customer, and closing it untouched saves nothing", async () => {
        const h = dialog();
        start(h);
        expect(h.result.current.formData).toMatchObject({ phone: "07701234567", customer_name: "زينب" });
        act(() => h.result.current.handleClose());
        await settle();
        expect(drafts.save).not.toHaveBeenCalled();
        expect(window.localStorage.getItem(KEY)).toBeNull();
    });

    it("keeps what is typed in it, like any New order", async () => {
        const h = dialog();
        start(h);
        act(() => h.result.current.setFormData((f) => ({ ...f, items: [shirt] })));
        act(() => h.result.current.handleClose());
        await settle();
        expect(drafts.save).toHaveBeenCalledTimes(1);
        expect(drafts.save.mock.calls[0][0].form).toMatchObject({ phone: "07701234567", items: [shirt] });
    });

    it("moves an order left on this device to the saved drafts instead of mixing the two", async () => {
        const h = dialog();
        typeOrder(h);
        h.unmount();
        const next = dialog();
        start(next);
        await settle();
        expect(next.result.current.formData).toMatchObject({ phone: "07701234567", customer_name: "زينب", items: [] });
        expect(drafts.save.mock.calls[0][0].form.customer_name).toBe("حيدر");
    });
});
