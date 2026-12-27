/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { Order } from "@/types/order";

const H = vi.hoisted(() => ({ toastError: vi.fn(), toastSuccess: vi.fn(), findById: vi.fn() }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { findById: H.findById } }));
vi.mock("@/hooks/use-toast", () => ({
    toast: { error: H.toastError, success: H.toastSuccess },
}));

import { useOrderDetailsForm, useOrderIdEdit } from "./use-order-details-form";
import { ORDER_CONFLICT_CODE } from "@/lib/order-status-guard";
import { FUTURE_ORDER_DATE_CODE } from "@/lib/order-date-guard";

const order = {
    id: "o1",
    order_id: "7309",
    customer_name: "علي",
    phone: "07727838391",
    created_at: "2026-09-07T05:46:00.000Z",
    scheduled_date: null,
    status: "confirmed",
    price: 1000,
    items: [],
} as unknown as Order;

const t = (key: string) => key;

const setup = (onUpdate: ReturnType<typeof vi.fn>) => {
    const setOrder = vi.fn();
    const hook = renderHook(() => useOrderDetailsForm({ order, setOrder, onUpdate, t }));
    act(() => hook.result.current.handleEdit());
    return { hook, setOrder };
};

beforeEach(() => {
    H.toastError.mockReset();
    H.toastSuccess.mockReset();
});

describe("useOrderDetailsForm — order date vs schedule", () => {
    it("refuses a future order date before saving, against the field, and keeps the edits", async () => {
        const onUpdate = vi.fn();
        const { hook } = setup(onUpdate);

        act(() => {
            hook.result.current.updateFormData("customer_name", "علي واثق");
            hook.result.current.updateFormData("created_at", new Date(Date.now() + 86_400_000).toISOString());
        });
        await act(() => hook.result.current.handleSave());

        expect(onUpdate).not.toHaveBeenCalled();
        expect(hook.result.current.orderDateError).toBe("orderDetail.futureDateBlocked");
        expect(hook.result.current.isEditing).toBe(true);
        expect(hook.result.current.formData.customer_name).toBe("علي واثق");
        expect(H.toastError).not.toHaveBeenCalled();
    });

    it("shows the database's refusal against the field rather than as a toast", async () => {
        const onUpdate = vi.fn().mockResolvedValue({ success: false, error: "x", code: FUTURE_ORDER_DATE_CODE });
        const { hook } = setup(onUpdate);

        act(() => hook.result.current.updateFormData("customer_name", "علي واثق"));
        await act(() => hook.result.current.handleSave());

        expect(hook.result.current.orderDateError).toBe("orderDetail.futureDateBlocked");
        expect(hook.result.current.isEditing).toBe(true);
        expect(hook.result.current.formData.customer_name).toBe("علي واثق");
        expect(H.toastError).not.toHaveBeenCalled();
    });

    it("saves a schedule without touching created_at", async () => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const { hook } = setup(onUpdate);

        act(() => hook.result.current.updateFormData("scheduled_date", "2026-09-10"));
        await act(() => hook.result.current.handleSave());

        const sent = onUpdate.mock.calls[0][1] as Partial<Order>;
        expect(sent.scheduled_date).toBe("2026-09-10");
        expect(sent).not.toHaveProperty("created_at");
        expect(hook.result.current.isEditing).toBe(false);
    });

    it("does not send an unchanged schedule", async () => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const { hook } = setup(onUpdate);

        act(() => hook.result.current.updateFormData("customer_name", "علي واثق"));
        await act(() => hook.result.current.handleSave());

        expect(onUpdate.mock.calls[0][1]).not.toHaveProperty("scheduled_date");
    });
});

describe("useOrderDetailsForm — saving over newer changes", () => {
    const row = { ...order, version: 3, notes: "old", items: [{ name: "a", price: 1000, quantity: 1 }] } as unknown as Order;
    const refused = { success: false, error: "conflict", code: ORDER_CONFLICT_CODE };

    const editing = (onUpdate: ReturnType<typeof vi.fn>) => {
        const setOrder = vi.fn();
        const hook = renderHook(({ current }) => useOrderDetailsForm({ order: current, setOrder, onUpdate, t }), { initialProps: { current: row } });
        act(() => hook.result.current.handleEdit());
        act(() => hook.result.current.updateFormData("notes", "mine"));
        return { hook, setOrder };
    };

    it("sends only the edited field, with the version from when Edit was pressed", async () => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const { hook } = editing(onUpdate);
        // The shopper took an add-on meanwhile: the live row moved under the form.
        hook.rerender({ current: { ...row, version: 5, price: 9000, items: [] } as Order });
        await act(() => hook.result.current.handleSave());
        expect(onUpdate).toHaveBeenCalledWith("o1", { notes: "mine" }, 3);
    });

    it("saves on top of a newer change to other fields", async () => {
        const onUpdate = vi.fn().mockResolvedValueOnce(refused).mockResolvedValue({ success: true });
        H.findById.mockResolvedValue({ ...row, version: 5, price: 9000 });
        const { hook } = editing(onUpdate);
        await act(() => hook.result.current.handleSave());
        expect(onUpdate.mock.calls[1]).toEqual(["o1", { notes: "mine" }, 5]);
        expect(hook.result.current.isEditing).toBe(false);
        expect(hook.result.current.conflict).toBeNull();
    });

    const clash = async (onUpdate: ReturnType<typeof vi.fn>) => {
        H.findById.mockResolvedValue({ ...row, version: 5, notes: "theirs" });
        const { hook, setOrder } = editing(onUpdate);
        act(() => hook.result.current.updateFormData("customer_name", "سارة"));
        await act(() => hook.result.current.handleSave());
        expect(onUpdate).toHaveBeenCalledTimes(1);
        expect(hook.result.current.isEditing).toBe(true);
        expect(hook.result.current.formData.notes).toBe("mine");
        expect(hook.result.current.conflict?.fields).toEqual(["notes"]);
        return { hook, setOrder };
    };

    it("stops on the same field, then writes ours when staff say so", async () => {
        const onUpdate = vi.fn().mockResolvedValueOnce(refused).mockResolvedValue({ success: true });
        const { hook } = await clash(onUpdate);
        await act(() => hook.result.current.resolveConflict("mine"));
        expect(onUpdate.mock.calls[1]).toEqual(["o1", { customer_name: "سارة", notes: "mine" }, 5]);
        expect(hook.result.current.isEditing).toBe(false);
    });

    it("stops on the same field, then keeps theirs and saves the rest", async () => {
        const onUpdate = vi.fn().mockResolvedValueOnce(refused).mockResolvedValue({ success: true });
        const { hook } = await clash(onUpdate);
        await act(() => hook.result.current.resolveConflict("theirs"));
        expect(onUpdate.mock.calls[1]).toEqual(["o1", { customer_name: "سارة" }, 5]);
    });

    it("writes nothing when nothing changed", async () => {
        const onUpdate = vi.fn();
        const hook = renderHook(() => useOrderDetailsForm({ order: row, setOrder: vi.fn(), onUpdate, t }));
        act(() => hook.result.current.handleEdit());
        await act(() => hook.result.current.handleSave());
        expect(onUpdate).not.toHaveBeenCalled();
        expect(hook.result.current.isEditing).toBe(false);
    });
});

describe("useOrderIdEdit — order number check", () => {
    const run = async (check: (id: string, exclude?: string) => Promise<boolean>) => {
        vi.useFakeTimers();
        const hook = renderHook(() =>
            useOrderIdEdit({ order, setOrder: vi.fn(), onUpdate: vi.fn(), checkOrderIdExists: check, t }));
        act(() => hook.result.current.startIdEdit());
        act(() => hook.result.current.handleIdChange("8800"));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(500);
        });
        vi.useRealTimers();
        return hook.result.current;
    };

    it("flags a number that is already taken", async () => {
        const check = vi.fn().mockResolvedValue(true);
        const state = await run(check);

        expect(check).toHaveBeenCalledWith("8800", "o1");
        expect(state.idError).toBe("orderDetail.idExists");
        expect(state.isCheckingId).toBe(false);
    });

    it("stops checking and shows no verdict when the check fails", async () => {
        const state = await run(vi.fn().mockRejectedValue(new Error("Unauthorized")));

        expect(state.idError).toBeNull();
        expect(state.isCheckingId).toBe(false);
    });
});

describe("useOrderDetailsForm — money already on the order", () => {
    const priced = {
        ...order,
        // The courier took 45,000 at the door; the discount was never recorded.
        price: 45_000,
        discount_amount: 0,
        items: [{ product_id: "p1", name: "Serum", quantity: 2, price: 25_000 }],
        needs_attention: true,
        attention_reasons: ["address_incomplete", "reply_discount_check"],
    } as unknown as Order;

    const edit = async (change: (form: ReturnType<typeof useOrderDetailsForm>) => void) => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const hook = renderHook(() => useOrderDetailsForm({ order: priced, setOrder: vi.fn(), onUpdate, t }));
        act(() => hook.result.current.handleEdit());
        act(() => change(hook.result.current));
        await act(() => hook.result.current.handleSave());
        return onUpdate.mock.calls[0][1] as Partial<Order>;
    };

    it("a line edit keeps the price the courier changed (audit OR-8)", async () => {
        expect(await edit((f) => f.handleUpdateItemQuantity(0, 3))).toMatchObject({ price: 70_000, discount_amount: 5_000 });
    });

    it("a note on a line changes no money", async () => {
        expect(await edit((f) => f.handleItemNote(0, "gift bag"))).toMatchObject({ price: 45_000 });
    });

    it("saving clears the «check the offer price» flag and keeps the others", async () => {
        expect(await edit(() => {})).toMatchObject({ needs_attention: true, attention_reasons: ["address_incomplete"] });
    });
});

describe("useOrderDetailsForm — the customer's sorry credit in the discount", () => {
    // 40,000 of products, 1,000 off by the shop and 5,000 of credit; 5,000 delivery on top.
    const credited = {
        ...order, price: 34_000, discount_amount: 6_000, delivery_fee: 5_000,
        items: [{ product_id: "p1", name: "Serum", quantity: 2, price: 20_000 }],
    } as unknown as Order;

    const edit = async (change: (form: ReturnType<typeof useOrderDetailsForm>) => void, creditTaken = 5_000, was = credited) => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const hook = renderHook(() => useOrderDetailsForm({ order: was, setOrder: vi.fn(), onUpdate, t, creditTaken }));
        act(() => hook.result.current.handleEdit());
        act(() => change(hook.result.current));
        await act(() => hook.result.current.handleSave());
        return onUpdate.mock.calls[0]?.[1] as Partial<Order> | undefined;
    };

    it("is not the shop's discount", () => {
        const { result } = renderHook(() => useOrderDetailsForm({ order: credited, setOrder: vi.fn(), onUpdate: vi.fn(), t, creditTaken: 5_000 }));
        expect(result.current.credit).toBe(5_000);
        act(() => result.current.handleEdit());
        expect(result.current.discountRule).toEqual({ kind: "amount", amount: 1_000 });
    });

    it("stays when the shop changes its own discount", async () => {
        expect(await edit((f) => f.applyDiscountRule({ kind: "amount", amount: 0 }))).toMatchObject({ discount_amount: 5_000, price: 35_000 });
        expect(await edit((f) => f.applyDiscountRule({ kind: "amount", amount: 2_000 }))).toMatchObject({ discount_amount: 7_000, price: 33_000 });
        expect(await edit((f) => f.applyDiscountRule({ kind: "percent", percent: 10 }))).toMatchObject({ discount_amount: 9_000, price: 31_000 });
    });

    it("never takes more than the products, and stays when a line goes", async () => {
        expect(await edit((f) => f.handleUpdateItemQuantity(0, 1))).toMatchObject({ discount_amount: 6_000, price: 14_000 });
        expect(await edit((f) => f.applyDiscountRule({ kind: "amount", amount: 40_000 }))).toMatchObject({ discount_amount: 40_000, price: 0 });
    });

    it("comes off the total staff type, which is what the customer pays", async () => {
        // 37,000 to pay = 32,000 of products after both: 3,000 by the shop.
        expect(await edit((f) => f.setOrderTotal(37_000, 5_000))).toMatchObject({ discount_amount: 8_000, price: 32_000 });
        // 42,000 to pay = 37,000 after the credit, so the products sell for 42,000.
        const raised = await edit((f) => f.setOrderTotal(42_000, 5_000));
        expect(raised).toMatchObject({ discount_amount: 5_000, price: 37_000 });
        expect(raised?.items?.[0]?.price).toBe(21_000);
    });

    it("known only after Edit was pressed, it is never counted twice", async () => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const hook = renderHook(({ creditTaken }) => useOrderDetailsForm({ order: credited, setOrder: vi.fn(), onUpdate, t, creditTaken }), { initialProps: { creditTaken: 0 } });
        act(() => hook.result.current.handleEdit());
        hook.rerender({ creditTaken: 5_000 });
        act(() => hook.result.current.handleUpdateItemQuantity(0, 3));
        await act(() => hook.result.current.handleSave());
        expect(onUpdate.mock.calls[0][1]).toMatchObject({ price: 54_000, discount_amount: 6_000 });
    });

    it("is what the discount still holds, when the discount was lowered since", () => {
        const lowered = { ...credited, price: 38_000, discount_amount: 2_000 } as Order;
        const { result } = renderHook(() => useOrderDetailsForm({ order: lowered, setOrder: vi.fn(), onUpdate: vi.fn(), t, creditTaken: 5_000 }));
        expect(result.current.credit).toBe(2_000);
    });
});

describe("useOrderDetailsForm — the delivery fee", () => {
    // 40,400 of products rounded to 45,000 with 5,000 delivery.
    const rounded = {
        ...order, price: 40_000, discount_amount: 400, delivery_fee: 5_000,
        items: [{ product_id: "p1", name: "Serum", quantity: 1, price: 40_400 }],
    } as unknown as Order;

    const edit = async (was: Order, change: (form: ReturnType<typeof useOrderDetailsForm>) => void) => {
        const onUpdate = vi.fn().mockResolvedValue({ success: true });
        const hook = renderHook(() => useOrderDetailsForm({ order: was, setOrder: vi.fn(), onUpdate, t }));
        act(() => hook.result.current.handleEdit());
        act(() => change(hook.result.current));
        await act(() => hook.result.current.handleSave());
        return onUpdate.mock.calls[0]?.[1] as Partial<Order> | undefined;
    };

    it("is saved when it was changed, and only then", async () => {
        const saved = await edit(rounded, (f) => f.setDeliveryFee(8_000));
        expect(saved).toMatchObject({ delivery_fee: 8_000 });
        expect(saved).not.toHaveProperty("price");
        expect(await edit(rounded, (f) => f.setDeliveryFee(5_000)) ?? {}).not.toHaveProperty("delivery_fee");
    });

    it("keeps a rounded total round with the new fee", async () => {
        expect(await edit(rounded, (f) => f.setDeliveryFee(5_250))).toMatchObject({ delivery_fee: 5_250, discount_amount: 650, price: 39_750 });
    });

    it("is not touched on a refund, whose fee is what the shop keeps", async () => {
        expect(await edit({ ...rounded, is_return: true, price: -40_000 } as Order, (f) => f.setDeliveryFee(8_000)) ?? {}).not.toHaveProperty("delivery_fee");
    });
});
