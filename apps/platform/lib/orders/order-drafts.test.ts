import { describe, expect, it } from "vitest";
import type { CreateOrderDraft } from "./create-order-draft";
import { isOrderDraftsFull, orderDraftLines, orderDraftTotal, orderDraftsListedSince, readSavedOrderDrafts } from "./order-drafts";

const ID = "6f1d2a4e-3b7c-4d8e-9f00-112233445566";

function draft(over: Partial<CreateOrderDraft> = {}, form: Partial<CreateOrderDraft["form"]> = {}): CreateOrderDraft {
    return {
        v: 1,
        savedAt: 1,
        idempotencyKey: "0b7c2f8e-0000-4000-8000-000000000001",
        orderType: "delivery",
        takeKind: "staff",
        takenBy: "",
        takePricing: "free",
        form: {
            customer_name: "محمد",
            phone: "07700022777",
            address_details: "",
            items: [{ name: "فيوجن", price: 36750, quantity: 1 }],
            notes: "",
            payment_status: "cod",
            source: "whatsapp",
            ...form,
        },
        discount: 0,
        deliveryFee: 5000,
        includeDeliveryFee: false,
        pickedCreatedAt: null,
        ...over,
    };
}

function row(d: unknown, id = ID) {
    return { id, created_by: "u1", updated_by: "u2", created_at: "2026-12-06T20:00:00Z", updated_at: "2026-12-06T21:00:00Z", draft: d };
}

describe("readSavedOrderDrafts", () => {
    it("reads a row into a draft whose id is the row's", () => {
        const { drafts, unreadable } = readSavedOrderDrafts([row(draft({ draftId: undefined }))]);
        expect(unreadable).toBe(0);
        expect(drafts).toHaveLength(1);
        expect(drafts[0]).toMatchObject({ id: ID, createdBy: "u1", updatedBy: "u2", updatedAt: "2026-12-06T21:00:00Z" });
        expect(drafts[0].draft.draftId).toBe(ID);
        expect(drafts[0].draft.form.customer_name).toBe("محمد");
    });

    it("leaves out and counts rows it cannot put back in the form", () => {
        const empty = draft({}, { customer_name: "", phone: "", items: [] });
        const { drafts, unreadable } = readSavedOrderDrafts([row({ v: 2 }), row(empty), { id: "not-a-uuid" }, row(draft())]);
        expect(drafts).toHaveLength(1);
        expect(unreadable).toBe(3);
    });
});

describe("draft summary", () => {
    it("totals like the dialog footer: items less discount, plus the fee when charged", () => {
        const items = [{ name: "انفوي", price: 24000, quantity: 2 }];
        expect(orderDraftTotal(draft({ discount: 3000, includeDeliveryFee: true }, { items }))).toBe(50000);
        expect(orderDraftTotal(draft({ orderType: "shop", includeDeliveryFee: true }, { items }))).toBe(48000);
        expect(orderDraftTotal(draft({ discount: 99999 }, { items }))).toBe(0);
    });

    it("lists named lines with their quantity", () => {
        const items = [{ name: " فيوجن ", price: 1, quantity: 2 }, { name: "  ", price: 1, quantity: 1 }];
        expect(orderDraftLines(draft({}, { items }))).toEqual(["فيوجن ×2"]);
    });
});

it("lists drafts saved in the last 7 days", () => {
    expect(orderDraftsListedSince(new Date("2026-12-08T00:00:00Z"))).toBe("2026-12-01T00:00:00.000Z");
});

it("knows the database's full-drafts refusal", () => {
    expect(isOrderDraftsFull({ message: "order_drafts_full", code: "P0001" })).toBe(true);
    expect(isOrderDraftsFull(new Error("network"))).toBe(false);
});
