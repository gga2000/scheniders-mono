// @vitest-environment jsdom
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cartSignature,
  checkoutDraftKey,
  clearCheckoutDraft,
  mergeCheckoutDraft,
  readCheckoutDraft,
  writeCheckoutDraft,
} from "./checkout-draft";

const form = {
  customer_name: "زينب",
  phone: "07701234567",
  email: "",
  governorate_code: IRAQ_GOVERNORATES[0].code,
  city: "الكرادة",
  address_details: "قرب الجسر",
  notes: "",
};
const blank = { customer_name: "", phone: "", email: "", governorate_code: "", city: "", address_details: "", notes: "" };
const line = { product_id: "p1", variant_id: null, quantity: 1, price: 25000 };

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("checkout draft", () => {
  it("brings back the typed fields and the unanswered order's key after a reload", () => {
    const unanswered = { idempotencyKey: "k1", purchaseEventId: "e1", cart: cartSignature([line], null) };
    writeCheckoutDraft("t1", { form, unanswered });
    expect(readCheckoutDraft("t1")).toEqual({ form, unanswered });
    expect(readCheckoutDraft("t2")).toBeNull();
    clearCheckoutDraft("t1");
    expect(readCheckoutDraft("t1")).toBeNull();
  });

  it("tells a changed cart from the one that was sent", () => {
    const sent = cartSignature([line], null);
    expect(cartSignature([{ ...line }], undefined)).toBe(sent);
    expect(cartSignature([{ ...line, quantity: 2 }], null)).not.toBe(sent);
    expect(cartSignature([line], "SALE")).not.toBe(sent);
  });

  it("restores only filled fields and drops a governorate the store does not know", () => {
    writeCheckoutDraft("t1", { form: { ...blank, phone: "0770", governorate_code: "ZZZ" }, unanswered: null });
    const draft = readCheckoutDraft("t1");
    expect(draft && mergeCheckoutDraft({ ...form, extra: 1 }, draft.form)).toEqual({ ...form, phone: "0770", extra: 1 });
  });

  it("ignores a corrupt value and blocked storage", () => {
    window.sessionStorage.setItem(checkoutDraftKey("t1"), "{");
    expect(readCheckoutDraft("t1")).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => writeCheckoutDraft("t1", { form, unanswered: null })).not.toThrow();
  });
});
