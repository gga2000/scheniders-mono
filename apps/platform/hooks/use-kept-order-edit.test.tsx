// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/types/order";

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: { id: "u1" }, tenantId: "t1" }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
const lock = vi.hoisted(() => ({ openElsewhere: false }));
vi.mock("@/lib/page-lock", () => ({ pageId: "page", holdPageLock: () => () => undefined, otherOpenPages: async () => () => lock.openElsewhere }));

import { useKeptOrderEdit } from "./use-kept-order-edit";
import { useOrderDetailsForm } from "./use-order-details-form";

const ORDER = {
    id: "o1", order_id: "7309", customer_name: "علي", phone: "07727838391", notes: "", price: 10000, delivery_fee: 5000,
    items: [{ name: "عطر", quantity: 1, price: 10000 }], created_at: "2026-12-07T05:46:00.000Z", scheduled_date: null, status: "confirmed",
} as unknown as Order;
const t = (key: string) => key;

interface WindowProps { order: Order | null; onUpdate: () => Promise<{ success: boolean }>; creditTaken?: number }
function useWindow({ order, onUpdate, creditTaken }: WindowProps) {
    const form = useOrderDetailsForm({ order, setOrder: () => undefined, onUpdate, t, discountFollowsItems: true, creditTaken });
    return { ...form, ...useKeptOrderEdit({ order, open: order !== null, ...form }) };
}
async function openWindow(order: Order | null = ORDER, onUpdate = async () => ({ success: true }), creditTaken?: number) {
    const initialProps: WindowProps = { order, onUpdate, creditTaken };
    const hook = renderHook(useWindow, { initialProps });
    await act(async () => undefined);
    return hook;
}
const type = (hook: Awaited<ReturnType<typeof openWindow>>, field: string, value: unknown) =>
    act(() => hook.result.current.updateFormData(field, value));
/** An edit typed in a page that then died. */
async function lostEdit() {
    const hook = await openWindow();
    act(() => hook.result.current.handleEdit());
    type(hook, "notes", "يتصل قبل");
    act(() => hook.result.current.handleUpdateItemQuantity(0, 3));
    hook.unmount();
}

beforeEach(() => {
    window.localStorage.clear();
    lock.openElsewhere = false;
});

describe("an order edit whose page is gone", () => {
    it("comes back when the order is opened again, with its money", async () => {
        await lostEdit();
        const { result } = await openWindow();
        expect(result.current).toMatchObject({ isEditing: true, broughtBack: "unsaved", hasUnsavedEdits: true });
        expect(result.current.formData).toMatchObject({ notes: "يتصل قبل", price: 30000, customer_name: "علي" });
    });

    it("comes back with the customer's credit beside the shop's discount, before the credit is read again", async () => {
        const credited = { ...ORDER, price: 14_000, discount_amount: 6_000, items: [{ name: "عطر", quantity: 1, price: 20_000 }] } as Order;
        const hook = await openWindow(credited, undefined, 5_000);
        act(() => hook.result.current.handleEdit());
        act(() => hook.result.current.applyDiscountRule({ kind: "amount", amount: 2_000 }));
        hook.unmount();
        const { result } = await openWindow(credited);
        expect(result.current.formData).toMatchObject({ discount_amount: 7_000, price: 13_000 });
        act(() => result.current.handleUpdateItemQuantity(0, 2));
        expect(result.current.formData).toMatchObject({ discount_amount: 7_000, price: 33_000 });
    });

    it("keeps a colleague's change to another field and says so when it was the same field", async () => {
        await lostEdit();
        const other = await openWindow({ ...ORDER, customer_name: "حسين" });
        expect(other.result.current.formData.customer_name).toBe("حسين");
        expect(other.result.current.broughtBack).toBe("unsaved");
        other.unmount();
        const same = await openWindow({ ...ORDER, notes: "كتبها غيره" });
        expect(same.result.current.broughtBack).toBe("order-changed");
        expect(same.result.current.formData.notes).toBe("يتصل قبل");
    });

    it("stays with the page that is still typing it, and with its own order", async () => {
        await lostEdit();
        expect((await openWindow({ ...ORDER, id: "o2" })).result.current.isEditing).toBe(false);
        lock.openElsewhere = true;
        expect((await openWindow()).result.current.isEditing).toBe(false);
    });

    it("does not come back when it had been saved after all", async () => {
        const hook = await openWindow();
        act(() => hook.result.current.handleEdit());
        type(hook, "notes", "يتصل قبل");
        hook.unmount();
        expect((await openWindow({ ...ORDER, notes: "يتصل قبل" })).result.current.isEditing).toBe(false);
        expect(window.localStorage.length).toBe(0);
    });
});

describe("an order edit the person ended", () => {
    it.each([
        ["saved", (hook: Awaited<ReturnType<typeof openWindow>>) => act(() => hook.result.current.handleSave())],
        ["cancelled", async (hook: Awaited<ReturnType<typeof openWindow>>) => act(() => hook.result.current.handleCancel())],
        ["closed", async (hook: Awaited<ReturnType<typeof openWindow>>) => act(() => hook.rerender({ order: null, onUpdate: async () => ({ success: true }) }))],
        ["left for the next order", async (hook: Awaited<ReturnType<typeof openWindow>>) => act(() => hook.rerender({ order: { ...ORDER, id: "o2" }, onUpdate: async () => ({ success: true }) }))],
    ])("is not kept once %s", async (_how, end) => {
        const hook = await openWindow();
        act(() => hook.result.current.handleEdit());
        expect(window.localStorage.length).toBe(0);
        type(hook, "notes", "x");
        expect(window.localStorage.length).toBe(1);
        await end(hook);
        expect(window.localStorage.length).toBe(0);
    });

    it("is not kept once left with the X, though a phone's sheet goes away with it", async () => {
        const hook = await openWindow();
        act(() => hook.result.current.handleEdit());
        type(hook, "notes", "x");
        hook.result.current.forgetEdit();
        hook.unmount();
        expect(window.localStorage.length).toBe(0);
    });

    it("stays kept when the save is refused", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const hook = await openWindow(ORDER, async () => ({ success: false }));
        act(() => hook.result.current.handleEdit());
        type(hook, "notes", "x");
        await act(() => hook.result.current.handleSave());
        expect(window.localStorage.length).toBe(1);
    });
});
