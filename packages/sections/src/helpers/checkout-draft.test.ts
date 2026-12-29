// @vitest-environment jsdom
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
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
  address_details: "الكرادة، قرب الجسر",
  notes: "",
};
const blank = { customer_name: "", phone: "", email: "", governorate_code: "", address_details: "", notes: "" };

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("checkout draft", () => {
  it("brings back the typed fields and the unanswered order's key after a reload", () => {
    const orderKey = { key: "k1", eventId: "e1", content: "the order as sent" };
    writeCheckoutDraft("t1", { form, orderKey });
    expect(readCheckoutDraft("t1")).toEqual({ form, orderKey });
    expect(readCheckoutDraft("t2")).toBeNull();
    clearCheckoutDraft("t1");
    expect(readCheckoutDraft("t1")).toBeNull();
  });

  it("drops a key that does not say which order it was minted for", () => {
    window.sessionStorage.setItem(checkoutDraftKey("t1"), JSON.stringify({ form, orderKey: { key: "k1", eventId: "e1" } }));
    expect(readCheckoutDraft("t1")).toEqual({ form, orderKey: null });
  });

  it("puts the area an older page kept apart in front of the address", () => {
    const older = { ...form, city: "الكرادة", address_details: "قرب الجسر" };
    window.sessionStorage.setItem(checkoutDraftKey("t1"), JSON.stringify({ form: older, orderKey: null }));
    expect(readCheckoutDraft("t1")?.form).toEqual(form);
  });

  it("restores only filled fields and drops a governorate the store does not know", () => {
    writeCheckoutDraft("t1", { form: { ...blank, phone: "0770", governorate_code: "ZZZ" }, orderKey: null });
    const draft = readCheckoutDraft("t1");
    expect(draft && mergeCheckoutDraft({ ...form, extra: 1 }, draft.form)).toEqual({ ...form, phone: "0770", extra: 1 });
  });

  it("keeps nothing of what a merchant tries in the editor's preview", () => {
    window.history.replaceState(null, "", "/_preview/shop/checkout");
    writeCheckoutDraft("t1", { form, orderKey: null });
    window.history.replaceState(null, "", "/");
    expect(readCheckoutDraft("t1")).toBeNull();
  });

  it("ignores a corrupt value and blocked storage", () => {
    window.sessionStorage.setItem(checkoutDraftKey("t1"), "{");
    expect(readCheckoutDraft("t1")).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => writeCheckoutDraft("t1", { form, orderKey: null })).not.toThrow();
  });
});
